import { collection, doc, onSnapshot, addDoc, updateDoc, deleteDoc, writeBatch, serverTimestamp } from 'firebase/firestore';
import { db, auth } from '../firebase';
import { esc } from './escape';
import { confirmDialog } from './confirmDialog';
import { showToast } from './notifications';

// Evacuation sites on the Map page, shared live by every admin (Firestore collection evacuation_centers).
//   kind:   'permanent' = Evacuation Center, always shown
//           'temporary' = Designated Evacuation Center, shown to Admins only while Open
//   status: 'open' (green, in use) or 'standby' (grey)
// Only Super Users can add, change or remove sites (enforced in firestore.rules, not just by hiding buttons).

const KIND = { permanent: 'Evacuation Center', temporary: 'Designated Evacuation Center' };
const ICON = { permanent: '🏠', temporary: '🚩' };

// Added once, the first time a Super User opens the dashboard and the collection is empty.
// shortcut: positions are each barangay's centre point (PhilAtlas / GeoNames), not the buildings themselves.
// A Super User drags each pin onto its building once ("Move pin"). If every site is ever removed,
// these come back on the next Super User login. Upgrade: a one-time admin script instead.
const STARTING_SITES = {
    'center-for-disaster-management': { name: 'Taguig Center for Disaster Management', barangay: 'Central Signal', kind: 'permanent', lat: 14.5111, lng: 121.0566 },
    'sta-ana-multipurpose': { name: 'Sta. Ana Multi-Purpose Building', barangay: 'Santa Ana', kind: 'permanent', lat: 14.5276, lng: 121.0764 },
    'ibayo-tipas-evacuation': { name: 'Ibayo-Tipas Evacuation Building', barangay: 'Ibayo-Tipas', kind: 'permanent', lat: 14.5417, lng: 121.0922 },
    'hagonoy-gym': { name: 'Hagonoy Gym', barangay: 'Hagonoy', kind: 'temporary', lat: 14.5128, lng: 121.0699 },
    'maharlika-trade-center': { name: 'Maharlika Village Trade Center', barangay: 'Maharlika Village', kind: 'temporary', lat: 14.4978, lng: 121.0558 },
    'central-bicutan-court': { name: 'Central Bicutan Covered Court', barangay: 'Central Bicutan', kind: 'temporary', lat: 14.4923, lng: 121.0540 },
    'north-daang-hari-court': { name: 'North Daang Hari Covered Court', barangay: 'North Daang Hari', kind: 'temporary', lat: 14.4858, lng: 121.0485 }
};

const sites = {};    // id -> site data
const maps = [];     // { map, isSuper, markers: { id: Marker }, arrows: { id: button }, arrowBox }
const who = () => auth.currentUser?.email || '';
/** Sites the viewer can see, for the place search: "Hagonoy Gym, Hagonoy" with its position. */
export const evacSiteList = (isSuper) => Object.values(sites)
    .filter(s => s.kind === 'permanent' || s.status === 'open' || isSuper)
    .map(s => ({ name: `${s.name}, ${s.barangay}`, lat: s.lat, lng: s.lng }));
const save = (id, changes) => updateDoc(doc(db, 'evacuation_centers', id), { ...changes, updatedAt: serverTimestamp(), updatedBy: who() });

/** Starts the live copy of the sites; returns the stop function (called on logout with the station listeners). */
export function listenToEvacCenters() {
    return onSnapshot(collection(db, 'evacuation_centers'), (snap) => {
        snap.docChanges().forEach(c => {
            if (c.type === 'removed') delete sites[c.doc.id];
            else sites[c.doc.id] = c.doc.data();
        });
        maps.forEach(draw);
        if (snap.empty && !snap.metadata.fromCache) {
            auth.currentUser?.getIdTokenResult().then(t => {
                if (t.claims.role !== 'super') return;
                // Fixed ids, so two Super Users logging in at once can't add the list twice
                const batch = writeBatch(db);
                Object.entries(STARTING_SITES).forEach(([id, s]) => batch.set(doc(db, 'evacuation_centers', id), { ...s, status: 'standby', updatedAt: serverTimestamp(), updatedBy: who() }));
                return batch.commit();
            }).catch(err => console.warn('Could not add the starting evacuation sites:', err));
        }
    }, (err) => console.warn('evacuation_centers listener error:', err));
}

