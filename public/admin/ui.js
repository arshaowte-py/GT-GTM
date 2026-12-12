// Shared admin UI, Frido DS v2 / STF Portal: icons, the Quick-select date-range picker, sortable tables with CSV,
// the ⌘K command palette and the day/night theme. No dependencies.
const esc = (v) => String(v ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

// ---------- icons (line, 24 grid, stroke 1.7) ----------
const P = {
  route: '<circle cx="6" cy="19" r="2"/><circle cx="18" cy="5" r="2"/><path d="M8 19h8.5a3.5 3.5 0 0 0 0-7h-9a3.5 3.5 0 0 1 0-7H16"/>',
  camera: '<path d="M4 8h3l2-3h6l2 3h3v11H4z"/><circle cx="12" cy="13" r="3.5"/>',
  send: '<path d="M21 3 3 10.5l7 2.5 2.5 7z"/><path d="m10 13 4-4"/>',
  map: '<path d="M12 21s-7-6.1-7-11.5a7 7 0 0 1 14 0C19 14.9 12 21 12 21z"/><circle cx="12" cy="9.5" r="2.5"/>',
  flask: '<path d="M9 3h6M10 3v6L4.5 18.5A1.7 1.7 0 0 0 6 21h12a1.7 1.7 0 0 0 1.5-2.5L14 9V3"/><path d="M7.5 15h9"/>',
  users: '<circle cx="9" cy="8" r="3.5"/><path d="M2.5 20a6.5 6.5 0 0 1 13 0"/><path d="M16 4.6a3.5 3.5 0 0 1 0 6.8M18 14.2a6.5 6.5 0 0 1 3.5 5.8"/>',
  calendar: '<rect x="3.5" y="5" width="17" height="15" rx="2"/><path d="M3.5 10h17M8 3v4M16 3v4"/>',
  gear: '<circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1z"/>',
  bell: '<path d="M6 16V11a6 6 0 0 1 12 0v5l1.5 2h-15z"/><path d="M10 20.5a2 2 0 0 0 4 0"/>',
  search: '<circle cx="11" cy="11" r="6.5"/><path d="m20 20-4.2-4.2"/>',
  sidebar: '<rect x="3.5" y="4.5" width="17" height="15" rx="2.5"/><path d="M9.5 4.5v15"/>',
  menu: '<path d="M4 7h16M4 12h16M4 17h16"/>',
  sun: '<circle cx="12" cy="12" r="4"/><path d="M12 2.5v2M12 19.5v2M4.6 4.6 6 6M18 18l1.4 1.4M2.5 12h2M19.5 12h2M4.6 19.4 6 18M18 6l1.4-1.4"/>',
  moon: '<path d="M20 14.5A8 8 0 0 1 9.5 4a8 8 0 1 0 10.5 10.5z"/>',
  out: '<path d="M14 4h4a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2h-4"/><path d="M10 8l-4 4 4 4M6 12h10"/>',
  down: '<path d="M12 4v11M7 10l5 5 5-5M5 20h14"/>',
  chev: '<path d="m9 6 6 6-6 6"/>',
  left: '<path d="m15 6-6 6 6 6"/>',
  cal: '<rect x="3.5" y="5" width="17" height="15" rx="2"/><path d="M3.5 10h17M8 3v4M16 3v4"/>',
  x: '<path d="M6 6l12 12M18 6 6 18"/>',
  pulse: '<path d="M3 12h4l2.5-6 4 12 2.5-6H21"/>',
  target: '<circle cx="12" cy="12" r="8.5"/><circle cx="12" cy="12" r="4.5"/><circle cx="12" cy="12" r="1"/>',
};
export const icon = (n, cls = '') => `<svg class="ic ${cls}" viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round">${P[n] || ''}</svg>`;

// ---------- dates (IST, YYYY-MM-DD) ----------
const DAY = 864e5;
export const istToday = () => new Date(Date.now() + 5.5 * 36e5).toISOString().slice(0, 10);
export const addDays = (d, n) => new Date(Date.parse(d + 'T00:00:00Z') + n * DAY).toISOString().slice(0, 10);
const diff = (a, b) => Math.round((Date.parse(b + 'T00:00:00Z') - Date.parse(a + 'T00:00:00Z')) / DAY);
const fmtD = (d, y = false) => new Date(d + 'T06:00:00Z').toLocaleDateString('en-IN', { day: 'numeric', month: 'short', ...(y ? { year: 'numeric' } : {}) });
const dow = (d) => (new Date(d + 'T06:00:00Z').getUTCDay() + 6) % 7; // Mon 0
const fyStart = (d) => { const [y, m] = d.split('-').map(Number); return `${m >= 4 ? y : y - 1}-04-01`; };
const qStart = (d) => { const [y, m] = d.split('-').map(Number); const qm = m >= 4 ? 4 + 3 * Math.floor((m - 4) / 3) : 1; return `${y}-${String(qm).padStart(2, '0')}-01`; };
const monthAdd = (ym, n) => { const [y, m] = ym.split('-').map(Number); const t = y * 12 + (m - 1) + n; return `${Math.floor(t / 12)}-${String(t % 12 + 1).padStart(2, '0')}`; };
export function rangeLabel(r) {
  if (r.label) return r.label;
  return r.from === r.to ? fmtD(r.from, true) : `${fmtD(r.from)} – ${fmtD(r.to, true)}`;
}

/** Quick-select presets. Quarters and years follow the Indian financial year (April). */
function presets(mode, min, max) {
  const t = max, out = [{ k: 'today', l: 'Today', r: { from: t, to: t } }, { k: 'yday', l: 'Yesterday', r: { from: addDays(t, -1), to: addDays(t, -1) } }];
  if (mode === 'day') return out;
  out.push({ k: 'last', l: 'Last', sub: [7, 14, 30, 90].map((n) => ({ l: `Last ${n} days`, r: { from: addDays(t, 1 - n), to: t } })) });
  out.push({ k: 'ptd', l: 'Period to date', sub: [
    { l: 'Week to date', r: { from: addDays(t, -dow(t)), to: t } }, { l: 'Month to date', r: { from: t.slice(0, 8) + '01', to: t } },
    { l: 'Quarter to date', r: { from: qStart(t), to: t } }, { l: 'Year to date (FY)', r: { from: fyStart(t), to: t } }] });
  const fy = fyStart(t), fyY = Number(fy.slice(0, 4));
  out.push({ k: 'q', l: 'Quarters', sub: [0, 1, 2, 3].map((i) => { const s = monthAdd(fy.slice(0, 7), 3 * i) + '-01', e = addDays(monthAdd(s.slice(0, 7), 3) + '-01', -1);
    return { l: `Q${i + 1} FY${String(fyY + 1).slice(2)}`, r: { from: s, to: e > t ? t : e }, off: s > t }; }) });
  return out.map((p) => ({ ...p, sub: p.sub?.map((s) => ({ ...s, label: s.l, off: s.off || s.r.to < min })) }));
}

// ---------- date-range picker (one open at a time, drawn in #drp-root) ----------
const DP = { open: null };
/** Trigger button. opts: { id, mode: 'range'|'day', value: {from,to,label}, min, max, scope } */
export function dateButton(o) {
  DP.cfg = DP.cfg || {}; DP.cfg[o.id] = o;
  return `<button class="drp-btn" data-drp="${esc(o.id)}" aria-haspopup="dialog">${icon('cal')}<span>${esc(rangeLabel(o.value))}</span>${o.scope ? `<em>· ${esc(o.scope)}</em>` : ''}</button>`;
}
function openPicker(id, anchor) {
  const o = DP.cfg[id]; if (!o) return;
  DP.open = { id, o, draft: { ...o.value }, pick: null, fly: null, month: monthAdd(o.value.to.slice(0, 7), -1), anchor };
  drawPicker();
}
function closePicker() { DP.open = null; const r = document.getElementById('drp-root'); if (r) r.innerHTML = ''; }
function monthGrid(ym, st) {
  const { o, draft } = st, first = ym + '-01', start = addDays(first, -dow(first)), today = istToday();
  const name = new Date(first + 'T06:00:00Z').toLocaleDateString('en-IN', { month: 'long', year: 'numeric' });
  let cells = '';
  for (let i = 0; i < 42; i++) {
    const d = addDays(start, i), out = d.slice(0, 7) !== ym, off = d < o.min || d > o.max;
    const inR = d >= draft.from && d <= draft.to, edge = d === draft.from || d === draft.to;
    cells += out ? '<span class="dd blank"></span>' : `<button class="dd ${inR ? 'in' : ''} ${edge ? 'edge' : ''} ${d === today ? 'today' : ''}" data-dpday="${d}" ${off ? 'disabled' : ''}>${Number(d.slice(8))}</button>`;
  }
  return `<div class="dm"><b>${esc(name)}</b><div class="dw">${['M', 'T', 'W', 'T', 'F', 'S', 'S'].map((x) => `<span>${x}</span>`).join('')}</div><div class="dg">${cells}</div></div>`;
}
function drawPicker() {
  const st = DP.open; if (!st) return;
  let root = document.getElementById('drp-root');
  if (!root) { root = document.createElement('div'); root.id = 'drp-root'; document.body.append(root); }
  const { o, draft } = st, ps = presets(o.mode, o.min, o.max), days = diff(draft.from, draft.to) + 1;
  const fly = ps.find((p) => p.k === st.fly);
  const left = `<div class="dq"><div class="dlab">Quick select</div>${ps.map((p) => p.sub
    ? `<button class="dqi ${st.fly === p.k ? 'on' : ''}" data-dpfly="${p.k}">${esc(p.l)}${icon('chev')}</button>`
    : `<button class="dqi" data-dpset="${p.r.from}|${p.r.to}|${esc(p.l)}" ${p.r.from < o.min ? 'disabled' : ''}>${esc(p.l)}</button>`).join('')}
    ${fly ? `<div class="dfly">${fly.sub.map((s) => `<button class="dqi" data-dpset="${s.r.from < o.min ? o.min : s.r.from}|${s.r.to}|${esc(s.l)}" ${s.off ? 'disabled' : ''}>${esc(s.l)}</button>`).join('')}</div>` : ''}</div>`;
  const inputs = o.mode === 'day'
    ? `<label class="din"><span>Day</span><input data-dpin="from" value="${draft.from}" inputmode="numeric" maxlength="10"></label>`
    : `<label class="din"><span>Start</span><input data-dpin="from" value="${draft.from}" inputmode="numeric" maxlength="10"></label><span class="darr">→</span><label class="din"><span>End</span><input data-dpin="to" value="${draft.to}" inputmode="numeric" maxlength="10"></label>`;
  root.innerHTML = `<div class="drp-scrim" data-dpclose></div><div class="drp" role="dialog" aria-label="Choose dates">
    ${left}<div class="dmain"><div class="drow">${inputs}</div>
      <div class="dcal"><button class="dnav" data-dpnav="-1" aria-label="Earlier month">${icon('left')}</button>${monthGrid(st.month, st)}${monthGrid(monthAdd(st.month, 1), st)}<button class="dnav" data-dpnav="1" aria-label="Later month">${icon('chev')}</button></div>
      <div class="dfoot"><span>${esc(draft.label || (o.mode === 'day' ? 'Custom day' : 'Custom'))} · ${esc(rangeLabel({ ...draft, label: '' }))}${o.mode === 'day' ? '' : ` · ${days} day${days > 1 ? 's' : ''}`}</span>
        <button class="btn light sm" data-dpclose>Cancel</button><button class="btn dark sm" data-dpapply>Apply</button></div></div></div>`;
  const pop = root.querySelector('.drp'), a = st.anchor?.getBoundingClientRect();
  if (a && innerWidth >= 700) { pop.style.top = Math.min(a.bottom + 8, innerHeight - pop.offsetHeight - 8) + 'px'; pop.style.left = Math.max(8, Math.min(a.left, innerWidth - pop.offsetWidth - 16)) + 'px'; }
}
document.addEventListener('click', (e) => {
  const b = e.target.closest('[data-drp]');
  if (b) { e.stopPropagation(); DP.open?.id === b.dataset.drp ? closePicker() : openPicker(b.dataset.drp, b); return; }
  const st = DP.open; if (!st) return;
  const t = e.target.closest('[data-dpclose],[data-dpapply],[data-dpset],[data-dpfly],[data-dpday],[data-dpnav]'); if (!t) return;
  e.stopPropagation();
  const d = t.dataset;
  if ('dpclose' in d) return closePicker();
  if ('dpapply' in d) { const o = st.o, v = { ...st.draft }; closePicker(); o.onApply(v); return; }
  if (d.dpset) { const [from, to, label] = d.dpset.split('|'); st.draft = { from, to, label }; st.fly = null; st.month = monthAdd(to.slice(0, 7), -1); st.pick = null; return drawPicker(); }
  if (d.dpfly) { st.fly = st.fly === d.dpfly ? null : d.dpfly; return drawPicker(); }
  if (d.dpnav) { st.month = monthAdd(st.month, Number(d.dpnav)); return drawPicker(); }
  if (d.dpday) {
    const day = d.dpday;
    if (st.o.mode === 'day' || !st.pick) { st.draft = { from: day, to: day, label: '' }; st.pick = st.o.mode === 'day' ? null : day; }
    else { st.draft = day < st.pick ? { from: day, to: st.pick, label: '' } : { from: st.pick, to: day, label: '' }; st.pick = null; }
    return drawPicker();
  }
}, true);
document.addEventListener('change', (e) => {
  const t = e.target.closest('[data-dpin]'); if (!t || !DP.open) return;
  const st = DP.open, v = t.value.trim();
  if (!/^\d{4}-\d{2}-\d{2}$/.test(v) || v < st.o.min || v > st.o.max) { t.classList.add('bad'); return; }
  if (st.o.mode === 'day') st.draft = { from: v, to: v, label: '' };
  else { st.draft = { ...st.draft, [t.dataset.dpin]: v, label: '' }; if (st.draft.from > st.draft.to) st.draft = { from: st.draft.to, to: st.draft.from, label: '' }; }
  st.month = monthAdd(v.slice(0, 7), -1); drawPicker();
});
document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && DP.open) closePicker(); });
addEventListener('resize', () => DP.open && drawPicker());

