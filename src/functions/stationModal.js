import { collection, query, orderBy, startAt, startAfter, endAt, endBefore, getDocs, documentId, doc, getDoc } from 'firebase/firestore';
import { db } from '../firebase';
import { state } from '../state';
import { SENSOR_MOUNT_HEIGHT_CM, WARN_LEVEL_CM, CRIT_LEVEL_CM } from './stationsData';
import { stationRows, statusText, ageLabel, ageClass, timeText, ageText, isReporting, nextLevelText } from './stationText';
import { esc } from './escape';
import { confirmDialog } from './confirmDialog';
import { serverNow } from './serverClock';

const MIN = 60 * 1000, HOUR = 60 * MIN, DAY = 24 * HOUR;
const SENSOR_WORDS = { ok: 'OK', max: 'Water at the sensor (max reading)', no_echo: 'No echo (temporary)', error: 'No echo for over 1 min - check the sensor' };
const row = (label, val, id) => `<div class="s-row"><span>${label}</span><span class="val"${id ? ` id="${id}"` : ''}>${val}</span></div>`;
// Icon paths (24x24, drawn with the text colour). The hint shown on hover is the button's aria-label (see .icon-btn in style.css).
const svg = (d) => `<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="${d}"/></svg>`;
const ICON = {
    download: svg('M12 3v12M7 10l5 5 5-5M5 21h14'),
    expand: svg('M15 3h6v6M9 21H3v-6M21 3l-7 7M3 21l7-7'),
    collapse: svg('M4 14h6v6M20 10h-6V4M14 10l7-7M3 21l7-7')
};
const heading = (text) => `<p style="margin-top:22px;font-weight:700">${text}</p>`;

// "2026-12-03_15:12:00" in Manila time: the same format as the ids of the saved readings.
const manila = (ms) => new Date(ms + 8 * 60 * MIN).toISOString().slice(0, 19).replace('T', '_');
const manilaMidnight = (ms) => Date.parse(manila(ms).slice(0, 10) + 'T00:00:00+08:00');

function nextLevel(s) {
    const text = nextLevelText(s);
    // An offline device's level is from its last report, which may be days old: say so.
    if (text === '--' || isReporting(s) || !Number.isFinite(s.updatedMs)) return text;
    return `${text} - last reading, ${new Date(s.updatedMs).toLocaleString([], { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' })}`;
}

