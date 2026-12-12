// Frido Care Field: admin. Beat plans, Field (day plans and visit proof), Invites (link funnel), Lead map, Source Lab, Team.
// Add ?demo=1 to try it with made-up numbers and no sign-in.
import { planner } from './planner.js';
import { leaflet, makeMap } from './maps.js';
import { icon, dateButton, enhanceTables, toggleTheme, theme, openPalette, addDays, rangeLabel } from './ui.js';
const DEMO = new URLSearchParams(location.search).has('demo');
const $ = (s, el = document) => el.querySelector(s);
const esc = (v) => String(v ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const fmt = (n) => Number(n || 0).toLocaleString('en-IN');
const S = { navMin: (() => { try { return localStorage.getItem('gt-nav-min') === '1'; } catch { return false; } })(), navOpen: false, closed: (() => { try { return JSON.parse(localStorage.getItem('gt-nav-closed') || '{}'); } catch { return {}; } })(), tab: 'live', live: null, field: null, fday: '', ffilter: 'all', frep: '', photos: {}, me: null, map: null, metric: 'contacts', sel: null, lab: null, areas: null, runs: null, plan: null, log: '', reps: null, over: null, busy: false };

function toast(m) { const t = $('#toast'); t.textContent = m; t.classList.add('on'); clearTimeout(toast.t); toast.t = setTimeout(() => t.classList.remove('on'), 2600); }
let getToken = async () => null, demo = null;
async function api(path, body) {
  if (DEMO) { demo = demo || await import('/admin/demo.js'); return demo.demoApi(path, body); }
  const r = await fetch('/api' + path, { method: body ? 'POST' : 'GET', headers: { authorization: 'Bearer ' + (await getToken()), ...(body ? { 'content-type': 'application/json' } : {}) }, body: body ? JSON.stringify(body) : undefined });
  const j = await r.json().catch(() => ({}));
  if (r.status === 401 && typeof stfToken === 'function' && stfToken()) { setStf(''); location.reload(); }   // email session ended
  if (!r.ok) { const e = new Error(j.error || 'server_error'); e.status = r.status; throw e; }
  return j;
}
const fail = (e) => toast(e.status === 403 ? 'Admins only.' : 'That did not work. Try again.');

// ---------- Field: day plans, visit proof, skipped clinics ----------
const OUTCOME = { met: ['Met', ''], interested: ['Interested', 'ok'], onboarded: ['Onboarded', 'ok'], revisit: ['Revisit', ''], not_met: ['Not met', 'warn'] };
const FLAG = { too_far: 'Off-site', no_gps: 'No GPS', low_accuracy: 'Weak GPS', clinic_no_location: 'Clinic has no pin' };
const istToday = () => new Date(Date.now() + 5.5 * 3600000).toISOString().slice(0, 10);
const timeOf = (iso) => iso ? new Date(iso).toLocaleTimeString('en-IN', { hour: 'numeric', minute: '2-digit' }) : '';
function locPill(v) {
  if (!v.flagged) return `<span class="pillx ok">At clinic${v.distanceM != null ? ', ' + fmt(v.distanceM) + ' m' : ''}</span>`;
  return `<span class="pillx warn">${esc(FLAG[v.flagReason] || 'Check location')}${v.flagReason === 'too_far' && v.distanceM != null ? ', ' + (v.distanceM >= 1000 ? (v.distanceM / 1000).toFixed(1) + ' km' : fmt(v.distanceM) + ' m') : ''}</span>`;
}
function viewField() {
  const f = S.field;
  const head = `<div class="fbar">
      ${f ? `<label class="pick"><span>Rep</span><select data-frep><option value="">Everyone</option>${[...new Set([...f.plans.map((p) => p.rep), ...f.visits.map((v) => v.rep)])].filter(Boolean).sort().map((r) => `<option ${S.frep === r ? 'selected' : ''}>${esc(r)}</option>`).join('')}</select></label>` : ''}
      <button class="btn light sm" data-act="freload">Refresh</button></div>`;
  if (!f) return head + '<div class="sk" style="height:520px"></div>';
  const byRep = (x) => !S.frep || x.rep === S.frep;
  const plans = f.plans.filter(byRep), allV = f.visits.filter(byRep);
  const visits = S.ffilter === 'review' ? allV.filter((v) => v.review) : allV;
  const skips = plans.flatMap((p) => p.skips.map((k) => ({ ...k, rep: p.rep })));
  const tot = plans.reduce((a, p) => ({ planned: a.planned + p.planned, visited: a.visited + p.visited, skipped: a.skipped + p.skipped }), { planned: 0, visited: 0, skipped: 0 });
  const review = allV.filter((v) => v.review).length;
  return `${head}
  <div class="kpis wide">
    <div class="kpi"><b>${plans.length}</b><span>Reps started</span></div>
    <div class="kpi"><b>${fmt(allV.length)}</b><span>Visits</span></div>
    <div class="kpi"><b>${tot.planned ? Math.round(100 * tot.visited / tot.planned) + '%' : '–'}</b><span>Plan done</span></div>
    <div class="kpi"><b>${allV.filter((v) => v.outcome === 'onboarded').length}</b><span>Onboarded</span></div>
    <div class="kpi"><b>${allV.filter((v) => v.outcome === 'interested').length}</b><span>Interested</span></div>
    <div class="kpi ${review ? 'warn' : ''}"><b>${review}</b><span>To review</span></div>
  </div>
  <section class="panel"><h2>Day plans</h2><div class="sub">The areas each rep picked, and how much of their list they covered. Change counts how often they switched area.</div><div class="scroll"><table>
    <tr><th>Rep</th><th>Areas</th><th>Started</th><th style="width:28%">Progress</th><th class="r">Planned</th><th class="r">Visited</th><th class="r">Skipped</th><th class="r">Left</th><th class="r">Changes</th></tr>
    ${plans.map((p) => { const pc = p.planned ? Math.round(100 * p.visited / p.planned) : 0; const sk = p.planned ? Math.round(100 * p.skipped / p.planned) : 0;
      return `<tr><td><b>${esc(p.rep)}</b></td><td>${esc(p.areas.join(', '))}</td><td>${esc(timeOf(p.startedAt))}</td>
      <td><div class="prog" title="${pc}% visited, ${sk}% skipped"><i style="width:${pc}%"></i><i class="sk2" style="width:${sk}%"></i></div></td>
      <td class="r">${p.planned}</td><td class="r">${p.visited}</td><td class="r">${p.skipped ? `<span class="pillx warn">${p.skipped}</span>` : 0}</td><td class="r">${p.open}</td><td class="r">${p.restarts || 0}</td></tr>`; }).join('') || `<tr><td colspan="9" class="muted">No rep started a day plan${S.frep ? ' for this rep' : ''}.</td></tr>`}
  </table></div></section>
  <section class="panel"><div class="phead"><div><h2>Visits</h2><div class="sub">Newest first. To review: off-site, no GPS, or a photo taken long before the location was read.</div></div>
    <div class="seg" role="group" aria-label="Which visits"><button data-ffilter="all" aria-pressed="${S.ffilter === 'all'}">All ${allV.length}</button><button data-ffilter="review" aria-pressed="${S.ffilter === 'review'}">To review ${review}</button></div></div>
    <div class="vgrid">${visits.map((v) => `<article class="vcard ${v.review ? 'rev' : ''}">
      <button class="thumb" ${v.photo ? `data-photo="${esc(v.id)}"` : 'disabled'} aria-label="${v.photo ? 'Open the photo of ' + esc(v.name) : 'No photo'}">${v.photo ? (S.photos[v.id] ? `<img src="${S.photos[v.id]}" alt="">` : `<span class="ph" data-need="${esc(v.id)}"></span>`) : '<span class="nop">No photo</span>'}</button>
      <div class="vbody">
        <div class="vtop"><b>${esc(v.name || 'Clinic')}</b><span class="muted">${esc(timeOf(v.at))}</span></div>
        <div class="muted vsub">${esc(v.rep)}  •  ${esc(v.area || '')}</div>
        <div class="pills"><span class="pillx ${(OUTCOME[v.outcome] || [])[1] || ''}">${esc((OUTCOME[v.outcome] || [v.outcome])[0])}</span>${locPill(v)}${v.photoStale ? '<span class="pillx warn">Old photo</span>' : ''}</div>
        ${v.summary ? `<p class="vsum">${esc(v.summary)}</p>` : ''}
        ${v.tags.length ? `<div class="vtags">${v.tags.map((t) => `<span>${esc(t)}</span>`).join('')}</div>` : ''}
        ${v.maps ? `<a class="link" href="${esc(v.maps)}" target="_blank" rel="noopener">Where the photo was taken${v.accuracy ? ` (±${fmt(v.accuracy)} m)` : ''}</a>` : '<span class="muted small">No location</span>'}
      </div></article>`).join('') || `<p class="muted">${S.ffilter === 'review' ? 'Nothing to review.' : 'No visits on this day.'}</p>`}</div></section>
  <section class="panel"><h2>Skipped clinics</h2><div class="sub">Shut down, not found and not a physio clinic usually mean the lead data needs fixing.</div><div class="scroll"><table>
    <tr><th>Time</th><th>Rep</th><th>Clinic</th><th>Area</th><th>Reason</th><th>Note</th></tr>
    ${skips.map((k) => `<tr><td>${esc(timeOf(k.at))}</td><td>${esc(k.rep)}</td><td>${esc(k.name)}</td><td>${esc(k.area)}</td><td><span class="pillx ${/Shut|find|Not a/.test(k.reason) ? 'bad' : ''}">${esc(k.reason)}</span></td><td>${esc(k.note) || '<span class="muted">–</span>'}</td></tr>`).join('') || '<tr><td colspan="6" class="muted">No clinics skipped.</td></tr>'}
  </table></div></section>`;
}
// Photos need the admin's sign-in, so they are fetched with the token and shown from memory.
async function photoUrl(id) {
  if (S.photos[id]) return S.photos[id];
  if (DEMO) { demo = demo || await import('/admin/demo.js'); return (S.photos[id] = demo.demoPhoto(id)); }
  const r = await fetch('/api/admin/proof/' + encodeURIComponent(id), { headers: { authorization: 'Bearer ' + (await getToken()) } });
  if (!r.ok) throw new Error('photo');
  return (S.photos[id] = URL.createObjectURL(await r.blob()));
}
function fillThumbs() {
  document.querySelectorAll('[data-need]').forEach((el) => {
    const id = el.dataset.need; el.removeAttribute('data-need');
    photoUrl(id).then((u) => { el.outerHTML = `<img src="${u}" alt="">`; }).catch(() => { el.outerHTML = '<span class="nop">Photo missing</span>'; });
  });
}
async function openPhoto(id) {
  const v = S.field?.visits.find((x) => x.id === id); if (!v) return;
  const box = $('#lightbox'); box.hidden = false;
  box.innerHTML = `<div class="lb-in"><button class="lb-x" data-act="lbclose" aria-label="Close">×</button><div class="lb-img"><span class="muted">Loading photo…</span></div>
    <div class="lb-cap"><b>${esc(v.name)}</b><span>${esc(v.rep)}, ${esc(timeOf(v.at))}  •  ${esc((OUTCOME[v.outcome] || [v.outcome])[0])}</span>${v.maps ? `<a class="link" href="${esc(v.maps)}" target="_blank" rel="noopener">Open in Google Maps</a>` : ''}</div></div>`;
  try { const u = await photoUrl(id); $('.lb-img', box).innerHTML = `<img src="${u}" alt="Proof photo, ${esc(v.name)}">`; }
  catch { $('.lb-img', box).innerHTML = '<span class="muted">The photo could not be loaded.</span>'; }
}
async function loadField() {
  const day = fieldDay();
  try { const [p, v] = await Promise.all([api('/admin/plans?day=' + day), api('/admin/visits?day=' + day)]); S.field = { plans: p.plans, visits: v.visits, summary: v.summary }; }
  catch (e) { fail(e); }
  if (S.tab === 'field') render();
}

// ---------- Lead map ----------
const ZONE_COL = { West: '#307FE2', North: '#159616', East: '#B39200', South: '#1D4D8A', Central: '#636363' };
const METRICS = { contacts: 'All contacts', uncalled: 'Uncalled mobiles', visited: 'Visited', converted: 'Converted' };
const STAGES = ['Not called', 'Attempted', 'Connected', 'Meeting', 'Converted'];
const STAGE_COL = ['#9D9D9D', '#B39200', '#307FE2', '#1D4D8A', '#159616'];
let leadLayers = null;
async function mountLeadMap() {
  const el = document.getElementById('leadmap'), m = S.map; if (!el || !m) return;
  let L; try { L = await leaflet(); } catch { el.innerHTML = '<p class="muted" style="padding:20px">The map could not load. Check your internet.</p>'; return; }
  if (!document.body.contains(el)) return;
  const map = makeMap(L, el, { zoom: 11 });
  if (leadLayers) leadLayers.remove();
  leadLayers = L.layerGroup().addTo(map);
  for (const p of m.points) L.circleMarker([p[0], p[1]], { radius: 3, stroke: false, fillColor: STAGE_COL[p[3]] || '#9AA0A6', fillOpacity: .75 }).addTo(leadLayers);
  const max = Math.max(1, ...m.areas.map((a) => a[S.metric]));
  for (const a of [...m.areas].sort((x, y) => y[S.metric] - x[S.metric])) {
    const v = a[S.metric]; if (!v) continue;
    const d = Math.round(22 + 40 * Math.sqrt(v / max));
    const icon = L.divIcon({ className: '', iconSize: [d, d], iconAnchor: [d / 2, d / 2], html: `<div class="lm-bub ${S.sel === a.area ? 'on' : ''}" style="width:${d}px;height:${d}px;background:${ZONE_COL[a.zone] || '#888'}cc">${fmt(v)}</div>` });
    L.marker([a.lat, a.lng], { icon, riseOnHover: true }).bindTooltip(`${esc(a.area)}: ${fmt(v)} ${esc(METRICS[S.metric].toLowerCase())}`).on('click', () => { S.sel = S.sel === a.area ? null : a.area; render(); }).addTo(leadLayers);
  }
  if (!el._fitted) { map.setView([18.53, 73.85], 11); el._fitted = 1; }
  setTimeout(() => map.invalidateSize(), 0);
}
function viewMap() {
  const m = S.map; if (!m) return '<div class="sk" style="height:520px"></div>';
  const t = m.totals, sel = m.areas.find((a) => a.area === S.sel);
  const stMax = Math.max(1, ...t.byStage);
  return `<div class="grid2">
    <section class="panel"><h2>Lead map, ${esc(m.city)}</h2><div class="sub">One circle per locality, sized by the number picked below; click one for its numbers. Small dots are clinics with an exact location, coloured by funnel stage.</div>
      <div class="seg" role="group" aria-label="What the circles show">${Object.entries(METRICS).map(([k, l]) => `<button data-metric="${k}" aria-pressed="${S.metric === k}">${l}</button>`).join('')}</div>
      <div id="leadmap" class="lmap" role="img" aria-label="Contacts by locality on a map of Pune"></div>
      <div class="legend">${Object.entries(ZONE_COL).map(([z, c]) => `<span><i style="background:${c}"></i>${z}</span>`).join('')}<span class="muted">Dots:</span>${STAGES.map((n, i) => `<span><i style="background:${STAGE_COL[i]}"></i>${n}</span>`).join('')}</div>
    </section>
    <div>
      <section class="panel"><h2>${sel ? esc(sel.area) : 'All contacts'}</h2><div class="sub">${sel ? esc(sel.zone) + ' Pune' : 'Tap a circle to see one locality'}</div>
        ${sel ? `<div class="kpis"><div class="kpi"><b>${fmt(sel.contacts)}</b><span>Contacts</span></div><div class="kpi"><b>${fmt(sel.mobile)}</b><span>With mobile</span></div><div class="kpi"><b>${fmt(sel.uncalled)}</b><span>Uncalled</span></div><div class="kpi"><b>${fmt(sel.visited)}</b><span>Visited</span></div><div class="kpi"><b>${fmt(sel.converted)}</b><span>Converted</span></div></div>
          <button class="btn light sm" style="margin-top:12px" data-act="clearsel">Show all</button>`
        : `<div class="kpis"><div class="kpi"><b>${fmt(t.contacts)}</b><span>Contacts</span></div><div class="kpi"><b>${fmt(t.mobile)}</b><span>With mobile</span></div><div class="kpi"><b>${fmt(t.placed)}</b><span>On the map</span></div><div class="kpi"><b>${fmt(t.exact)}</b><span>Exact location</span></div><div class="kpi"><b>${fmt(t.visited)}</b><span>Visited</span></div><div class="kpi"><b>${fmt(t.dnc)}</b><span>Do not contact</span></div></div>`}
      </section>
      <section class="panel"><h2>Funnel</h2><div class="sub">Best stage reached, all contacts</div>
        <div class="funnel">${STAGES.map((s, i) => `<div><span>${s}</span><i style="width:${Math.max(1, 100 * t.byStage[i] / stMax)}%"></i><b>${fmt(t.byStage[i])}</b></div>`).join('')}</div></section>
      <section class="panel"><h2>Not on the map</h2><div class="sub">Other cities, or no locality in the address</div>
        <div class="scroll"><table>${m.other.slice(0, 8).map((o) => `<tr><td>${esc(o.name)}</td><td class="r">${fmt(o.n)}</td></tr>`).join('') || '<tr><td class="muted">Everything is placed.</td></tr>'}</table></div></section>
    </div></div>`;
}

// ---------- Source Lab ----------
const EXTRA = [
  { id: 'databar', name: 'Databar', key: 'DATABAR_API_KEY', note: 'Paid enrichment for corporates and decision makers. Check the key here; enrichment runs come once a Databar enrichment is chosen.', check: true },
  { id: 'apollo', name: 'Apollo', note: 'Not connected. 5 mobile credits a month free.', off: true },
  { id: 'easyleadz', name: 'EasyLeadz', note: 'Not connected. About ₹17–22 per mobile.', off: true },
];
function connCard(s, lab) {
  const keySet = s.key ? lab.keys[s.key] : null, used = lab.usage[s.id] || 0;
  const status = s.off ? ['Not connected', ''] : s.id === 'osm' ? ['Often blocked', 'warn'] : !s.key ? ['Connected', 'ok'] : keySet ? ['Connected ' + keySet, 'ok'] : ['Add key', 'warn'];
  return `<div class="conn"><div class="conn-top"><b>${esc(s.name)}</b><span class="pillx ${status[1]}">${esc(status[0])}</span></div>
    <small>${esc(s.note || '')}</small>
    ${s.free ? `<div class="use" title="Free allowance used this month"><i style="width:${Math.min(100, 100 * used / s.free)}%"></i></div><small>${fmt(used)} of ${fmt(s.free)} free ${esc(s.unit || 'units')} used this month</small>` : ''}
    ${lab.actors?.[s.id] ? actorBox(s.id, lab.actors[s.id]) : ''}
    ${s.check ? `<div class="keyrow"><button class="btn light sm" data-act="dbcheck" ${keySet ? '' : 'disabled'}>Check key</button><small>${esc(S.dbcheck || '')}</small></div>` : ''}
    ${s.key && lab.actors?.[s.id] ? '<small>Uses the Apify key above.</small>' : ''}
    ${s.key && !lab.actors?.[s.id] ? `<form class="keyrow" data-key="${esc(s.key)}"><input type="password" autocomplete="off" placeholder="${keySet ? 'Replace key' : 'Paste key'}" aria-label="${esc(s.name)} key"><button class="btn dark sm">Save</button></form>` : ''}</div>`;
}
function actorBox(id, a) {
  return `<details class="actor"><summary>Apify actor: <b>${esc(a.actor)}</b>${a.custom ? ' <span class="pillx">Custom</span>' : ''}</summary>
    <form data-actor="${esc(id)}"><label class="field"><span>Actor (owner/name)</span><div class="input"><input name="actor" value="${esc(a.actor)}" autocomplete="off"></div></label>
    <label class="field"><span>Input JSON. {q} {city} {citylc} {area} {n} are filled in per run.</span><textarea class="bulk" name="input" spellcheck="false">${esc(JSON.stringify(a.input, null, 1))}</textarea></label>
    <div class="keyrow"><button class="btn dark sm">Save actor</button>${a.custom ? `<button class="btn light sm" type="button" data-actorreset="${esc(id)}">Back to default</button>` : ''}</div></form></details>`;
}
function viewEnrich() {
  const e = S.enrich, areas = (S.areas || []).map((a) => a.area);
  if (!e) return '<section class="panel"><h2>Enrich</h2><div class="sk" style="height:120px"></div></section>';
  return `<section class="panel"><div class="phead"><div><h2>Enrich</h2><div class="sub">Fill in mobiles for clinics already in the database. Reading websites is free; finding a website uses one SerpAPI search per clinic. New numbers are saved unverified, with where they came from. Do-not-contact clinics are skipped.</div></div>
      <label class="pick"><span>Locality</span><select data-enarea><option value="">All of Pune</option>${areas.map((a) => `<option ${S.enArea === a ? 'selected' : ''}>${esc(a)}</option>`).join('')}</select></label></div>
    <div class="kpis"><div class="kpi"><b>${fmt(e.clinics)}</b><span>Physio clinics</span></div><div class="kpi"><b>${fmt(e.noMobile)}</b><span>No mobile yet</span></div>
      <div class="kpi"><b>${fmt(e.website)}</b><span>Have a website to read</span></div><div class="kpi"><b>${fmt(e.findsite)}</b><span>No website on file</span></div><div class="kpi"><b>${fmt(e.enriched)}</b><span>Websites read so far</span></div></div>
    <div class="keyrow" style="margin-top:16px;flex-wrap:wrap">
      <button class="btn dark sm" data-act="enweb" ${S.busy || !e.website ? 'disabled' : ''}>Read clinic websites</button>
      <button class="btn light sm" data-act="enfind" ${S.busy || !e.findsite || !S.lab?.keys?.SERPAPI_KEY ? 'disabled' : ''}>Find websites with SerpAPI</button>
      ${S.busy === 'enrich' ? '<button class="btn light sm" data-act="enstop">Stop</button>' : ''}
      ${S.lab?.keys?.SERPAPI_KEY ? '' : '<small class="muted">Add a SerpAPI key below to find websites.</small>'}</div>
    ${S.enLog ? `<div class="log">${esc(S.enLog)}</div>` : ''}</section>`;
}
function viewAuto(p) {
  const a = S.auto && S.auto.goal === S.goalText ? S.auto : null;
  return `<div class="auto"><form class="goal" id="autoform"><label class="pick"><span>Spend up to (₹)</span><input name="cap" type="number" min="0" max="50000" step="50" value="${esc(S.capInr ?? 0)}" class="capin"></label>
      <button class="btn light sm" ${S.busy ? 'disabled' : ''}>Plan auto-scout</button></form>
    ${a ? `<div class="scroll" style="margin-top:12px"><table class="plain"><tr><th>Locality</th><th>Source</th><th class="r">Places</th><th class="r">Cost</th></tr>
      ${a.steps.map((x) => `<tr><td>${esc(x.area)}</td><td>${esc(x.name)}</td><td class="r">~60</td><td class="r">${x.inr ? '₹' + fmt(x.inr) : 'Free'}</td></tr>`).join('') || '<tr><td colspan="4" class="muted">Nothing can run within this budget.</td></tr>'}</table></div>
      ${a.skipped.length ? `<div class="note-line">${a.skipped.length} localit${a.skipped.length > 1 ? 'ies' : 'y'} left out: ${esc(a.skipped.map((x) => x.area + (x.why === 'over_cap' ? ` (₹${fmt(x.inr)}, over budget)` : ' (no source with a key)')).join(', '))}</div>` : ''}
      ${a.steps.length ? `<label class="bp-tog" style="margin-top:12px"><input type="checkbox" id="autoenrich" ${S.autoEnrich !== false ? 'checked' : ''}> Then read clinic websites in these localities (free)</label>
        <button class="btn ${a.inr ? 'primary' : 'dark'}" style="margin-top:12px" data-act="autorun" ${S.busy ? 'disabled' : ''}>${a.inr ? (S.autoConfirm ? `Confirm: spend up to ₹${fmt(a.inr)}` : `Run ${a.steps.length} steps, up to ₹${fmt(a.inr)}`) : `Run ${a.steps.length} free step${a.steps.length > 1 ? 's' : ''}`}</button>
        <p class="sub" style="margin-top:8px">Stops early once ${fmt(p.gap)} new contacts are found.</p>` : ''}` : ''}</div>`;
}
function viewLab() {
  const lab = S.lab; if (!lab) return '<div class="sk" style="height:420px"></div>';
  const p = S.plan, zones = {};
  (S.areas || []).forEach((a) => (zones[a.zone] = zones[a.zone] || []).push(a));
  return `
  <section class="panel"><h2>Goal</h2><div class="sub">Say what you want. The plan shows what the database already has and which localities to scout.</div>
    <form class="goal" id="goal"><input id="goaltext" value="${esc(S.goalText || 'Onboard 100 physio clinics in Pune West this week')}" aria-label="Goal"><button class="btn primary">Plan</button></form>
    ${p ? `<div class="kpis" style="margin-top:14px"><div class="kpi"><b>${fmt(p.need)}</b><span>Contacts needed</span></div><div class="kpi"><b>${fmt(p.have)}</b><span>Already have</span></div><div class="kpi"><b>${fmt(p.gap)}</b><span>Still to find</span></div><div class="kpi"><b>${p.pick.length}</b><span>Localities to scout</span></div><div class="kpi"><b>${p.usdIfPaid ? '$' + p.usdIfPaid : '₹0'}</b><span>Cost if past free</span></div></div>
      <p class="sub" style="margin:10px 0 0">${esc(p.quoteNote)}. Based on ${Math.round(p.rate * 100)}% of contacts ending up onboarded.</p>
      ${p.warn ? `<div class="note-line">${esc(p.warn)}</div>` : ''}
      ${p.pick.length && p.gap ? viewAuto(p) : ''}
      ${S.log ? `<div class="log">${esc(S.log)}</div>` : ''}` : ''}
  </section>
  ${viewEnrich()}
  <section class="panel"><h2>Connections</h2><div class="sub">Where leads come from. Keys are stored on the server; only the last 4 characters are ever shown.</div>
    <div class="conns">${[...lab.sources, ...EXTRA].map((s) => connCard(s, lab)).join('')}</div></section>
  <section class="panel"><h2>Area coverage</h2><div class="sub">Green was scouted in the last 30 days and is skipped by the plan. Yellow is in the current plan.</div>
    ${Object.entries(zones).map(([z, as]) => `<div class="zone"><b>${esc(z)}</b><div class="areas">${as.map((a) => `<div class="area ${a.recent ? 'recent' : ''} ${p?.pick.includes(a.area) ? 'pick' : ''}"><b>${esc(a.area)}</b><small>${fmt(a.contacts)} contacts, ${fmt(a.uncalledMobiles)} uncalled</small><small>${a.lastScouted ? 'Scouted ' + a.ageDays + ' d ago' : 'Never scouted'}</small></div>`).join('')}</div></div>`).join('') || '<div class="sk" style="height:160px"></div>'}
  </section>
  <section class="panel"><h2>Runs</h2><div class="sub">Every pull, newest first</div><div class="scroll"><table>
    <tr><th>When</th><th>Source</th><th>Where</th><th class="r">Found</th><th class="r">Mobiles</th><th class="r">New</th><th class="r">Cost</th><th>Result</th></tr>
    ${(S.runs || []).slice(0, 25).map((r) => `<tr><td>${esc(String(r.at || '').slice(0, 16).replace('T', ' '))}</td><td>${esc(r.name || r.source)}</td><td>${esc([r.area, r.city].filter(Boolean).join(', '))}</td><td class="r">${r.ok ? fmt(r.found) : ''}</td><td class="r">${r.ok ? fmt(r.mobile) : ''}</td><td class="r">${r.ok ? fmt(r.new) : ''}</td><td class="r">${r.ok ? '₹' + fmt(r.inr) : ''}</td><td>${r.ok ? '<span class="pillx ok">Done</span>' : `<span class="pillx bad" title="${esc(r.error)}">Failed</span>`}</td></tr>`).join('') || '<tr><td colspan="8" class="muted">No runs yet.</td></tr>'}
  </table></div></section>`;
}
async function autoPlan(cap) {
  S.capInr = cap; S.busy = true; render();
  try { S.auto = { ...(await api('/lab/autoscout', { goal: S.goalText, capInr: cap })), goal: S.goalText }; S.plan = S.auto.plan; S.autoConfirm = false; }
  catch (e) { fail(e); }
  S.busy = false; render();
}
async function autoRun() {
  const a = S.auto, p = S.plan; if (!a || S.busy) return;
  if (a.inr && !S.autoConfirm) { S.autoConfirm = true; render(); return; }
  S.autoEnrich = !!$('#autoenrich')?.checked;
  S.busy = 'auto'; S.log = ''; render();
  let found = 0; const done = [];
  for (const x of a.steps) {
    if (found >= p.gap) { S.log += `Goal reached: ${fmt(found)} new contacts. Remaining localities skipped.\n`; break; }
    S.log += `${x.area} via ${x.name}: running…`; render();
    try { const r = (await api('/lab/run', { seg: p.seg, city: p.city, n: 60, source: x.source, area: x.area })).results[0];
      S.log = S.log.replace('running…', r.ok ? `${r.found} found, ${r.new} new, ${r.mobile} with mobile${r.inr ? `, ₹${r.inr}` : ''}\n` : `failed (${r.error})\n`);
      if (r.ok) { found += r.new; done.push(x.area); } }
    catch { S.log = S.log.replace('running…', 'failed\n'); }
    render();
  }
  if (S.autoEnrich && p.seg === 'clinic') for (const area of done) {
    S.log += `${area} websites: reading…`; render();
    try { const r = await api('/lab/enrich', { kind: 'website', area, limit: 25 }); S.log = S.log.replace('reading…', `${r.checked} read, ${r.gotMobile} gained a mobile\n`); }
    catch { S.log = S.log.replace('reading…', 'failed\n'); }
    render();
  }
  S.busy = false; S.auto = null; S.autoConfirm = false; S.map = null; await loadLab(); toast(`Auto-scout finished: ${fmt(found)} new contacts`);
}
async function enrichRun(kind) {
  if (S.busy) return;
  S.busy = 'enrich'; S.enStop = false; S.enLog = ''; render();
  const area = S.enArea || '', max = kind === 'website' ? 10 : 5;
  let tot = { checked: 0, a: 0, b: 0 };
  for (let i = 0; i < max && !S.enStop; i++) {
    let r; try { r = await api('/lab/enrich', { kind, area, limit: kind === 'website' ? 20 : 10 }); }
    catch (e) { S.enLog += (e.message === 'key_missing' ? 'Add the SerpAPI key first.' : 'A batch failed. Try again.') + '\n'; break; }
    if (!r.checked) break;
    tot.checked += r.checked; tot.a += kind === 'website' ? r.gotMobile : r.sites; tot.b += kind === 'website' ? r.gotEmail : r.searches;
    S.enLog = kind === 'website' ? `${fmt(tot.checked)} websites read: ${fmt(tot.a)} gained a mobile, ${fmt(tot.b)} an email.` : `${fmt(tot.checked)} clinics searched (${fmt(tot.b)} SerpAPI searches): ${fmt(tot.a)} websites found. Read them next.`;
    render();
  }
  if (!tot.checked) S.enLog = 'Nothing left to do here.';
  S.busy = false; S.enrich = null; await loadLab();
}

// ---------- Team ----------
function viewTeam() {
  const o = S.over, reps = S.reps; if (!reps) return '<div class="sk" style="height:420px"></div>';
  const zones = reps.zones.pune;
  return `
  <section class="panel"><h2>This week</h2><div class="sub">${o ? 'Week from ' + esc(o.week) : ''}</div><div class="scroll"><table>
    <tr><th>Rep</th><th class="r">Today</th><th class="r">Week</th><th class="r">Onboarded</th><th class="r">Interested</th><th class="r">Off-site</th><th>Last check-in</th></tr>
    ${(o?.leaderboard || []).map((r) => `<tr><td><b>${esc(r.name || r.phone)}</b></td><td class="r">${r.today} / ${r.targets.visitsPerDay}</td><td class="r">${r.week}</td><td class="r">${r.onboardedWeek} / ${r.targets.onboardPerWeek}</td><td class="r">${r.interestedWeek}</td><td class="r">${r.flaggedWeek ? `<span class="pillx warn">${r.flaggedWeek}</span>` : '0'}</td><td>${r.lastAt ? esc(r.lastArea + ', ' + new Date(r.lastAt).toLocaleTimeString('en-IN', { hour: 'numeric', minute: '2-digit' })) : '<span class="muted">None yet</span>'}</td></tr>`).join('') || '<tr><td colspan="7" class="muted">No reps yet.</td></tr>'}
  </table></div></section>
  <section class="panel"><h2>Live check-ins today</h2><div class="sub">Newest first. Off-site means more than 200 m from the clinic, or no GPS.</div><div class="scroll"><table>
    <tr><th>Time</th><th>Rep</th><th>Clinic</th><th>Area</th><th>Outcome</th><th>Location</th></tr>
    ${(o?.live || []).map((v) => `<tr><td>${esc(new Date(v.at).toLocaleTimeString('en-IN', { hour: 'numeric', minute: '2-digit' }))}</td><td>${esc(v.rep)}</td><td>${esc(v.name)}</td><td>${esc(v.area)}</td><td>${esc(v.outcome)}</td><td>${v.flagged ? `<span class="pillx warn">Off-site${v.distanceM != null ? ', ' + fmt(v.distanceM) + ' m' : ''}</span>` : '<span class="pillx ok">At clinic</span>'}</td></tr>`).join('') || '<tr><td colspan="6" class="muted">No check-ins yet today.</td></tr>'}
  </table></div></section>
  <section class="panel"><h2>Reps</h2><div class="sub">Phone numbers show the last 4 digits only.</div><div class="scroll"><table>
    <tr><th>Name</th><th>Phone</th><th>Role</th><th>Area</th><th>Onboarding code</th><th class="r">Visits/day</th><th class="r">Onboard/week</th><th>Status</th></tr>
    ${reps.reps.map((r) => `<tr><td><b>${esc(r.name)}</b></td><td>${esc(r.phone)}</td><td>${esc(r.role)}</td><td>${esc([...r.localities, ...r.zones.map((z) => z + ' zone')].join(', ') || 'Not set')}</td><td>${r.code ? esc(r.code) : '<span class="pillx warn">Not set</span>'}</td><td class="r">${r.targets.visitsPerDay || 15}</td><td class="r">${r.targets.onboardPerWeek ?? 5}</td><td>${r.active ? '<span class="pillx ok">Active</span>' : '<span class="pillx">Off</span>'}</td></tr>`).join('')}
  </table></div></section>
  <div class="grid2 even">
    <section class="panel"><h2>Add or update a rep</h2><div class="sub">Use the same mobile number to update someone.</div>
      <form id="repform"><div class="formgrid">
        <label class="field"><span>Mobile Number</span><div class="input pre"><em>+91</em><input name="phone" inputmode="numeric" maxlength="10" required></div></label>
        <label class="field"><span>Name</span><div class="input"><input name="name" maxlength="60"></div></label>
        <label class="field"><span>Onboarding code</span><div class="input"><input name="code" maxlength="32"></div></label>
        <label class="field"><span>Visits per day</span><div class="input"><input name="vpd" type="number" min="1" max="40" value="15"></div></label>
        <label class="field"><span>Onboarded per week</span><div class="input"><input name="opw" type="number" min="0" max="100" value="5"></div></label>
        <label class="field"><span>Role</span><div class="input"><select name="role" style="flex:1;border:0;background:none;min-height:54px;padding:0 12px;font:inherit"><option value="rep">Rep</option><option value="admin">Admin</option></select></div></label>
      </div>
      ${Object.entries(zones).map(([z, as]) => `<div class="zone"><b>${esc(z)}</b><div class="checks">${as.map((a) => `<label><input type="checkbox" name="loc" value="${esc(a)}">${esc(a)}</label>`).join('')}</div></div>`).join('')}
      <button class="btn dark" style="margin-top:16px">Save rep</button></form></section>
    <section class="panel"><h2>Load onboarding codes</h2><div class="sub">Paste the codes from the Frido Care backend, one rep per line: mobile number, then code.</div>
      <form id="codes"><textarea class="bulk" name="rows" placeholder="9876543210, FC-ASHA01&#10;9876500000, FC-RAVI02"></textarea><button class="btn dark" style="margin-top:12px">Load codes</button></form>
      <div class="log" id="codelog"></div></section>
  </div>
  <section class="panel"><div class="phead"><div><h2>Import from FieldAssist</h2><div class="sub">Upload the Users export (Master Management → User → Download). Active field users are added as reps, switched off until you give them localities and turn them on. People already here keep their role, status, name and code. Numbers stay on the server; you see the last 4 digits.</div></div></div>
    <form id="faimport"><input type="file" name="file" accept=".csv,text/csv" required> <button class="btn dark">Preview</button></form>
    <div id="fapreview">${faPreview()}</div></section>`;
}
function faPreview() {
  const p = S.fa; if (!p) return '';
  const sk = p.skipped, skip = [[sk.inactive, 'inactive'], [sk.notField, 'not field'], [sk.badPhone, 'no valid mobile'], [sk.duplicate, 'repeated']].filter(([n]) => n).map(([n, l]) => `${n} ${l}`).join(', ');
  return `<div class="kpis" style="margin-top:16px"><div class="kpi"><b>${fmt(p.found)}</b><span>Active field users</span></div><div class="kpi"><b>${fmt(p.add)}</b><span>New reps (switched off)</span></div><div class="kpi"><b>${fmt(p.update)}</b><span>Already here, details refreshed</span></div></div>
    ${skip ? `<p class="sub" style="margin-top:10px">Left out: ${esc(skip)}.</p>` : ''}
    <div class="scroll" style="margin-top:12px"><table><tr><th>Region</th><th class="r">Reps</th></tr>${p.byRegion.map((r) => `<tr><td>${esc(r.region)}</td><td class="r">${r.n}</td></tr>`).join('')}</table></div>
    ${p.applied ? '<p style="margin-top:12px"><span class="pillx ok">Imported</span> Give each rep localities above, then turn them on.</p>' : `<button class="btn dark" style="margin-top:16px" data-act="faapply">Import ${fmt(p.add)} new, refresh ${fmt(p.update)}</button>`}`;
}

// ---------- Weekly beat calendar (Team tab) ----------
const WD = { mon: 'Mon', tue: 'Tue', wed: 'Wed', thu: 'Thu', fri: 'Fri', sat: 'Sat', sun: 'Sun' };
function viewCalendar() {
  const reps = (S.reps?.reps || []).filter((r) => String(r.role).toLowerCase() !== 'admin' && r.active);
  if (!reps.length) return '';
  const r = reps.find((x) => x.id === S.calRep) || reps[0]; S.calRep = r.id;
  if (!S.cal || S.cal.id !== r.id) S.cal = { id: r.id, days: Object.fromEntries(Object.keys(WD).map((d) => [d, new Set(r.calendar?.[d] || [])])) };
  const zones = S.reps.zones.pune, own = r.localities.length ? r.localities : r.zones.flatMap((z) => zones[z] || []);
  const opts = own.length ? own : Object.values(zones).flat();
  const empty = Object.values(S.cal.days).every((x) => !x.size);
  return `<section class="panel"><div class="phead"><div><h2>Weekly beat calendar</h2><div class="sub">Which localities each rep covers on each weekday, up to 4 a day. Auto-plan and the rep's Start my day use it. Once a rep has any day set, an empty day is a day off. With nothing set, auto-plan uses all their localities.</div></div>
    <label class="pick"><span>Rep</span><select data-calrep>${reps.map((x) => `<option value="${esc(x.id)}" ${x.id === r.id ? 'selected' : ''}>${esc(x.name || x.phone)}</option>`).join('')}</select></label></div>
    ${own.length ? '' : '<div class="note-line">This rep has no localities yet, so every locality is shown. Set their localities below to keep this list short.</div>'}
    <div class="cal">${Object.entries(WD).map(([d, l]) => `<div class="cal-day"><b>${l}</b><div>${opts.map((a) => `<button class="chipx" data-calday="${d}" data-calarea="${esc(a)}" aria-pressed="${S.cal.days[d].has(a)}">${esc(a)}</button>`).join('')}</div>${S.cal.days[d].size ? '' : `<small class="muted">${empty ? 'All localities' : 'Day off'}</small>`}</div>`).join('')}</div>
    <div style="display:flex;gap:8px;margin-top:14px"><button class="btn dark sm" data-act="calsave">Save calendar</button><button class="btn light sm" data-act="calclear">Clear</button></div></section>`;
}
async function saveCalendar() {
  const cal = Object.fromEntries(Object.entries(S.cal.days).map(([d, set]) => [d, [...set]]));
  try { await api('/admin/reps', { id: S.cal.id, calendar: cal }); toast('Calendar saved'); S.bp && (S.bp.board = null); S.cal = null; await loadTeam(); render(); }
  catch (e) { fail(e); }
}

// ---------- Invites: the link funnel ----------
function bar(v, max) { return `<div class="prog"><i style="width:${max ? Math.round(100 * v / max) : 0}%"></i></div>`; }
function viewInvites() {
  const f = S.fun, inv = S.inv;
  const head = '';
  if (!f) return head + '<div class="sk" style="height:520px"></div>';
  const t = f.totals, steps = [['Sent', t.sent], ['Opened anything', t.opened], ['Opened the brochure', t.brochure], ['Tapped a store link', t.store], ...(f.installsLoaded ? [['Installed', t.installs], ['Signed up', t.signups]] : [])];
  const dmax = Math.max(1, ...f.byDay.map((d) => d.sent));
  return `${head}
  <div class="kpis wide">
    <div class="kpi"><b>${fmt(t.sent)}</b><span>Invites sent</span></div>
    <div class="kpi"><b>${t.openRate}%</b><span>Opened</span></div>
    <div class="kpi"><b>${fmt(t.brochure)}</b><span>Brochure opened</span></div>
    <div class="kpi"><b>${t.storeRate}%</b><span>Tapped a store link</span></div>
    <div class="kpi"><b>${t.medianHoursToOpen == null ? '–' : t.medianHoursToOpen + ' h'}</b><span>Time to first open</span></div>
    <div class="kpi"><b>${f.installsLoaded ? fmt(t.installs) : '–'}</b><span>Installs</span></div>
  </div>
  <div class="grid2 even">
    <section class="panel"><h2>Funnel</h2><div class="sub">${esc(f.from)} to ${esc(f.to)}. Each invite counts once per step, however many times it was tapped.</div>
      <div class="funnel wide">${steps.map(([l, v]) => `<div><span>${l}</span><i style="width:${Math.max(1, 100 * v / Math.max(1, t.sent))}%"></i><b>${fmt(v)}</b></div>`).join('')}</div>
      ${f.installsLoaded ? '' : '<p class="sub" style="margin-top:10px">Installs and sign-ups come from the Frido Care backend. Paste them below to complete the funnel.</p>'}</section>
    <section class="panel"><h2>By day</h2><div class="sub">Invites sent, and how many were opened</div><div class="scroll"><table>
      <tr><th>Day</th><th style="width:30%"></th><th class="r">Sent</th><th class="r">Opened</th><th class="r">Brochure</th><th class="r">Store</th></tr>
      ${[...f.byDay].reverse().map((d) => `<tr><td class="nowrap">${esc(new Date(d.day + 'T06:00:00Z').toLocaleDateString('en-IN', { weekday: 'short', day: 'numeric', month: 'short' }).replace(',', ''))}</td><td style="min-width:90px">${bar(d.sent, dmax)}</td><td class="r">${d.sent}</td><td class="r">${d.opened}</td><td class="r">${d.brochure}</td><td class="r">${d.store}</td></tr>`).join('') || '<tr><td colspan="6" class="muted">No invites in this period.</td></tr>'}
    </table></div></section>
  </div>
  <section class="panel"><h2>By rep</h2><div class="sub">From a visit means the rep sent it right after checking in at that clinic.</div><div class="scroll"><table>
    <tr><th>Rep</th><th class="r">Sent</th><th class="r">From a visit</th><th class="r">Opened</th><th class="r">Brochure</th><th class="r">Store tapped</th><th class="r">Installs</th><th class="r">Sign-ups</th><th class="r">Time to open</th></tr>
    ${f.byRep.map((r) => `<tr><td><b>${esc(r.name || 'Rep')}</b></td><td class="r">${r.sent}</td><td class="r">${r.fromVisit}</td><td class="r">${r.opened} <span class="muted">(${r.openRate}%)</span></td><td class="r">${r.brochure}</td><td class="r">${r.store} <span class="muted">(${r.storeRate}%)</span></td><td class="r">${f.installsLoaded ? r.installs : '–'}</td><td class="r">${f.installsLoaded ? r.signups : '–'}</td><td class="r">${r.medianHoursToOpen == null ? '–' : r.medianHoursToOpen + ' h'}</td></tr>`).join('') || '<tr><td colspan="9" class="muted">No invites in this period.</td></tr>'}
  </table></div></section>
  <section class="panel"><h2>Latest invites</h2><div class="sub">${inv ? `${inv.summary.sent} sent in all, ${inv.summary.anyOpen} opened something` : ''}</div><div class="scroll"><table>
    <tr><th>When</th><th>Rep</th><th>Sent to</th><th>Type</th><th class="r">Play Store</th><th class="r">App Store</th><th class="r">Brochure</th></tr>
    ${(inv?.invites || []).slice(0, 40).map((i) => `<tr><td>${esc(new Date(i.at).toLocaleString('en-IN', { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' }))}</td><td>${esc(i.rep)}</td><td>${esc(i.name || 'No name')}</td><td>${i.audience === 'clinic' ? 'Clinic' : 'Physio'}</td><td class="r">${i.clicks.play}</td><td class="r">${i.clicks.ios}</td><td class="r">${i.clicks.brochure}</td></tr>`).join('') || '<tr><td colspan="7" class="muted">No invites sent yet.</td></tr>'}
  </table></div></section>
  <section class="panel"><h2>Load installs and sign-ups</h2><div class="sub">From the Frido Care backend, one line per onboarding code and day: code, date (YYYY-MM-DD), installs, sign-ups. Loading the same code and day again replaces it.</div>
    <form id="installs"><textarea class="bulk" name="rows" placeholder="FC-ASHA01, 2026-12-12, 4, 2&#10;FC-RAVI02, 2026-12-12, 1, 1"></textarea><button class="btn dark" style="margin-top:12px">Load</button></form>
    <div class="log" id="instlog"></div></section>`;
}
async function loadInvites() {
  const r = funRange();
  try { [S.fun, S.inv] = await Promise.all([api(`/admin/funnel?from=${r.from}&to=${r.to}`), api('/admin/invites')]); } catch (e) { fail(e); }
  if (S.tab === 'invites') render();
}

// ---------- Live: who has the app open, location on or off ----------
// Heartbeats come from the rep app (open, back on screen, every 5 minutes, location change). They never carry a
// position, only whether the phone shares location with the app.
const STATUS = { online: 'Online', idle: 'Idle', offline: 'Offline' };
const PLATFORM = { android: 'Android', iphone: 'iPhone', desktop: 'Computer', other: 'Other' };
const hm = (iso) => (iso ? new Date(iso).toLocaleTimeString('en-IN', { hour: 'numeric', minute: '2-digit' }) : '–');
function ago(iso) {
  if (!iso) return 'Not today';
  const m = Math.round((Date.now() - Date.parse(iso)) / 60000);
  return m < 1 ? 'Just now' : m < 60 ? `${m} min ago` : `${hm(iso)}`;
}
function locCell(r) {
  if (!r.loc) return '<span class="muted">–</span>';
  const t = { on: ['ok', 'On'], off: ['bad', 'Off'], ask: ['', 'Not shared yet'], unknown: ['', 'Unknown'] }[r.loc] || ['', r.loc];
  return `<span class="pillx ${t[0]}">${t[1]}</span>${r.locSince ? ` <span class="muted">since ${hm(r.locSince)}</span>` : ''}${r.offCount > 1 ? ` <span class="muted">· off ${r.offCount}×</span>` : ''}`;
}
const FSTAT = { moving: ['ok', 'In the field'], gap: ['warn', 'Long gap'], done: ['ok', 'Plan done'], not_started: ['', 'Not started'] };
const OUT_L = { met: 'Met', interested: 'Interested', onboarded: 'Onboarded', revisit: 'Revisit', not_met: 'Not met' };
const REP_COL = ['#307FE2', '#159616', '#B39200', '#1D4D8A', '#9C27B0', '#E8590C', '#636363', '#0F9D9A'];
const dur = (m) => (m == null ? '–' : m < 60 ? `${m} min` : `${Math.floor(m / 60)} h ${String(m % 60).padStart(2, '0')} min`);
function sinceCell(r) {
  if (r.sinceMin == null) return '<span class="muted">–</span>';
  const warn = r.fieldStatus === 'gap';
  return `<b class="${warn ? 'amber' : ''}">${dur(r.sinceMin)}</b>${r.sinceFrom === 'visit' ? '' : '<br><span class="muted small">since the day started, no visit yet</span>'}`;
}
function liveCard(r, i) {
  const open = S.liveOpen === r.phone, pct = r.planned ? Math.round(100 * r.covered / r.planned) : 0, st = FSTAT[r.fieldStatus] || ['', r.fieldStatus];
  return `<article class="lc ${r.fieldStatus}">
    <header class="lc-top"><span class="lc-sw" style="background:${REP_COL[i % REP_COL.length]}"></span><div class="lc-name"><b>${esc(r.name || 'Rep')}</b><span class="muted small">${esc(r.phone)} · <span class="dot ${r.status}"></span>App ${STATUS[r.status].toLowerCase()}${r.loc ? ` · location ${r.loc === 'on' ? 'on' : r.loc === 'off' ? 'off' : 'not shared'}` : ''}</span></div>
      <span class="pillx ${st[0]}">${st[1]}</span></header>
    <div class="lc-prog"><div class="prog"><i style="width:${Math.min(100, pct)}%"></i>${r.planned ? `<i class="sk2" style="width:${Math.round(100 * r.skipped / r.planned)}%"></i>` : ''}</div>
      <span><b>${r.covered}</b>${r.planned ? ` of ${r.planned} sites` : ` site${r.covered === 1 ? '' : 's'}`}${r.skipped ? ` · ${r.skipped} skipped` : ''} · target ${r.target}</span></div>
    <dl class="lc-grid">
      <div><dt>Since last visit</dt><dd>${sinceCell(r)}</dd></div>
      <div><dt>Last visit</dt><dd>${r.lastVisitAt ? `${esc(r.lastClinic || 'Clinic')}<br><span class="muted small">${esc(r.lastArea || '')} · ${hm(r.lastVisitAt)}</span>` : '<span class="muted">None yet</span>'}</dd></div>
      <div><dt>Day</dt><dd>${r.started ? `Started ${hm(r.startedAt)}<br><span class="muted small">${esc(r.areas.join(', ') || '')}</span>` : '<span class="muted">No plan today</span>'}</dd></div>
      <div><dt>Between visits</dt><dd>${r.avgGapMin == null ? '<span class="muted">–</span>' : `${dur(r.avgGapMin)} avg<br><span class="muted small">longest ${dur(r.maxGapMin)}</span>`}</dd></div>
    </dl>
    <footer class="lc-foot"><span class="muted small">${r.onboarded ? `<b class="green">${r.onboarded} onboarded</b> · ` : ''}${r.interested ? `${r.interested} interested · ` : ''}${r.offsite ? `<span class="amber">${r.offsite} off-site</span>` : 'All at the clinic'}</span>
      <span class="lc-acts">${r.covered ? `<button class="link" data-liveopen="${esc(r.phone)}" aria-expanded="${open}">${open ? 'Hide' : 'Timeline'}</button>` : ''}${r.planned ? '' : `<button class="btn light sm" data-liveplan="${esc(r.name)}">Plan today</button>`}</span></footer>
    ${open ? `<ol class="lc-tl">${r.timeline.map((t) => `<li><span class="t">${hm(t.at)}</span><span><b>${esc(t.name || 'Clinic')}</b> <span class="muted small">${esc(t.area)}</span><br><span class="pillx ${t.outcome === 'onboarded' || t.outcome === 'interested' ? 'ok' : ''}">${esc(OUT_L[t.outcome] || t.outcome)}</span>${t.flagged ? ' <span class="pillx warn">Off-site</span>' : ''}${t.gapMin != null ? ` <span class="muted small">${dur(t.gapMin)} after the previous visit</span>` : ''}</span></li>`).join('')}</ol>` : ''}
  </article>`;
}
function viewLive() {
  const L = S.live;
  if (!L) return '<div class="kpis wide">' + '<div class="kpi"><div class="sk" style="height:52px"></div></div>'.repeat(5) + '</div><section class="panel" style="margin-top:16px"><div class="sk" style="height:280px"></div></section>';
  const t = L.totals, rows = L.rows;
  const anyPin = rows.some((r) => r.timeline.some((x) => x.lat != null));
  return `<div class="kpis wide">
    <div class="kpi"><b>${fmt(t.started)}<small> / ${fmt(t.reps)}</small></b><span>Reps out today</span></div>
    <div class="kpi"><b>${fmt(t.visits)}${t.planned ? `<small> / ${fmt(t.planned)}</small>` : ''}</b><span>Sites covered${t.planned ? ' of planned' : ''}</span></div>
    <div class="kpi"><b>${fmt(t.onboarded)}</b><span>Onboarded today</span></div>
    <div class="kpi ${t.gap ? 'warn' : ''}"><b>${fmt(t.gap)}</b><span>No visit in 45+ min</span></div>
    <div class="kpi ${t.offsite ? 'warn' : ''}"><b>${fmt(t.offsite)}</b><span>Off-site check-ins</span></div>
    <div class="kpi"><b>${fmt(t.online)}</b><span>App open now</span></div>
  </div>
  <div class="phead live-head"><div class="sub">Every rep's day from their check-ins: sites covered against the plan, how long since the last visit, and the gaps in between. Refreshes every minute${L.at ? `, last at ${hm(L.at)}` : ''}. Positions come only from check-ins, never live tracking.</div>
    <button class="btn light sm" data-act="livereload">Refresh</button></div>
  <div class="lc-grid-wrap">${rows.map(liveCard).join('') || '<section class="panel"><p class="muted">No one in the field yet. Give a rep localities on the Team page, then plan their day on Beat plans.</p></section>'}</div>
  ${anyPin ? `<section class="panel" style="margin-top:16px"><h2>Today's check-ins</h2><div class="sub">Each rep's visits in order, joined by a line. Off-site check-ins have an amber ring.</div><div id="livemap" class="lmap"></div>
    <div class="legend">${rows.filter((r) => r.timeline.length).map((r) => `<span><i style="background:${REP_COL[rows.indexOf(r) % REP_COL.length]}"></i>${esc(r.name)}</span>`).join('')}</div></section>` : ''}`;
}
// Live hides rep ids, so "Plan today" opens Beat plans for today and picks the rep there by name.
async function planFromLive(name) {
  if (S.bp) { S.bp.day = istToday(); S.bp.board = null; S.bp.rep = ''; }
  go('plans');
  for (let i = 0; i < 40 && !(S.bp?.board?.reps); i++) await new Promise((r) => setTimeout(r, 150));
  const r = (S.bp?.board?.reps || []).find((x) => x.name === name);
  if (r) BP.click({ dataset: { bprep: r.id } }); else toast('Pick the rep on the left.');
}
let liveLayer = null;
async function mountLiveMap() {
  const el = document.getElementById('livemap'), L0 = S.live; if (!el || !L0) return;
  let L; try { L = await leaflet(); } catch { el.innerHTML = '<p class="muted" style="padding:20px">The map could not load. Check your internet.</p>'; return; }
  if (!document.body.contains(el)) return;
  const map = makeMap(L, el, { zoom: 12 });
  if (liveLayer) liveLayer.remove();
  liveLayer = L.layerGroup().addTo(map);
  const pts = [];
  L0.rows.forEach((r, i) => {
    const col = REP_COL[i % REP_COL.length], line = r.timeline.filter((x) => x.lat != null).map((x) => [x.lat, x.lng]);
    if (line.length > 1) L.polyline(line, { color: col, weight: 3, opacity: .75 }).addTo(liveLayer);
    r.timeline.forEach((x, k) => { if (x.lat == null) return; pts.push([x.lat, x.lng]);
      L.circleMarker([x.lat, x.lng], { radius: k === r.timeline.length - 1 ? 9 : 6, color: x.flagged ? '#B39200' : '#fff', weight: x.flagged ? 3 : 2, fillColor: col, fillOpacity: 1 })
        .bindTooltip(`${esc(r.name)} · ${hm(x.at)}<br>${esc(x.name)}${x.flagged ? '<br>Off-site' : ''}`).addTo(liveLayer); });
  });
  if (!el._fitted && pts.length) { map.fitBounds(pts, { padding: [30, 30], maxZoom: 15 }); el._fitted = 1; }
  setTimeout(() => map.invalidateSize(), 0);
}
let liveTimer = null;
async function loadLive() {
  clearInterval(liveTimer);
  liveTimer = setInterval(() => { if (S.tab === 'live' && !document.hidden) loadLive(); else clearInterval(liveTimer); }, 60000);
  try { S.live = await api('/admin/live'); } catch (e) { fail(e); }
  if (S.tab === 'live') render();
}

// ---------- Lead plans: which channel works each lead, and this week's plan per rep ----------
const CH_PILL = { field: 'ok', whatsapp: 'ok', optin: 'warn', hold: '', corporate: '' };
function viewLeads() {
  const p = S.lp;
  if (!p) return '<div class="kpis wide">' + '<div class="kpi"><div class="sk" style="height:52px"></div></div>'.repeat(5) + '</div><section class="panel" style="margin-top:16px"><div class="sk" style="height:320px"></div></section>';
  const ch = Object.fromEntries(p.channels.map((c) => [c.id, c]));
  const t = p.totals;
  return `<div class="kpis wide">
    ${p.channels.map((c) => `<div class="kpi ${c.id === 'optin' && c.leads ? 'warn' : ''}"><b>${fmt(c.leads)}</b><span>${esc(c.label)}</span></div>`).join('')}
  </div>
  <section class="panel" style="margin-top:16px"><div class="phead"><div><h2>This week, per rep</h2><div class="sub">Week from ${esc(p.week)}. Target = visits per day × days in the rep's weekly calendar (6 when none is set), capped by the open clinics in their localities. ${fmt(t.weekTarget)} visits planned across ${fmt(t.reps)} reps.</div></div></div>
    <div class="scroll"><table>
    <tr><th>Rep</th><th class="r">Days</th><th class="r">Per day</th><th class="r">Week target</th><th class="r">Open clinics</th><th class="r">New</th><th class="r">Revisits due</th><th>Where to go first</th><th>To fill the week</th></tr>
    ${p.reps.map((r) => `<tr><td><b>${esc(r.name || 'Rep')}</b> <span class="muted">${esc(r.phone)}</span></td><td class="r">${r.workDays}</td><td class="r">${r.perDay}</td>
      <td class="r"><b>${r.plan}</b>${r.plan < r.target ? ` <span class="muted">of ${r.target}</span>` : ''}</td><td class="r">${fmt(r.open)}</td><td class="r">${fmt(r.fresh)}</td><td class="r">${fmt(r.revisits)}</td>
      <td>${r.areas.slice(0, 4).map((a) => `${esc(a.area)} <span class="muted">${a.open}</span>`).join(', ') || '<span class="muted">No open clinics</span>'}</td>
      <td>${r.short ? `<span class="pillx warn">${r.short} short</span> ${r.add.length ? 'Add ' + r.add.map((a) => `${esc(a.area)} <span class="muted">${a.leads}</span>`).join(', ') : '<span class="muted">Source more clinics</span>'}` : '<span class="pillx ok">Full week</span>'}</td></tr>`).join('') || '<tr><td colspan="9" class="muted">No field reps yet. Add them on the Team page.</td></tr>'}
    </table></div></section>
  <div class="grid2 even">
  <section class="panel"><h2>Who uses which leads</h2><div class="sub">Every open lead goes to one channel. Do-not-contact and converted leads are left out.</div><div class="scroll"><table>
    <tr><th>Channel</th><th>Team</th><th class="r">Leads</th><th>Rule</th></tr>
    <tr><td><span class="pillx ok">${esc(ch.field.label)}</span></td><td>${esc(ch.field.team)}</td><td class="r">${fmt(ch.field.leads)}</td><td>Physio clinics in a locality a rep covers</td></tr>
    <tr><td><span class="pillx ok">${esc(ch.whatsapp.label)}</span></td><td>${esc(ch.whatsapp.team)}</td><td class="r">${fmt(ch.whatsapp.leads)}</td><td>No rep there, and WhatsApp opt-in recorded</td></tr>
    <tr><td><span class="pillx warn">${esc(ch.optin.label)}</span></td><td>${esc(ch.optin.team)}</td><td class="r">${fmt(ch.optin.leads)}</td><td>No rep there, a mobile but no opt-in: call first or ask for opt-in. No blasts.</td></tr>
    <tr><td><span class="pillx">${esc(ch.hold.label)}</span></td><td>${esc(ch.hold.team)}</td><td class="r">${fmt(ch.hold.leads)}</td><td>No rep there and no mobile: enrich in Source Lab</td></tr>
    <tr><td><span class="pillx">${esc(ch.corporate.label)}</span></td><td>${esc(ch.corporate.team)}</td><td class="r">${fmt(ch.corporate.leads)}</td><td>Corporate offices (EWA)</td></tr>
  </table></div></section>
  <section class="panel"><h2>Where no rep works</h2><div class="sub">Localities with leads but no field rep, busiest first. Hire or extend a rep's patch here, or run an opt-in campaign.</div><div class="scroll"><table>
    <tr><th>Locality</th><th>Zone</th><th class="r">Leads</th><th class="r">With mobile</th><th class="r">Opted in</th></tr>
    ${p.remote.slice(0, 15).map((a) => `<tr><td><b>${esc(a.area)}</b></td><td>${esc(a.zone)}</td><td class="r">${fmt(a.leads)}</td><td class="r">${fmt(a.mobile)}</td><td class="r">${fmt(a.optedIn)}</td></tr>`).join('') || '<tr><td colspan="5" class="muted">Every locality with leads has a rep.</td></tr>'}
  </table></div></section>
  </div>
  <section class="panel"><h2>Channel by locality</h2><div class="sub">Pune localities with leads or a rep.${p.outsidePune ? ` ${fmt(p.outsidePune)} leads have no Pune locality and are not shown.` : ''}</div><div class="scroll"><table>
    <tr><th>Locality</th><th>Zone</th><th>Channel</th><th>Reps</th><th class="r">Leads</th><th class="r">With mobile</th><th class="r">Opted in</th></tr>
    ${p.areas.map((a) => `<tr><td><b>${esc(a.area)}</b></td><td>${esc(a.zone)}</td><td>${a.channel === 'field' ? '<span class="pillx ok">Field</span>' : '<span class="pillx">Remote</span>'}</td><td>${esc(a.reps.join(', ')) || '<span class="muted">–</span>'}</td><td class="r">${fmt(a.leads)}</td><td class="r">${fmt(a.mobile)}</td><td class="r">${fmt(a.optedIn)}</td></tr>`).join('')}
  </table></div></section>`;
}
async function loadLeads() { try { S.lp = await api('/admin/leadplan'); } catch (e) { fail(e); } if (S.tab === 'leads') render(); }

// ---------- shell ----------
const PAGES = {
  live: { label: 'Live', icon: 'pulse' }, leads: { label: 'Lead plans', icon: 'target' },
  plans: { label: 'Beat plans', icon: 'route' }, field: { label: 'Field review', icon: 'camera' }, invites: { label: 'Invites', icon: 'send' },
  map: { label: 'Lead map', icon: 'map' }, lab: { label: 'Source Lab', icon: 'flask' }, team: { label: 'Team', icon: 'users' }, calendar: { label: 'Weekly calendar', icon: 'calendar' }, access: { label: 'Access', icon: 'gear' },
};
const NAV = [{ items: ['live', 'plans', 'field', 'invites', 'map'] }, { title: 'Growth', items: ['leads', 'lab'] }, { title: 'Setup', items: ['team', 'calendar', 'access'] }];
const canAccess = () => DEMO || S.me?.stfRole === 'super_admin';
const BP = planner({ S, api: (p, b) => api(p, b), render: () => render(), toast: (m) => toast(m), esc, fmt });
const fieldDay = () => S.fday || istToday();
const funRange = () => ({ from: S.funFrom || addDays(istToday(), -13), to: S.funTo || istToday(), label: S.funLabel ?? (S.funFrom ? '' : 'Last 14 days') });
const reviewCount = () => (S.field && (!S.fday || S.fday === istToday()) ? S.field.visits.filter((v) => v.review).length : null);
function navItem(id) {
  if (id === 'access' && !canAccess()) return '';
  const p = PAGES[id], n = id === 'field' ? reviewCount() : null;
  return `<button class="nv" data-tab="${id}" ${S.tab === id ? 'aria-current="page"' : ''} title="${esc(p.label)}">${icon(p.icon)}<span class="nl">${esc(p.label)}</span>${n ? `<span class="cnt red">${n}</span>` : ''}</button>`;
}
function sidebar() {
  const rc = reviewCount();
  return `<aside class="side" aria-label="Main">
    <div class="side-top"><button class="lock" data-tab="plans" aria-label="Frido Care Field, Beat plans"><img src="/icon.svg" alt=""><img class="wm" src="/brand/frido-white.svg" alt="Frido" onerror="this.remove()"></button>
      <button class="side-col" data-act="navmin" aria-label="${S.navMin ? 'Expand' : 'Collapse'} sidebar">${icon('sidebar')}</button></div>
    <button class="side-search" data-act="cmdk">${icon('search')}<span>Search</span><kbd>⌘K</kbd></button>
    <nav class="side-nav">${NAV.map((g) => g.title
      ? `<div class="nsec ${S.closed[g.title] ? 'shut' : ''}"><button class="nsh" data-navsec="${g.title}" aria-expanded="${!S.closed[g.title]}">${g.title} <span>›</span></button>${S.closed[g.title] ? '' : g.items.map(navItem).join('')}</div>`
      : g.items.map(navItem).join('')).join('')}</nav>
    <div class="side-foot">
      <button class="nv" data-tab="team" title="Settings">${icon('gear')}<span class="nl">Settings</span></button>
      <div class="chip" title="An initiative of STF · FO Frido"><span class="av">FC<i></i></span><span class="ct"><b>Frido Care Field</b><small>${DEMO ? 'Sample data' : 'Live · Pune'}</small></span>
        <button class="bell" data-tab="field" aria-label="Field review${rc ? `, ${rc} to review` : ''}">${icon('bell')}${rc ? '<i></i>' : ''}</button></div>
    </div></aside>`;
}
function stripLeft() {
  const t = `<h1>${esc(PAGES[S.tab].label)}</h1>`;
  if (S.tab === 'field') return t + dateButton({ id: 'fday', mode: 'day', value: { from: fieldDay(), to: fieldDay(), label: fieldDay() === istToday() ? 'Today' : fieldDay() === addDays(istToday(), -1) ? 'Yesterday' : '' }, min: addDays(istToday(), -60), max: istToday(), scope: 'All reps',
    onApply: (v) => { S.fday = v.from; S.frep = ''; S.field = null; render(); loadField(); } });
  if (S.tab === 'invites') return t + dateButton({ id: 'fun', mode: 'range', value: funRange(), min: addDays(istToday(), -89), max: istToday(), scope: 'Invites sent',
    onApply: (v) => { S.funFrom = v.from; S.funTo = v.to; S.funLabel = v.label || ''; S.fun = null; render(); loadInvites(); } });
  return t;
}
function stripMetrics() {
  const lb = S.over?.leaderboard; if (!lb) return '';
  const sum = (k) => lb.reduce((a, r) => a + (r[k] || 0), 0);
  const m = [['Visits today', sum('today')], ['Visits this week', sum('week')], ['Onboarded this week', sum('onboardedWeek')], ['Off-site this week', sum('flaggedWeek')]];
  return m.map(([l, v], i) => `<div class="sm ${i === 3 && v ? 'warn' : ''}"><span>${l}</span><b>${fmt(v)}</b></div>`).join('');
}
function render() {
  const body = { live: viewLive, leads: viewLeads, plans: BP.view, field: viewField, invites: viewInvites, map: viewMap, lab: viewLab, team: viewTeam, calendar: viewCalPage, access: viewAccess }[S.tab]();
  document.title = `${PAGES[S.tab].label} · Frido Care Field`;
  const keep = document.querySelector('.side-nav')?.scrollTop || 0;
  $('#app').innerHTML = `<div class="shell ${S.navMin ? 'min' : ''} ${S.navOpen ? 'open' : ''}">${sidebar()}<div class="side-scrim" data-act="navclose"></div>
    <main class="canvas"><header class="strip">
      <div class="strip-l"><button class="ibtn menu" data-act="navopen" aria-label="Open menu">${icon('menu')}</button>${stripLeft()}</div>
      <div class="strip-m">${stripMetrics()}</div>
      <div class="strip-r">${DEMO ? '<span class="pillx warn">Sample data</span>' : ''}
        <button class="ibtn" data-act="theme" aria-pressed="${theme() === 'dark'}" aria-label="Switch to ${theme() === 'dark' ? 'day' : 'night'} mode">${icon(theme() === 'dark' ? 'sun' : 'moon')}</button>
        ${DEMO ? '' : `<button class="ibtn" data-act="signout" aria-label="Sign out" title="Sign out">${icon('out')}</button>`}</div>
    </header><div class="page page-${S.tab}">${body}</div></main></div>`;
  const nav = document.querySelector('.side-nav'); if (nav) nav.scrollTop = keep;
  if (S.tab === 'field') fillThumbs();
  if (S.tab === 'map') mountLeadMap();
  if (S.tab === 'live') mountLiveMap();
  if (S.tab === 'plans') BP.mount();
  enhanceTables($('#app'), S.tab);
}
// ---------- Access: who can sign in to the admin with their work email (STF OTP login, super admins only) ----------
const ROLE_L = { super_admin: 'Super admin', admin: 'Admin', member: 'Member' };
function viewAccess() {
  if (!canAccess()) return '<section class="panel"><h2>Access</h2><p class="sub">Only super admins who signed in with their work email can manage access.</p></section>';
  const a = S.acc; if (!a) return '<div class="sk" style="height:420px"></div>';
  const when = (t) => t ? new Date(t).toLocaleString('en-IN', { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' }) : '–';
  const users = Object.entries(a.users || {}).filter(([, u]) => !u.removed).map(([email, u]) => ({ email, ...u }));
  return `<section class="panel"><h2>Pending requests</h2><div class="sub">People with a @myfrido.com email who asked to sign in. Super admins also get each request by email, with Approve and Reject buttons.</div><div class="scroll"><table>
    <tr><th>Email</th><th>Name</th><th>Asked</th><th></th></tr>
    ${(a.pending || []).map((p) => `<tr><td><b>${esc(p.email)}</b></td><td>${esc(p.name || '–')}</td><td>${esc(when(p.at))}</td><td class="r nowrap"><button class="btn dark sm" data-accd="approve" data-acce="${esc(p.email)}">Approve</button> <button class="btn light sm" data-accd="reject" data-acce="${esc(p.email)}">Reject</button></td></tr>`).join('') || '<tr><td colspan="4" class="muted">No pending requests.</td></tr>'}
  </table></div></section>
  <div class="grid2">
    <section class="panel"><h2>On the list</h2><div class="sub">Anyone here can sign in to this admin with their work email. Super admins also manage this list. Removing someone ends their session at once.</div><div class="scroll"><table>
      <tr><th>Email</th><th>Role</th><th>Last sign-in</th><th></th></tr>
      ${users.map((u) => `<tr><td><b>${esc(u.email)}</b>${u.name ? `<br><span class="muted small">${esc(u.name)}</span>` : ''}</td>
        <td><select class="acc-role" data-accrole="${esc(u.email)}" aria-label="Role for ${esc(u.email)}">${Object.entries(ROLE_L).map(([k, l]) => `<option value="${k}" ${u.role === k ? 'selected' : ''}>${l}</option>`).join('')}</select></td>
        <td>${esc(when(u.lastLogin))}</td><td class="r">${u.email === S.me?.email ? '<span class="muted small">You</span>' : `<button class="btn light sm" data-accrm="${esc(u.email)}">${S.accRm === u.email ? 'Confirm remove' : 'Remove'}</button>`}</td></tr>`).join('')}
    </table></div></section>
    <section class="panel"><h2>Add someone</h2><div class="sub">They can sign in straight away with a code sent to their work email.</div>
      <form id="accadd"><label class="field"><span>Work email</span><div class="input"><input name="email" type="email" placeholder="name@myfrido.com" required></div></label>
        <label class="field"><span>Role</span><div class="input"><select name="role"><option value="admin">Admin</option><option value="super_admin">Super admin</option><option value="member">Member</option></select></div></label>
        <button class="btn dark" style="margin-top:16px">Add</button></form></section>
  </div>
  <section class="panel"><h2>Recent activity</h2><div class="sub">Sign-ins, requests and changes to the list.</div><div class="scroll"><table>
    <tr><th>When</th><th>What</th><th>Email</th><th>By</th></tr>
    ${(a.audit || []).slice(0, 30).map((x) => `<tr><td class="nowrap">${esc(when(x.at))}</td><td>${esc(String(x.type || '').replace(/_/g, ' '))}${x.role ? ` (${esc(ROLE_L[x.role] || x.role)})` : ''}</td><td>${esc(x.email || '')}</td><td>${esc(x.by || '')}</td></tr>`).join('') || '<tr><td colspan="4" class="muted">Nothing yet.</td></tr>'}
  </table></div></section>`;
}
const ACC_ERR = { cannot_demote_self: 'You can\'t change your own role.', cannot_remove_self: 'You can\'t remove yourself.', last_super_admin: 'Keep at least one super admin.', domain: 'Use a @myfrido.com email.', super_admin_only: 'Only super admins can do that.' };
async function accOp(body, ok) {
  if (DEMO) { toast('Sample data: nothing is changed.'); return; }
  const r = await authApi('admin', body).catch(() => ({ error: 'network' }));
  if (r.error || r._status >= 400) { toast(ACC_ERR[r.error] || r.msg || 'That did not work. Try again.'); }
  else if (ok) toast(ok);
  S.accRm = null; await loadAccess();
}
async function loadAccess() {
  if (!canAccess()) return render();
  if (DEMO) { S.acc = { users: { 'arsh.a@myfrido.com': { role: 'super_admin', lastLogin: Date.now() - 36e5 }, 'sample.admin@myfrido.com': { role: 'admin', name: 'Sample Admin', lastLogin: Date.now() - 864e5 } }, pending: [{ email: 'new.person@myfrido.com', name: '', at: Date.now() - 18e5 }], audit: [{ at: Date.now() - 36e5, type: 'login', email: 'arsh.a@myfrido.com' }, { at: Date.now() - 18e5, type: 'access_requested', email: 'new.person@myfrido.com' }] }; return render(); }
  const r = await authApi('admin', { op: 'list' }).catch(() => ({}));
  if (r._status === 200) S.acc = r; else toast(ACC_ERR[r.error] || 'Could not load the access list.');
  if (S.tab === 'access') render();
}
function viewCalPage() { return S.reps ? (viewCalendar() || '<section class="panel"><h2>Weekly beat calendar</h2><p class="sub">Add reps on the Team page first.</p></section>') : '<div class="sk" style="height:420px"></div>'; }
async function loadOverview() { try { S.over = await api('/admin/overview'); } catch { /* strip stays empty */ } render(); }
function palette() {
  const items = Object.entries(PAGES).map(([id, p]) => ({ group: 'Pages', label: p.label, icon: p.icon, go: () => go(id) }));
  for (const r of S.bp?.board?.reps || []) items.push({ group: 'Reps', label: r.name, hint: (r.localities || []).join(', '), icon: 'users', go: () => { go('plans'); BP.click({ dataset: { bprep: r.id } }); } });
  for (const a of S.map?.areas || []) items.push({ group: 'Localities', label: a.area, hint: `${a.zone} · ${fmt(a.contacts)} contacts`, icon: 'map', go: () => { S.sel = a.area; go('map'); } });
  items.push({ group: 'Actions', label: theme() === 'dark' ? 'Switch to day mode' : 'Switch to night mode', icon: theme() === 'dark' ? 'sun' : 'moon', go: () => { toggleTheme(); render(); } });
  openPalette(items, (x) => x.go());
}
function go(tab) { S.tab = tab; S.navOpen = false; render(); LOAD[tab](); }
async function loadMap() { try { S.map = await api('/admin/map'); } catch (e) { fail(e); } if (S.tab === 'map') render(); }
async function loadLab() { try { [S.lab, S.areas, S.runs, S.enrich] = await Promise.all([api('/lab'), api('/lab/areas').then((r) => r.areas), api('/lab/runs').then((r) => r.runs), api('/lab/enrich')]); } catch (e) { fail(e); } if (S.tab === 'lab') render(); }
async function loadTeam() { try { [S.reps, S.over] = await Promise.all([api('/admin/reps'), api('/admin/overview')]); } catch (e) { fail(e); } if (S.tab === 'team' || S.tab === 'calendar') render(); }
const LOAD = { live: loadLive, leads: () => S.lp || loadLeads(), access: () => loadAccess(), calendar: () => S.reps || loadTeam(), plans: () => BP.load(), field: () => S.field || loadField(), invites: loadInvites, map: () => S.map || loadMap(), lab: () => S.lab || loadLab(), team: loadTeam };

document.addEventListener('click', (e) => {
  const t = e.target.closest('[data-tab],[data-metric],[data-area],[data-act],[data-ffilter],[data-photo],[data-bpday],[data-bprep],[data-bparea],[data-bpdel],[data-bpmove],[data-calday],[data-nav],[data-navsec],[data-actorreset],[data-accd],[data-accrm],[data-liveopen],[data-liveplan]'); if (!t) return;
  if (BP.click(t)) return;
  if (t.dataset.calday) { const set = S.cal.days[t.dataset.calday], a = t.dataset.calarea; if (set.has(a)) set.delete(a); else if (set.size < 4) set.add(a); else toast('Up to 4 localities a day'); render(); return; }
  if (t.dataset.accd) { accOp({ op: 'decide', email: t.dataset.acce, d: t.dataset.accd }, t.dataset.accd === 'approve' ? 'Approved. They\'ve been emailed.' : 'Request rejected.'); return; }
  if (t.dataset.accrm) { if (S.accRm !== t.dataset.accrm) { S.accRm = t.dataset.accrm; render(); return; } accOp({ op: 'remove', email: t.dataset.accrm }, 'Removed.'); return; }
  if (t.dataset.liveopen) { S.liveOpen = S.liveOpen === t.dataset.liveopen ? null : t.dataset.liveopen; render(); return; }
  if (t.dataset.liveplan) { planFromLive(t.dataset.liveplan); return; }
  if (t.dataset.act === 'livereload') { loadLive(); return; }
  if (t.dataset.act === 'calsave') { saveCalendar(); return; }
  if (t.dataset.act === 'calclear') { Object.values(S.cal.days).forEach((x) => x.clear()); render(); return; }
  if (t.dataset.act === 'funreload') { S.fun = null; render(); loadInvites(); return; }
  if (t.dataset.ffilter) { S.ffilter = t.dataset.ffilter; render(); return; }
  if (t.dataset.photo) { openPhoto(t.dataset.photo); return; }
  if (t.dataset.act === 'lbclose' || t.id === 'lightbox') { $('#lightbox').hidden = true; return; }
  if (t.dataset.act === 'freload') { S.field = null; render(); loadField(); return; }
  if (t.dataset.act === 'faapply' && S.faCsv) {
    t.disabled = true; t.textContent = 'Importing…';
    api('/admin/import/fieldassist', { csv: S.faCsv, apply: true }).then((r) => { S.fa = r; S.faCsv = null; $('#fapreview').innerHTML = faPreview(); loadTeam(); toast(`${r.add} reps added, switched off`); })
      .catch(() => { t.disabled = false; t.textContent = 'Try again'; toast('Import failed. Try again.'); });
    return;
  }
  if (t.dataset.tab) { go(t.dataset.tab); }
  else if (t.dataset.navsec) { S.closed[t.dataset.navsec] = !S.closed[t.dataset.navsec]; try { localStorage.setItem('gt-nav-closed', JSON.stringify(S.closed)); } catch { /* session only */ } render(); }
  else if (t.dataset.act === 'navmin') { S.navMin = !S.navMin; try { localStorage.setItem('gt-nav-min', S.navMin ? '1' : '0'); } catch { /* session only */ } render(); }
  else if (t.dataset.act === 'navopen') { S.navOpen = true; render(); }
  else if (t.dataset.act === 'navclose') { S.navOpen = false; render(); }
  else if (t.dataset.act === 'theme') { toggleTheme(); render(); }
  else if (t.dataset.act === 'cmdk') palette();
  else if (t.dataset.metric) { S.metric = t.dataset.metric; render(); }
  else if (t.dataset.area) { S.sel = S.sel === t.dataset.area ? null : t.dataset.area; render(); }
  else if (t.dataset.act === 'clearsel') { S.sel = null; render(); }
  else if (t.dataset.act === 'autorun') autoRun();
  else if (t.dataset.act === 'enweb') enrichRun('website');
  else if (t.dataset.act === 'enfind') enrichRun('findsite');
  else if (t.dataset.act === 'enstop') { S.enStop = true; toast('Stopping after this batch'); }
  else if (t.dataset.act === 'dbcheck') { S.dbcheck = 'Checking…'; render(); api('/lab/databar', {}).then((r) => { S.dbcheck = r.ok ? `Connected${r.name ? ' as ' + r.name : ''}${r.balance != null ? `, ${fmt(r.balance)} credits` : ''}` : r.error === 'key_refused' ? 'Databar refused this key' : 'Could not reach Databar'; render(); }).catch(() => { S.dbcheck = 'Could not check'; render(); }); }
  else if (t.dataset.actorreset) api('/lab/actor', { source: t.dataset.actorreset, reset: true }).then((r) => { S.lab.actors = r.actors; toast('Back to the default actor'); render(); }).catch(fail);
  else if (t.dataset.act === 'signout') signOut();
});
document.addEventListener('change', (e) => {
  if (e.target.matches('[data-frep]')) { S.frep = e.target.value; render(); }
  else if (e.target.matches('[data-enarea]')) { S.enArea = e.target.value; }
  else if (e.target.matches('[data-accrole]')) { accOp({ op: 'set_role', email: e.target.dataset.accrole, role: e.target.value }, 'Role changed.'); }
  else if (e.target.matches('[data-calrep]')) { S.calRep = e.target.value; S.cal = null; render(); }
});
document.addEventListener('keydown', (e) => {
  if (e.key === 'Escape' && $('#lightbox') && !$('#lightbox').hidden) $('#lightbox').hidden = true;
  if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k' && document.querySelector('.shell')) { e.preventDefault(); palette(); }
});
document.addEventListener('submit', async (e) => {
  const f = e.target; e.preventDefault();
  try {
    if (f.id === 'goal') { S.goalText = $('#goaltext').value; S.plan = (await api('/lab/plan', { goal: S.goalText })).plan; S.log = ''; S.auto = null; render(); }
    else if (f.id === 'accadd') { const d = new FormData(f); accOp({ op: 'add', email: String(d.get('email') || '').trim().toLowerCase(), role: d.get('role') }, 'Added.'); }
    else if (f.id === 'autoform') { autoPlan(Math.max(0, Number(new FormData(f).get('cap')) || 0)); }
    else if (f.dataset.actor) {
      const d = new FormData(f); let input; try { input = JSON.parse(String(d.get('input') || '')); } catch { return toast('The input is not valid JSON'); }
      try { S.lab.actors = (await api('/lab/actor', { source: f.dataset.actor, actor: String(d.get('actor') || '').trim(), input })).actors; toast('Actor saved'); render(); }
      catch (x) { toast(x.message === 'invalid_actor' ? 'Actor looks like owner/name' : 'Check the input JSON'); }
    }
    else if (f.dataset.key) { const v = f.querySelector('input').value.trim(); if (!v) return; S.lab.keys = (await api('/lab/key', { name: f.dataset.key, value: v })).keys; toast('Key saved'); render(); }
    else if (f.id === 'repform') {
      const d = new FormData(f), code = String(d.get('code') || '').trim();
      await api('/admin/reps', { phone: d.get('phone'), name: d.get('name') || undefined, role: d.get('role'), localities: d.getAll('loc'), targets: { visitsPerDay: Number(d.get('vpd')), onboardPerWeek: Number(d.get('opw')) }, ...(code ? { code } : {}) });
      toast('Rep saved'); loadTeam();
    } else if (f.id === 'installs') {
      const rows = String(new FormData(f).get('rows') || '').split('\n').map((l) => l.split(/[,\t;]/).map((x) => x.trim())).filter((p) => p.length >= 3 && p[0])
        .map(([code, day, installs, signups]) => ({ code, day, installs: Number(installs || 0), signups: Number(signups || 0) }));
      if (!rows.length) return toast('Paste at least one line: code, date, installs, sign-ups');
      let r; try { r = await api('/admin/installs', { rows }); } catch (x) { $('#instlog').textContent = 'Nothing loaded. Check each line: code, YYYY-MM-DD, installs, sign-ups.'; return; }
      $('#instlog').textContent = `${r.saved} loaded.` + (r.bad.length ? `\nLines not read: ${r.bad.join(', ')}` : '') + (r.unknownCodes.length ? `\nCodes not given to any rep: ${r.unknownCodes.join(', ')}` : '');
      S.fun = null; loadInvites();
    } else if (f.id === 'faimport') {
      const file = f.querySelector('input[type=file]').files[0]; if (!file) return toast('Pick the Users CSV');
      if (file.size > 2e6) return toast('That file is too big for a Users export');
      S.faCsv = await file.text(); S.fa = await api('/admin/import/fieldassist', { csv: S.faCsv }); $('#fapreview').innerHTML = faPreview();
    } else if (f.id === 'codes') {
      const rows = String(new FormData(f).get('rows') || '').split('\n').map((l) => l.split(/[,\t;]/).map((x) => x.trim())).filter((p) => p.length >= 2 && p[0]).map(([phone, code]) => ({ phone, code }));
      if (!rows.length) return toast('Paste at least one line: number, code');
      const r = await api('/admin/codes', { codes: rows }); await loadTeam();
      $('#codelog').textContent = `${r.set} loaded.` + (r.unknownPhone.length ? `\nNot a rep yet: ${r.unknownPhone.join(', ')}` : '') + (r.invalidCode.length ? `\nCode not valid: ${r.invalidCode.join(', ')}` : '') + (r.duplicate.length ? `\nCode already used by someone else: ${r.duplicate.join(', ')}` : '');
    }
  } catch (err) { toast(err.message === 'invalid_phone' ? 'Check the mobile number.' : err.message === 'code_in_use' ? 'That code belongs to another rep.' : err.message === 'invalid_code' ? 'That code is not valid.' : 'That did not work. Try again.'); }
});

// ---------- sign-in: work email (STF OTP login, codes from foundersoffice-stf@myfrido.com) or mobile (Firebase SMS) ----------
// Email uses the STF OTP login API at /api/auth (codebase stf-auth-gt, portal gt-admin) and the central mail relay.
let fb = null, verifier = null, fbReady = null;
const STF_TK = 'stf_auth_' + location.host;
const stfToken = () => { try { return localStorage.getItem(STF_TK) || ''; } catch { return ''; } };
const setStf = (t) => { try { t ? localStorage.setItem(STF_TK, t) : localStorage.removeItem(STF_TK); } catch { /* storage blocked */ } };
let signOut = async () => { setStf(''); try { await fb?.signOut(); } catch { /* ignore */ } location.reload(); };
const loadScript = (src) => new Promise((ok, bad) => { const s = document.createElement('script'); s.src = src; s.onload = ok; s.onerror = bad; document.head.append(s); });
function loadFirebase() {
  fbReady = fbReady || (async () => {
    await loadScript('/__/firebase/10.14.1/firebase-app-compat.js'); await loadScript('/__/firebase/10.14.1/firebase-auth-compat.js'); await loadScript('/__/firebase/init.js');
    fb = window.firebase.auth(); return fb;
  })();
  return fbReady;
}
async function authApi(action, body) {
  const t = stfToken();
  const r = await fetch('/api/auth/' + action, { method: body ? 'POST' : 'GET', headers: { 'content-type': 'application/json', ...(t ? { authorization: 'Bearer ' + t } : {}) }, body: body ? JSON.stringify(body) : undefined });
  const j = await r.json().catch(() => ({})); j._status = r.status; return j;
}
const SI = { tab: 'email', email: '', phone: '' };
function signin(inner, err = '') {
  const tabs = `<div class="seg si-tabs" role="tablist"><button type="button" role="tab" data-si="email" aria-selected="${SI.tab === 'email'}" aria-pressed="${SI.tab === 'email'}">Work email</button><button type="button" role="tab" data-si="phone" aria-selected="${SI.tab === 'phone'}" aria-pressed="${SI.tab === 'phone'}">Mobile number</button></div>`;
  $('#app').innerHTML = `<div class="signin"><form id="si" novalidate><img class="si-logo" src="/icon.svg" alt=""><div class="eyebrow">Frido Care Field · Admin</div>${inner.tabs === false ? '' : tabs}<h1>${inner.title}</h1>${inner.sub ? `<p class="si-sub">${inner.sub}</p>` : ''}
    ${inner.body}<div class="err" id="err" role="alert">${esc(err)}</div>${inner.button ? `<button class="btn dark wide" id="go">${inner.button}</button>` : ''}${inner.after || ''}</form></div>`;
  $('#si').onsubmit = (e) => { e.preventDefault(); inner.submit?.(); };
  document.querySelectorAll('[data-si]').forEach((b) => { b.onclick = () => { SI.tab = b.dataset.si; SI.tab === 'email' ? emailStep() : phoneStep(); }; });
  document.querySelectorAll('[data-sia]').forEach((b) => { b.onclick = () => inner.actions?.[b.dataset.sia]?.(); });
  setTimeout(() => $('#si input')?.focus(), 0);
}
const errSet = (m) => { const e = $('#err'); if (e) e.textContent = m || ''; };
// Email: one address → 6-digit code by email (10 minutes, 5 tries). Not on the list → access request to the super admins.
function emailStep(err = '') {
  SI.tab = 'email';
  signin({ title: 'Sign in with your work email', sub: 'We\'ll email you a 6-digit code from foundersoffice-stf@myfrido.com.', button: 'Send code',
    body: `<label class="field"><span>Work email</span><div class="input"><input id="em" type="email" autocomplete="email" placeholder="you@myfrido.com" value="${esc(SI.email)}"></div></label>`,
    submit: async () => {
      SI.email = $('#em').value.trim().toLowerCase();
      if (!/^[^@\s]+@myfrido\.com$/.test(SI.email)) return errSet('Use your @myfrido.com email.');
      $('#go').disabled = true; $('#go').textContent = 'Sending…';
      let j; try { j = await authApi('request-code', { email: SI.email }); } catch { return emailStep('Network error. Try again.'); }
      if (j.status === 'code_sent') return emailCode(j);
      if (j.status === 'pending') return emailPending(j);
      if (j.status === 'rejected') return emailStep('Your access request for this email was declined recently. Ask a portal admin.');
      if (j.error === 'wait') return emailCode({ ttlMin: 10, note: `A code was just sent. You can resend in ${j.retryIn}s.` });
      if (j.error === 'mail_off') return emailStep('Email sign-in isn\'t switched on yet. Use your mobile number for now.');
      emailStep(j.message || 'Something went wrong. Try again.');
    } }, err);
}
function emailCode(j, err = '') {
  signin({ title: 'Check your email', sub: `Code sent to <b>${esc(SI.email)}</b>. It expires in ${j.ttlMin || 10} minutes.`, button: 'Sign in',
    body: `${j.testCode ? `<div class="note-line">Test mode, no email sent. Code: <b>${esc(j.testCode)}</b></div>` : ''}${j.note ? `<div class="note-line">${esc(j.note)}</div>` : ''}
      <label class="field"><span>6-digit code</span><div class="input"><input id="code" class="otp-in" inputmode="numeric" autocomplete="one-time-code" maxlength="6" pattern="[0-9]*"></div></label>`,
    after: `<div class="si-links"><button type="button" class="link" data-sia="resend">Resend code</button><button type="button" class="link" data-sia="back">Use another email</button></div>`,
    actions: {
      back: () => emailStep(),
      resend: async () => { const r = await authApi('request-code', { email: SI.email }).catch(() => ({})); if (r.status === 'code_sent') return emailCode(r); errSet(r.error === 'wait' ? `Wait ${r.retryIn}s before resending.` : (r.message || 'Could not resend.')); },
    },
    submit: async () => {
      const code = $('#code').value.replace(/\D/g, '');
      if (code.length !== 6) return errSet('Enter all 6 digits.');
      $('#go').disabled = true;
      const r = await authApi('verify-code', { email: SI.email, code }).catch(() => ({}));
      if (r.token) { setStf(r.token); return enter(); }
      if (r.error === 'wrong') return emailCode(j, `Wrong code. ${r.left} ${r.left === 1 ? 'try' : 'tries'} left.`);
      if (['expired', 'locked', 'no_code'].includes(r.error)) return emailStep(r.message);
      emailCode(j, r.message || 'Could not sign in. Try again.');
    } }, err);
  const c = $('#code'); if (c) c.oninput = () => { c.value = c.value.replace(/\D/g, '').slice(0, 6); if (c.value.length === 6) $('#si').requestSubmit(); };
}
function emailPending(j) {
  signin({ title: 'Access requested', sub: `<b>${esc(SI.email)}</b> isn't on the admin list yet. We've emailed the super admins to approve you. You'll get an email once they do, then sign in here.`,
    body: j.testApproveLink ? `<div class="note-line">Test mode: <a href="${esc(j.testApproveLink)}" target="_blank" rel="noopener">approve link</a></div>` : '',
    after: '<div class="si-links"><button type="button" class="link" data-sia="back">Use another email</button></div>', actions: { back: () => emailStep() } });
}
// Mobile: Firebase phone sign-in (SMS), as before.
async function phoneStep(err = '') {
  SI.tab = 'phone';
  signin({ title: 'Sign in with your mobile', sub: 'We\'ll text you a 6-digit code.', button: 'Continue',
    body: `<label class="field"><span>Mobile number</span><div class="input pre"><em>+91</em><input id="v" inputmode="numeric" maxlength="10" value="${esc(SI.phone)}" autocomplete="tel-national"></div></label>`,
    submit: async () => {
      const ph = $('#v').value.replace(/\D/g, '').slice(-10); SI.phone = ph;
      if (!/^[6-9]\d{9}$/.test(ph)) return errSet('Enter your 10-digit mobile number.');
      $('#go').disabled = true;
      try { await loadFirebase(); verifier = verifier || new window.firebase.auth.RecaptchaVerifier('recaptcha', { size: 'invisible' }); const conf = await fb.signInWithPhoneNumber('+91' + ph, verifier); phoneCode(ph, conf); }
      catch (x) { console.error('send code', x); phoneStep('Could not send the code.' + (x?.code ? ` (${x.code})` : '')); }
    } }, err);
}
function phoneCode(ph, conf, err = '') {
  signin({ title: 'Enter the 6-digit code', sub: `Sent to +91 ${esc(ph)}.`, button: 'Sign in',
    body: '<label class="field"><span>6-digit code</span><div class="input"><input id="code" class="otp-in" inputmode="numeric" autocomplete="one-time-code" maxlength="6"></div></label>',
    after: '<div class="si-links"><button type="button" class="link" data-sia="back">Use another number</button></div>', actions: { back: () => phoneStep() },
    submit: async () => { $('#go').disabled = true; try { await conf.confirm($('#code').value.replace(/\D/g, '')); } catch { phoneCode(ph, conf, 'That code is not right. Try again.'); } } }, err);
}
// After either sign-in: check the account with gtApi and open the admin.
async function enter() {
  try { S.me = await api('/me'); }
  catch (e) {
    const viaEmail = !!stfToken(); setStf(''); try { await fb?.signOut(); } catch { /* ignore */ }
    return viaEmail ? emailStep(e.status === 401 ? 'That sign-in has ended. Sign in again.' : 'Could not open the admin. Try again.') : phoneStep('This number is not registered.');
  }
  if (S.me.role !== 'admin') { await signOut(); return; }
  render(); LOAD[S.tab](); loadOverview();
}
getToken = async () => stfToken() || (fb?.currentUser ? fb.currentUser.getIdToken() : null);
async function start() {
  if (DEMO) { render(); LOAD[S.tab](); loadOverview(); return; }
  if (stfToken()) return enter();
  try { await loadFirebase(); }
  catch { return emailStep(); }   // phone sign-in could not load; email still works
  fb.onAuthStateChanged((u) => { if (stfToken()) return; if (!u) return SI.tab === 'phone' ? phoneStep() : emailStep(); enter(); });
}
start();