// ---------- sortable tables + CSV ----------
const SORTS = {};
const numOf = (s) => { const m = String(s).replace(/[₹,\s]/g, '').match(/^-?\d+(\.\d+)?/); return m ? Number(m[0]) : null; };
const blank = (s) => !s || /^(–|-|—|none yet|not set|no name)$/i.test(s.trim());
function sortTable(table, col, dir) {
  const rows = [...table.rows].slice(1);
  if (!rows.length || rows.some((r) => r.cells.length === 1 && r.cells[0].colSpan > 1)) return;
  const val = (r) => (r.cells[col]?.dataset.v ?? r.cells[col]?.textContent ?? '').trim();
  const nums = rows.every((r) => blank(val(r)) || numOf(val(r)) !== null);
  rows.sort((a, b) => {
    const x = val(a), y = val(b);
    if (blank(x) !== blank(y)) return blank(x) ? 1 : -1;
    const c = nums ? numOf(x) - numOf(y) : x.localeCompare(y, 'en', { numeric: true, sensitivity: 'base' });
    return dir === 'asc' ? c : -c;
  });
  const parent = rows[0].parentNode; rows.forEach((r) => parent.append(r));
  [...table.rows[0].cells].forEach((th, i) => th.setAttribute('aria-sort', i === col ? (dir === 'asc' ? 'ascending' : 'descending') : 'none'));
}
function csvOf(table) {
  const q = (s) => { s = String(s).replace(/\s+/g, ' ').trim(); if (/^[=+\-@]/.test(s)) s = "'" + s; return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s; };
  return '﻿' + [...table.rows].map((r) => [...r.cells].map((c) => q(c.textContent)).join(',')).join('\n');
}
/** Make every table under root sortable (click or Enter on a heading) and give it a CSV link. key keeps sort per page. */
export function enhanceTables(root, key) {
  root.querySelectorAll('table').forEach((t, ti) => {
    if (t.classList.contains('plain') || !t.rows.length || !t.rows[0].querySelector('th')) return;
    const id = key + ':' + ti;
    [...t.rows[0].cells].forEach((th, i) => {
      th.tabIndex = 0; th.classList.add('sortable'); if (!th.hasAttribute('aria-sort')) th.setAttribute('aria-sort', 'none');
      const go = () => { const s = SORTS[id]; SORTS[id] = { col: i, dir: s?.col === i && s.dir === 'asc' ? 'desc' : 'asc' }; sortTable(t, i, SORTS[id].dir); };
      th.onclick = go; th.onkeydown = (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); go(); } };
    });
    if (SORTS[id]) sortTable(t, SORTS[id].col, SORTS[id].dir);
    const wrap = t.closest('.scroll') || t;
    if (!wrap.nextElementSibling?.classList?.contains('csvrow')) {
      const name = (t.closest('.panel')?.querySelector('h2')?.textContent || 'table').trim().toLowerCase().replace(/[^a-z0-9]+/g, '-');
      const row = document.createElement('div'); row.className = 'csvrow';
      row.innerHTML = `<button class="csvb" type="button">${icon('down')}CSV</button>`;
      row.firstChild.onclick = () => { const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([csvOf(t)], { type: 'text/csv' })); a.download = `${name}-${istToday()}.csv`; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 2000); };
      wrap.after(row);
    }
  });
}