export async function openStationModal(id) {
    const s = state.stations.find(st => st.id === id);
    document.getElementById('modalTitle').textContent = s.name;

    let modalHtml = `
        <div class="s-stats">
            ${stationRows(s)}
            <div class="s-row"><span>Status:</span><span class="val">${statusText(s)}</span></div>
            ${row('Next flood level:', nextLevel(s))}
            <div class="s-row"><span>Last Updated:</span><span class="val age ${ageClass(s)}">${ageLabel(s)} (${timeText(s)})</span></div>
        </div>

        ${heading('Water level history')}
        <div id="histBox">
            <div style="display:flex;gap:8px;align-items:center;flex-wrap:wrap;margin-top:8px">
                <button type="button" class="photo-btn hist-tab" data-tab="24h" style="padding:6px 14px;font-size:0.8rem">24 hours</button>
                <button type="button" class="photo-btn hist-tab" data-tab="7d" style="padding:6px 14px;font-size:0.8rem">7 days</button>
                <button type="button" class="photo-btn hist-tab" data-tab="custom" style="padding:6px 14px;font-size:0.8rem">Custom</button>
                <span id="histDates" style="display:none;gap:6px;align-items:center;font-size:0.85rem">
                    <input type="date" id="histFrom" aria-label="From date"> to <input type="date" id="histTo" aria-label="To date">
                </span>
                <span style="margin-left:auto;display:flex;gap:8px">
                    <button type="button" class="icon-btn" id="histCsv" aria-label="Download CSV">${ICON.download}</button>
                    <button type="button" class="icon-btn" id="histExpand" aria-label="Expand chart">${ICON.expand}</button>
                </span>
            </div>
            <div class="hist-chart"><canvas id="historyChart"></canvas></div>
        </div>
        <div class="s-stats">
            ${row("Today's peak:", 'Loading…', 'histPeak')}
            ${row('Reporting:', 'Loading…', 'histUptime')}
        </div>

        ${heading('Device')}
        <div class="s-stats">
            ${row('Sensor reading:', esc(SENSOR_WORDS[s.raw?.Reading_Status] || 'Not reported'))}
            ${row('Raw distance:', s.raw?.Distance_cm != null ? esc(s.raw.Distance_cm) + ' cm' : '--')}
            ${row('Raw rain value:', s.raw?.Rain_Value != null ? esc(s.raw.Rain_Value) + ' (4095 = dry)' : '--')}
        </div>

        ${heading('Alert emails for this station')}
        <div class="s-stats">
            ${row('Last flood alert:', 'Loading…', 'alertFlood')}
            ${row('Last offline alert:', 'Loading…', 'alertOffline')}
        </div>
        <p style="margin-top: 22px; font-weight: 600; color: var(--text-muted);">Next hour if the measured rise rate continues (estimate)</p>
    `;

    if (s.sensorError) {
        modalHtml += `
        <div style="text-align:center; padding: 30px; background: #f9fafb; border-radius: 8px; margin-top: 10px; border: 1px dashed #d1d5db;">
            <p style="color: #6b7280; font-weight: 600; margin-bottom: 5px;">⚠️ Sensor Error</p>
            <p style="color: #9ca3af; font-size: 0.9rem;">The water sensor has not sent a valid reading. Check the sensor.</p>
        </div>`;
    } else if (s.status !== 'offline' && (!s.trend || s.trend.state === 'collecting')) {
        modalHtml += `
        <div style="text-align:center; padding: 30px; background: #f9fafb; border-radius: 8px; margin-top: 10px; border: 1px dashed #d1d5db;">
            <p style="color: #6b7280; font-weight: 600; margin-bottom: 5px;">Collecting readings…</p>
            <p style="color: #9ca3af; font-size: 0.9rem;">The rise rate and this chart appear after a few minutes of readings while this page is open.</p>
        </div>`;
    } else if (s.status === 'offline') {
        modalHtml += `
        <div style="text-align:center; padding: 30px; background: #f9fafb; border-radius: 8px; margin-top: 10px; border: 1px dashed #d1d5db;">
            <p style="color: #6b7280; font-weight: 600; margin-bottom: 5px;">⚠️ Device Offline</p>
            <p style="color: #9ca3af; font-size: 0.9rem;">Cannot predict future levels. Please reconnect the hardware sensor to view the live graph.</p>
        </div>`;
    }

    document.getElementById('modalBody').innerHTML = modalHtml;
    const stationModal = document.getElementById('stationModal');
    stationModal.classList.remove('palar-map-modal');
    const modalContent = stationModal.querySelector('.modal-content');
    modalContent.style.removeProperty('height');
    modalContent.style.removeProperty('max-height');
    modalContent.style.removeProperty('overflow-y');
    const chartContainer = stationModal.querySelector('.chart-container');
    if (chartContainer) chartContainer.style.removeProperty('display');
    stationModal.classList.add('active');

    const from = document.getElementById('histFrom'), to = document.getElementById('histTo');
    const today = manila(serverNow()).slice(0, 10);
    const addDays = (date, n) => manila(Date.parse(date + 'T00:00:00+08:00') + n * DAY).slice(0, 10);
    from.max = today;
    from.value = addDays(today, -5);
    const custom = () => {
        // The native date picker enforces the limits: To is From .. From + 5 days (6 days counting both ends), never after today
        to.min = from.value;
        to.max = addDays(from.value, 5) < today ? addDays(from.value, 5) : today;
        if (!to.value || to.value < to.min || to.value > to.max) to.value = to.max;
        loadHistory(s, 'custom', from.value, to.value);
    };
    from.onchange = custom;
    to.onchange = custom;
    document.querySelectorAll('.hist-tab').forEach(b => { b.onclick = () => (b.dataset.tab === 'custom' ? custom() : loadHistory(s, b.dataset.tab)); });
    document.getElementById('histExpand').onclick = () => toggleExpand();
    loadHistory(s, '24h');
    loadAlerts(s);

    const canvas = document.getElementById('stationChart');
    if (!canvas) return;

    if (state.stationChart) state.stationChart.destroy();

    if (s.status === 'offline' || !s.trend || s.trend.state === 'collecting') {
        canvas.style.display = 'none';
        return;
    }

    canvas.style.display = 'block';
    const ctx = canvas.getContext('2d');

    const riseRate = s.trend.rate;   // measured cm/hr; 0 when steady

    const predictData = [s.level];
    let projectedLevel = s.level;
    for (let i = 10; i <= 60; i += 10) {
        projectedLevel = Math.min(Math.max(projectedLevel + riseRate / 6, 0), SENSOR_MOUNT_HEIGHT_CM);
        predictData.push(Math.round(projectedLevel * 100) / 100);
    }

    const labels = ['Now', '+10m', '+20m', '+30m', '+40m', '+50m', '+60m'];

    const maxPredicted = predictData[6];
    let predictLineColor = '#22C55E';
    let predictBgColor = 'rgba(34, 197, 94, 0.1)';

    if (maxPredicted > CRIT_LEVEL_CM) {
        predictLineColor = '#EF4444';
        predictBgColor = 'rgba(239, 68, 68, 0.1)';
    } else if (maxPredicted > WARN_LEVEL_CM) {
        predictLineColor = '#F59E0B';
        predictBgColor = 'rgba(245, 158, 11, 0.1)';
    }

    state.stationChart = new window.Chart(ctx, {
        type: 'line',
        data: {
            labels: labels,
            datasets: [
                {
                    label: 'Predicted Level (cm)',
                    data: predictData,
                    borderColor: predictLineColor,
                    backgroundColor: predictBgColor,
                    borderDash: [5, 5], 
                    fill: true,
                    tension: 0.4,
                    pointRadius: 6,
                    pointBackgroundColor: predictData.map((val, idx) =>
                        idx === 0 ? '#9CA3AF' : (val > CRIT_LEVEL_CM ? '#EF4444' : val > WARN_LEVEL_CM ? '#F59E0B' : '#22C55E')
                    ),
                    pointBorderColor: '#fff',
                    borderWidth: 3
                }
            ]
        },
        options: {
            responsive: true,
            maintainAspectRatio: false,
            plugins: { legend: { display: false } },
            scales: {
                y: {
                    beginAtZero: true,
                    max: 100,
                    grid: { color: '#f0f0f0' }
                },
                x: { grid: { display: false } }
            }
        }
    });
}

