import { state } from '../state';
import { esc } from './escape';
import { LOCATION_LABEL, ageLabel, ageClass, severityOf, statusText, stationRows, trendText, rainText, levelText, timeText, isReporting, nextLevelText, sensorText } from './stationText';
import { serverNow } from './serverClock';

export function updateCounts() {
    const count = (st) => state.stations.filter(s => s.status === st || (s.status === 'offline' && s.lastKnownStatus === st)).length;
    const critical = count('critical');
    const warning = count('warning');
    const normal = state.stations.filter(s => s.status === 'safe').length;
    // Device Status counts devices that are / aren't sending updates; a sensor fault on an online device counts as Active.
    const offline = state.stations.filter(s => !isReporting(s)).length;
    const active = state.stations.length - offline;

    const set = (id, v) => { const el = document.getElementById(id); if (el) el.textContent = v; };
    set('criticalCount', critical);       set('superCriticalCount', critical);
    set('warningCount', warning);         set('superWarningCount', warning);
    set('normalCount', normal);           set('superNormalCount', normal);
    set('activeCount', active);           set('superActiveCount', active);
    set('offlineCount', offline);         set('superOfflineCount', offline);
    const atRisk = state.stations.filter(s => !isReporting(s) && (s.lastKnownStatus === 'critical' || s.lastKnownStatus === 'warning')).length;
    const riskNote = atRisk > 0 ? atRisk + ' last known at risk' : '';
    set('offlineRiskNote', riskNote);     set('superOfflineRiskNote', riskNote);
}

export function renderStations() {
    const grid = document.getElementById('stationGrid');
    const superGrid = document.getElementById('superStationGrid');
    if (!grid && !superGrid) return;
    const now = serverNow();
    const html = state.stations.map(s => {
        const sev = severityOf(s);
        const offline = s.status === 'offline' ? ' offline' : '';
        return `
        <div class="station-card sev-${sev}${offline}" data-action="open-station" data-station-id="${esc(s.id)}" style="position:relative">
            <div class="card-header-icons" style="display:flex;gap:8px;align-items:center;position:absolute;top:12px;right:12px">
                <button class="map-icon-btn" data-action="open-map" data-station-id="${esc(s.id)}" title="View on map" aria-label="View on map">
                    <img src="/Image/marker.png" alt="" style="width:18px;height:18px;display:block;object-fit:contain;filter:drop-shadow(0 1px 1px rgba(0,0,0,0.2));" />
                </button>
                <span class="dot ${sev}${offline}" role="img" aria-label="${statusText(s)}"></span>
            </div>
            <div class="s-header">
                <div>
                    <h3>${esc(s.name)}</h3>
                    <p class="location-text">${LOCATION_LABEL}</p>
                    <p class="age ${ageClass(s, now)}" title="${esc(timeText(s))}">${ageLabel(s, now)}</p>
                </div>
            </div>
            <div class="s-stats">${stationRows(s)}</div>
            <div class="s-label ${s.status}">${statusText(s)}</div>
        </div>`;
    }).join('');
    if (grid) grid.innerHTML = html;
    if (superGrid) superGrid.innerHTML = html;
}

// Detailed list sorting: click a column header to sort by it, click again to reverse. Until then the list keeps
// the fixed station order. Numbers sort highest first on the first click, text A to Z.
// shortcut: on narrow screens the list turns into cards and the headers are hidden, so sorting is desktop only.
const RANK = { critical: 3, warning: 2, safe: 1 };
const SORT_VALUE = {
    status: (s) => RANK[severityOf(s)] - (isReporting(s) ? 0 : 0.5),   // offline after live ones of the same level
    name: (s) => s.name.toLowerCase(),
    level: (s) => s.level ?? -1,
    next: (s) => s.level ?? -1,                                        // nearer the next level = higher water
    rain: (s) => 4095 - (Number(s.raw?.Rain_Value) || 4095),            // wetter first (4095 = dry)
    rise: (s) => s.trend?.rate ?? -Infinity,
    sensor: (s) => sensorText(s),
    updated: (s) => s.updatedMs ?? 0
};
let sort = null;   // { key, dir: 1 | -1 }

document.addEventListener('click', (e) => {
    const th = e.target.closest('th[data-sort]');
    if (!th) return;
    const key = th.dataset.sort;
    const first = typeof SORT_VALUE[key](state.stations[0] || { name: '' }) === 'string' ? 1 : -1;
    sort = { key, dir: sort?.key === key ? -sort.dir : first };
    document.querySelectorAll('th[data-sort]').forEach(h => {
        if (h.dataset.sort === key) h.dataset.dir = sort.dir === 1 ? 'asc' : 'desc';
        else delete h.dataset.dir;
    });
    renderTable();
});

export function renderTable(filter = document.querySelector('.screen.active :is(#searchInput, #superSearchInput)')?.value || '') {
    const tbody = document.getElementById('stationTableBody');
    const superTbody = document.getElementById('superStationTableBody');
    if (!tbody && !superTbody) return;
    const now = serverNow();
    const filtered = state.stations.filter(s => s.name.toLowerCase().includes(filter.toLowerCase()));
    if (sort) {
        const v = SORT_VALUE[sort.key];
        filtered.sort((a, b) => (v(a) > v(b) ? 1 : v(a) < v(b) ? -1 : 0) * sort.dir);
    }
    const rows = filtered.map(s => `
        <tr data-action="open-station" data-station-id="${esc(s.id)}">
            <td data-label="Status"><span class="status-badge ${s.status}">${statusText(s)}</span></td>
            <td data-label="Station"><span>${esc(s.name)}<br><span class="location-text">${LOCATION_LABEL}</span></span></td>
            <td data-label="Water Level">${levelText(s).replace(' ', '&nbsp;')}</td>
            <td data-label="Next Flood Level">${nextLevelText(s)}</td>
            <td data-label="Rain">${rainText(s)}</td>
            <td data-label="Rise Rate">${trendText(s)}</td>
            <td data-label="Sensor">${sensorText(s)}</td>
            <td data-label="Last Updated" class="age ${ageClass(s, now)}" title="${esc(timeText(s))}">${ageLabel(s, now)}</td>
        </tr>
    `).join('');
    if (tbody) tbody.innerHTML = rows;
    if (superTbody) superTbody.innerHTML = rows;
}