// ---------- theme ----------
export const theme = () => document.documentElement.dataset.theme === 'dark' ? 'dark' : 'light';
export function toggleTheme() {
  const t = theme() === 'dark' ? 'light' : 'dark';
  document.documentElement.dataset.theme = t;
  try { localStorage.setItem('fr-theme', t); } catch { /* storage blocked: session only */ }
  document.dispatchEvent(new CustomEvent('fr-theme', { detail: t }));
}

// ---------- ⌘K command palette ----------
const CK = { items: [], q: '', i: 0, onPick: null };
export function openPalette(items, onPick) {
  CK.items = items; CK.onPick = onPick; CK.q = ''; CK.i = 0;
  let root = document.getElementById('cmdk-root');
  if (!root) { root = document.createElement('div'); root.id = 'cmdk-root'; document.body.append(root); }
  root.innerHTML = `<div class="cmdk-scrim" data-ckclose></div><div class="cmdk" role="dialog" aria-label="Search"><div class="cmdk-in">${icon('search')}<input id="cmdk-q" placeholder="Search pages, reps, localities" autocomplete="off" aria-label="Search"><kbd>Esc</kbd></div><div class="cmdk-list" id="cmdk-list"></div></div>`;
  drawList(); setTimeout(() => document.getElementById('cmdk-q')?.focus(), 0);
}
const matches = () => { const q = CK.q.trim().toLowerCase(); return (q ? CK.items.filter((x) => (x.label + ' ' + (x.hint || '') + ' ' + (x.group || '')).toLowerCase().includes(q)) : CK.items).slice(0, 30); };
function drawList() {
  const el = document.getElementById('cmdk-list'); if (!el) return;
  const m = matches(); CK.i = Math.min(CK.i, Math.max(0, m.length - 1));
  let g = '';
  el.innerHTML = m.map((x, i) => { const head = x.group !== g ? `<div class="cmdk-g">${esc((g = x.group))}</div>` : ''; return `${head}<button class="cmdk-it ${i === CK.i ? 'on' : ''}" data-cki="${i}">${icon(x.icon || 'chev')}<span>${esc(x.label)}</span>${x.hint ? `<small>${esc(x.hint)}</small>` : ''}</button>`; }).join('') || '<p class="cmdk-none">Nothing matches.</p>';
}
function closePalette() { const r = document.getElementById('cmdk-root'); if (r) r.innerHTML = ''; }
const paletteOpen = () => !!document.getElementById('cmdk-q');
document.addEventListener('input', (e) => { if (e.target.id === 'cmdk-q') { CK.q = e.target.value; CK.i = 0; drawList(); } });
document.addEventListener('keydown', (e) => {
  if (!paletteOpen()) return;
  const m = matches();
  if (e.key === 'Escape') { e.preventDefault(); closePalette(); }
  else if (e.key === 'ArrowDown') { e.preventDefault(); CK.i = Math.min(CK.i + 1, m.length - 1); drawList(); }
  else if (e.key === 'ArrowUp') { e.preventDefault(); CK.i = Math.max(CK.i - 1, 0); drawList(); }
  else if (e.key === 'Enter' && m[CK.i]) { e.preventDefault(); const x = m[CK.i]; closePalette(); CK.onPick(x); }
});
document.addEventListener('click', (e) => {
  if (e.target.closest('[data-ckclose]')) { closePalette(); return; }
  const b = e.target.closest('[data-cki]'); if (!b) return;
  const x = matches()[Number(b.dataset.cki)]; closePalette(); if (x) CK.onPick(x);
});