// Saved readings (one per minute while the device is online, written by checkStations).
// Their ids sort by time, so an id range is a time range and no Firestore index is needed.
// Kept for the page session, so each saved minute is read once per page load: switching ranges or
// reopening a station only reads the part not loaded yet (older readings, or new ones since last time).
// shortcut: the copy lives in this tab only - a reload, another admin or another device starts empty, and
// a first 7-day view of a station online all week still reads ~11,500 documents. If many admins view
// 7-day charts daily, save hourly summaries in checkStations and chart those instead.
const historyCache = {};   // station id -> { from: earliest time loaded, rows: [...] oldest first }

async function readings(stationId, start, end) {
    const get = async (...range) => (await getDocs(query(collection(db, 'readings'), orderBy(documentId()), ...range))).docs.map(d => d.data());
    const id = (ms) => `${stationId}_${manila(ms)}`;
    let c = historyCache[stationId];
    if (end < serverNow() - 5 * MIN && !(c && start >= c.from)) {
        // shortcut: a custom range older than what's loaded is read on its own and not kept, so picking it
        // again reads it again (at most 6 days, ~8,640 documents). Upgrade: keep these spans in the cache too.
        return (await get(startAt(id(start)), endBefore(id(end)))).filter(r => r.level !== null);
    }
    if (!c) {
        c = historyCache[stationId] = { from: start, rows: await get(startAt(id(start)), endAt(`${stationId}_\uf8ff`)) };
    } else {
        if (start < c.from) {   // older part, e.g. switching from 24 hours to 7 days
            c.rows = (await get(startAt(id(start)), endBefore(id(c.from)))).concat(c.rows);
            c.from = start;
        }
        const last = c.rows[c.rows.length - 1];   // readings saved since the last fetch
        c.rows = c.rows.concat(await get(last ? startAfter(id(last.ts)) : startAt(id(c.from)), endAt(`${stationId}_\uf8ff`)));
    }
    return c.rows.filter(r => r.ts >= start && r.ts < end && r.level !== null);
}

// The chart box grows into a large panel over the station card (not browser full screen); the canvas follows its box.
function toggleExpand(open = !document.getElementById('histBox')?.classList.contains('expanded')) {
    const box = document.getElementById('histBox');
    if (!box) return;
    box.classList.toggle('expanded', open);
    const btn = document.getElementById('histExpand');
    btn.innerHTML = open ? ICON.collapse : ICON.expand;
    btn.setAttribute('aria-label', open ? 'Close chart' : 'Expand chart');
}