/** Adds the evacuation pins, edge arrows, a legend and (Super Users) the "Add evacuation site" button to a map. */
export function addEvacCenters(map, isSuper) {
    const entry = { map, isSuper, markers: {}, arrows: {}, arrowBox: document.createElement('div') };
    maps.push(entry);
    entry.arrowBox.className = 'evac-arrows';
    map.getContainer().appendChild(entry.arrowBox);
    map.on('move', () => placeArrows(entry));
    map.on('resize', () => placeArrows(entry));
    const legend = document.createElement('div');
    legend.className = 'evac-legend';
    legend.innerHTML = `<span><i class="evac-pin">${ICON.permanent}</i>${KIND.permanent}</span>` +
        `<span><i class="evac-pin">${ICON.temporary}</i>${KIND.temporary}</span>` +
        '<span><i class="evac-pin open"></i>Open <i class="evac-pin"></i>Standby</span>';
    map.getContainer().appendChild(legend);
    if (isSuper) map.addControl({ onAdd: () => addButton(entry), onRemove() {} }, 'top-right');
    draw(entry);
}

function draw(entry) {
    const { map, isSuper, markers } = entry;
    Object.entries(sites).forEach(([id, s]) => {
        const open = s.status === 'open';
        let marker = markers[id];
        if (s.kind === 'temporary' && !open && !isSuper) {   // a temporary site on standby isn't an evacuation center yet
            marker?.remove();
            delete markers[id];
            return;
        }
        if (!marker) {
            const el = document.createElement('div');
            el.classList.add('evac-pin');
            marker = markers[id] = new window.maplibregl.Marker({ element: el }).setLngLat([s.lng, s.lat])
                .setPopup(new window.maplibregl.Popup({ offset: 18, maxWidth: '280px' })).addTo(map);
        }
        const el = marker.getElement();
        el.classList.toggle('open', open);
        el.textContent = ICON[s.kind];
        el.title = s.name;
        const when = s.updatedAt?.toDate ? s.updatedAt.toDate().toLocaleString([], { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' }) : '';
        marker.setLngLat([s.lng, s.lat]).getPopup().setHTML(`
            <strong>${esc(s.name)}</strong><br>${esc(s.barangay)}
            <div>${KIND[s.kind]} · <b style="color:${open ? '#15803D' : '#64748B'}">${open ? 'Open' : 'Standby'}</b></div>
            ${when ? `<div class="evac-meta">${open ? 'Open' : 'On standby'} since ${when}${s.updatedBy ? ' · ' + esc(s.updatedBy) : ''}</div>` : ''}
            <div class="evac-actions">
                <button type="button" data-evac="from" data-id="${esc(id)}">Route from here</button>
                <button type="button" data-evac="to" data-id="${esc(id)}">Route to here</button>
            </div>
            ${isSuper ? `<div class="evac-actions">
                <button type="button" data-evac="status" data-id="${esc(id)}">${open ? 'Mark as Standby' : 'Mark as Open'}</button>
                <button type="button" data-evac="kind" data-id="${esc(id)}">${s.kind === 'permanent' ? 'Make temporary' : 'Make permanent'}</button>
                <button type="button" data-evac="move" data-id="${esc(id)}">Move pin</button>
                <button type="button" data-evac="remove" data-id="${esc(id)}">Remove</button>
            </div>` : ''}`);
    });
    Object.keys(markers).filter(id => !sites[id]).forEach(id => { markers[id].remove(); delete markers[id]; });
    placeArrows(entry);
}

// Arrows on the map's edge pointing to evacuation centers that are off screen: every permanent one, and
// designated (temporary) ones while Open. An arrow hides once its pin is in view; clicking it flies there.
// shortcut: two sites in almost the same direction share an edge spot and their arrows overlap.
// Upgrade: nudge overlapping arrows apart along the edge.
function placeArrows({ map, markers, arrows, arrowBox }) {
    const { clientWidth: w, clientHeight: h } = map.getContainer();
    const bounds = map.getBounds();
    const pad = 30;
    Object.entries(sites).forEach(([id, s]) => {
        let a = arrows[id];
        if (!w || !(s.kind === 'permanent' || s.status === 'open') || bounds.contains([s.lng, s.lat])) {
            if (a) a.style.display = 'none';
            return;
        }
        if (!a) {
            a = arrows[id] = document.createElement('button');
            a.type = 'button';
            a.className = 'evac-arrow';
            a.innerHTML = '<i></i><span></span>';
            a.onclick = () => {
                const t = sites[id];
                if (!t) return;
                map.flyTo({ center: [t.lng, t.lat], zoom: Math.max(map.getZoom(), 16) });
                map.once('moveend', () => { const m = markers[id]; if (m && !m.getPopup().isOpen()) m.togglePopup(); });
            };
            arrowBox.appendChild(a);
        }
        const p = map.project([s.lng, s.lat]);
        const dx = p.x - w / 2, dy = p.y - h / 2;
        const t = Math.min((w / 2 - pad) / (Math.abs(dx) || 1e-9), (h / 2 - pad) / (Math.abs(dy) || 1e-9));
        a.style.display = '';
        a.style.left = `${w / 2 + dx * t}px`;
        a.style.top = `${h / 2 + dy * t}px`;
        a.firstChild.style.transform = `translate(-50%, -50%) rotate(${Math.atan2(dy, dx)}rad) translateX(27px)`;
        a.lastChild.textContent = ICON[s.kind];
        a.classList.toggle('open', s.status === 'open');
        a.title = `${s.name}: show on map`;
        a.setAttribute('aria-label', a.title);
    });
    Object.keys(arrows).filter(id => !sites[id]).forEach(id => { arrows[id].remove(); delete arrows[id]; });
}

// Buttons inside the pin pop-ups: "Route from / to here" for everyone, the rest for Super Users (the rules reject anyone else's change anyway)
document.addEventListener('click', async (e) => {
    const b = e.target.closest('[data-evac]');
    const s = b && sites[b.dataset.id];
    if (!s) return;
    const id = b.dataset.id;
    if (b.dataset.evac === 'from' || b.dataset.evac === 'to') {   // anyone: fills the Route Planner and switches to it
        const entry = maps.find(m => m.map.getContainer().contains(b));
        entry?.markers[id]?.togglePopup();
        entry?.map._routeTo?.(b.dataset.evac, { name: `${s.name}, ${s.barangay}`, lat: s.lat, lng: s.lng });
        return;
    }
    try {
        if (b.dataset.evac === 'status') await save(id, { status: s.status === 'open' ? 'standby' : 'open' });
        if (b.dataset.evac === 'kind') await save(id, { kind: s.kind === 'permanent' ? 'temporary' : 'permanent' });
        if (b.dataset.evac === 'remove' && await confirmDialog({ title: 'Remove evacuation site', message: `Remove ${s.name} from the map? This can't be undone.`, confirmLabel: 'Remove' })) {
            await deleteDoc(doc(db, 'evacuation_centers', id));
            showToast(`${s.name} removed`, 'success');
        }
        if (b.dataset.evac === 'move') {
            const marker = maps.find(m => m.map.getContainer().contains(b))?.markers[id];
            if (!marker) return;
            marker.togglePopup();
            marker.setDraggable(true);
            marker.getElement().classList.add('moving');
            showToast('Drag the pin onto the building. It saves when you let go.', 'info');
            marker.once('dragend', () => {
                marker.setDraggable(false);
                marker.getElement().classList.remove('moving');
                const p = marker.getLngLat();
                save(id, { lat: p.lat, lng: p.lng }).then(() => showToast(`${s.name} moved`, 'success'))
                    .catch(err => showToast('Could not save: ' + err.message, 'error'));
            });
        }
    } catch (err) {
        showToast('Could not save: ' + err.message, 'error');
    }
});

function addButton({ map }) {
    const box = document.createElement('div');
    box.className = 'maplibregl-ctrl maplibregl-ctrl-group';
    box.innerHTML = '<button type="button" class="evac-add">+ Evacuation site</button>';
    box.firstChild.onclick = () => {
        showToast('Click the map where the site is.', 'info');
        map.getCanvas().style.cursor = 'crosshair';
        map.once('click', (e) => { map.getCanvas().style.cursor = ''; openAddForm(e.lngLat); });
    };
    return box;
}

function openAddForm({ lat, lng }) {
    const modal = document.getElementById('stationModal');
    document.getElementById('modalTitle').textContent = 'Add evacuation site';
    document.getElementById('modalBody').innerHTML = `
        <div class="field"><label for="evacName">Name</label><input id="evacName" placeholder="e.g. Hagonoy Gym" /></div>
        <div class="field"><label for="evacBarangay">Barangay</label><input id="evacBarangay" placeholder="e.g. Hagonoy" /></div>
        <div class="field"><label for="evacKind">Kind</label><select id="evacKind">
            <option value="permanent">${KIND.permanent} (permanent)</option>
            <option value="temporary">${KIND.temporary} (temporary)</option>
        </select></div>
        <p class="section-note">It starts on Standby. You can move the pin later.</p>
        <button type="button" class="btn-login" style="width:auto;padding:12px 30px" id="evacSave">Add site</button>`;
    modal.classList.remove('palar-map-modal');
    modal.querySelector('.chart-container').style.display = 'none';
    modal.classList.add('active');
    document.getElementById('evacSave').onclick = async () => {
        const name = document.getElementById('evacName').value.trim();
        const barangay = document.getElementById('evacBarangay').value.trim();
        if (!name || !barangay) return showToast('Enter the name and the barangay.', 'error');
        try {
            await addDoc(collection(db, 'evacuation_centers'), {
                name, barangay, kind: document.getElementById('evacKind').value, status: 'standby',
                lat, lng, updatedAt: serverTimestamp(), updatedBy: who()
            });
            modal.classList.remove('active');
            showToast(`${name} added`, 'success');
        } catch (err) {
            showToast('Could not add the site: ' + err.message, 'error');
        }
    };
}