// Clicking outside the expanded chart, or pressing Esc, closes one layer at a time: the expanded chart first,
// then the station card. Capture phase, so the card's own "click outside to close" doesn't also fire.
document.addEventListener('click', (e) => {
    if (document.querySelector('[role="alertdialog"]')) return;   // a confirm box on top handles its own clicks
    const box = document.getElementById('histBox');
    if (box?.classList.contains('expanded') && !box.contains(e.target)) { toggleExpand(false); e.stopPropagation(); }
}, true);
document.addEventListener('keydown', (e) => {
    if (e.key !== 'Escape' || document.querySelector('[role="alertdialog"]')) return;   // a confirm box handles its own Esc
    if (document.getElementById('histBox')?.classList.contains('expanded')) toggleExpand(false);
    else document.getElementById('stationModal')?.classList.remove('active');
});

const dayLabel = (date) => new Date(Date.parse(date + 'T00:00:00+08:00')).toLocaleDateString([], { month: 'short', day: 'numeric' });

// Draws a vertical line at the reading being hovered.
const guideLine = {
    id: 'guideLine',
    afterDatasetsDraw(chart) {
        const point = chart.tooltip?.getActiveElements().find(a => a.datasetIndex === 0)?.element;   // the reading, not a Warning/Critical line end
        if (!point) return;
        const { ctx, chartArea } = chart;
        ctx.save();
        ctx.strokeStyle = 'rgba(30, 41, 59, 0.35)';
        ctx.beginPath(); ctx.moveTo(point.x, chartArea.top); ctx.lineTo(point.x, chartArea.bottom); ctx.stroke();
        ctx.restore();
    }
};

async function loadHistory(s, tab, fromDate, toDate) {
    const set = (id, text) => { const el = document.getElementById(id); if (el) el.textContent = text; };
    const now = serverNow();
    // 24 hours: exactly 24 hours ago to now. 7 days: from midnight 7 days ago (e.g. Nov 26 for Dec 3) to now.
    // Custom: midnight of From to the end of To (or now, if To is today).
    const range = tab === '24h' ? { start: now - DAY, end: now, words: 'in the last 24 hours', file: '24 hours' }
        : tab === '7d' ? { start: manilaMidnight(now - 7 * DAY), end: now, words: 'in the last 7 days', file: '7 days' }
        : { start: Date.parse(fromDate + 'T00:00:00+08:00'), end: Math.min(now, Date.parse(toDate + 'T00:00:00+08:00') + DAY),
            words: `from ${dayLabel(fromDate)} to ${dayLabel(toDate)}`, file: `${fromDate} to ${toDate}` };
    const { start, end } = range;
    document.querySelectorAll('.hist-tab').forEach(b => { b.style.opacity = b.dataset.tab === tab ? 1 : 0.45; });
    document.getElementById('histDates').style.display = tab === 'custom' ? 'inline-flex' : 'none';
    let rows;
    const buttons = document.querySelectorAll('.hist-tab, #histFrom, #histTo');
    buttons.forEach(b => { b.disabled = true; });   // one fetch at a time, so a double-click can't load rows twice
    try {
        rows = await readings(s.id, start, end);
    } catch (err) {
        set('histPeak', '--');
        set('histUptime', /permission/i.test(err.message) ? 'No access to saved history' : 'Could not load history');
        return;
    } finally {
        buttons.forEach(b => { b.disabled = false; });
    }
    if (document.getElementById('modalTitle').textContent !== s.name) return;   // another station was opened meanwhile

    if (end >= now - 5 * MIN) {   // today's peak only from ranges that include today
        const midnight = manilaMidnight(now);
        const peak = rows.filter(r => r.ts >= midnight).reduce((a, b) => (!a || b.level > a.level ? b : a), null);
        set('histPeak', peak ? `${peak.level.toFixed(1)} cm at ${new Date(peak.ts).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })}` : 'No readings today');
    }
    const minutes = new Set(rows.map(r => Math.floor(r.ts / MIN))).size;
    set('histUptime', `${Math.min(100, Math.round((minutes / ((end - start) / MIN)) * 100))}% ${range.words.replace(/^in /, 'of ')}`);

    document.getElementById('histCsv').onclick = async () => {
        if (rows.length === 0 && !await confirmDialog({
            title: 'No data collected',
            message: `No data was collected ${range.words}. Download the file anyway?`,
            confirmLabel: 'Download'
        })) return;
        // shortcut: no CSV quoting - every field is a number or a fixed rain word without commas.
        const csv = ['Time (Manila),Water level (cm),Distance (cm),Rain value,Rain status',
            ...rows.map(r => [manila(r.ts).replace('_', ' '), r.level, r.Distance_cm, r.Rain_Value, r.Rain_Status].join(','))].join('\n');
        const a = document.createElement('a');
        a.href = URL.createObjectURL(new Blob([csv], { type: 'text/csv' }));
        a.download = `${s.name}_${range.file}.csv`;
        a.click();
    };

    // Real time axis: always from the start of the range to its end, so days or hours without readings
    // show as empty space. A gap of over 5 minutes breaks the line (null point) instead of joining across it.
    const points = [];
    rows.forEach((r, i) => {
        if (i > 0 && r.ts - rows[i - 1].ts > 5 * MIN) points.push({ x: r.ts - 1, y: null });
        points.push({ x: r.ts, y: r.level });
    });
    const flat = (value, color, label) => ({ label, data: [{ x: start, y: value }, { x: end, y: value }], borderColor: color, borderDash: [6, 4], borderWidth: 1.5, pointRadius: 0, pointHoverRadius: 0 });
    const hourly = tab === '24h';
    if (state.historyChart) state.historyChart.destroy();
    state.historyChart = new window.Chart(document.getElementById('historyChart'), {
        type: 'line',
        data: {
            datasets: [
                { label: 'Water level (cm)', data: points, borderColor: '#2563EB', backgroundColor: 'rgba(37,99,235,0.12)', fill: true, pointRadius: 0, pointHoverRadius: 5, borderWidth: 3 },
                flat(WARN_LEVEL_CM, '#F59E0B', `Warning (${WARN_LEVEL_CM} cm)`),
                flat(CRIT_LEVEL_CM, '#EF4444', `Critical (${CRIT_LEVEL_CM} cm)`)
            ]
        },
        plugins: [guideLine],
        options: {
            responsive: true, maintainAspectRatio: false, animation: false,
            // Hover anywhere on the chart: shows the reading nearest in time, not only when touching the line
            interaction: { mode: 'nearest', axis: 'x', intersect: false },
            plugins: {
                legend: { position: 'bottom', labels: { boxWidth: 14, boxHeight: 2 } },
                tooltip: {
                    titleFont: { size: 14 }, bodyFont: { size: 14 }, padding: 10,
                    filter: (item) => item.datasetIndex === 0,   // the reading only, not the Warning/Critical lines
                    callbacks: { title: (items) => (items.length ? new Date(items[0].parsed.x).toLocaleString() : undefined), label: (item) => ` ${item.parsed.y.toFixed(2)} cm` }
                }
            },
            scales: {
                y: { beginAtZero: true, max: 100 },
                x: {
                    type: 'linear', min: start, max: end, grid: { display: false },
                    // Labels on Manila midnights (days) or on 12 AM / 4 AM / 8 AM ... (24 hours).
                    // shortcut: fixed +8 offset (the Philippines has no daylight saving); a viewer in another
                    // time zone sees their own clock times on Manila-aligned marks. Upgrade: format with timeZone: 'Asia/Manila'.
                    afterBuildTicks: (axis) => {
                        const step = hourly ? 4 * HOUR : DAY;
                        axis.ticks = [];
                        for (let t = Math.ceil((start + 8 * HOUR) / step) * step - 8 * HOUR; t <= end; t += step) axis.ticks.push({ value: t });
                    },
                    ticks: {
                        maxRotation: 0, autoSkip: false,
                        callback: (v) => hourly
                            ? new Date(v).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })
                            : new Date(v).toLocaleDateString([], { month: 'short', day: 'numeric' })
                    }
                }
            }
        }
    });
}

async function loadAlerts(s) {
    const set = (id, text) => { const el = document.getElementById(id); if (el) el.textContent = text; };
    const when = (ms) => (ms ? `${ageText(ms)} (${new Date(ms).toLocaleString()})` : 'None yet');
    try {
        const a = (await getDoc(doc(db, 'alert_state', s.id))).data() || {};
        // lastFloodEmailType is only saved from this update on; older alerts show the time only
        set('alertFlood', (a.lastFloodEmailType ? a.lastFloodEmailType.toUpperCase() + ' · ' : '') + when(a.lastFloodEmail));
        set('alertOffline', when(a.lastOfflineEmail));
    } catch {
        set('alertFlood', '--');
        set('alertOffline', '--');
    }
}