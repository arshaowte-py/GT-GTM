// Beat plans: an admin picks a day, a rep and localities, shapes the route on a map, and assigns it.
// The rep sees the assigned list in the app the moment they open it on that day.
import { leaflet, makeMap, pin } from './maps.js';

export function planner({ S, api, render, toast, esc, fmt }) {
  const P = S.bp = S.bp || { day: '', board: null, rep: '', areas: new Set(), pool: [], route: [], plan: null, busy: false, loading: false, dirty: false, auto: null, autoOut: null };
  const ZONES = { West: ['Kothrud', 'Baner', 'Aundh', 'Bavdhan', 'Pashan', 'Warje', 'Karve Nagar', 'Erandwane'], North: ['Wakad', 'Hinjewadi', 'Pimple Saudagar', 'Pimpri', 'Chinchwad', 'Vishrantwadi', 'Yerwada', 'Dhanori'],
    East: ['Viman Nagar', 'Kharadi', 'Kalyani Nagar', 'Koregaon Park', 'Wagholi', 'Hadapsar', 'Magarpatta', 'Mundhwa'], South: ['Katraj', 'Kondhwa', 'Sinhagad Road', 'Bibwewadi', 'Dhankawadi', 'Undri', 'NIBM'],
    Central: ['Shivajinagar', 'Deccan', 'Camp', 'Sadashiv Peth', 'Swargate', 'Kasba Peth'] };
  const ist = (d = 0) => new Date(Date.now() + 5.5 * 3600000 + d * 86400000).toISOString().slice(0, 10);
  const dayName = (d, i) => i === 0 ? 'Today' : i === 1 ? 'Tomorrow' : new Date(d + 'T06:00:00Z').toLocaleDateString('en-IN', { weekday: 'short', day: 'numeric', month: 'short' });
  const byId = () => new Map(P.pool.map((s) => [s.stopId, s]));
  const km = (a, b) => { const r = (x) => x * Math.PI / 180, dLat = r(b.lat - a.lat), dLng = r(b.lng - a.lng); const h = Math.sin(dLat / 2) ** 2 + Math.cos(r(a.lat)) * Math.cos(r(b.lat)) * Math.sin(dLng / 2) ** 2; return 12742 * Math.asin(Math.sqrt(h)); };
  const routeKm = () => { const pool = byId(); let t = 0, prev = null; for (const id of P.route) { const s = pool.get(id); if (s?.lat == null) continue; if (prev) t += km(prev, s); prev = s; } return Math.round(t * 10) / 10; };

  async function loadBoard() {
    P.day = P.day || ist(0);
    try { [P.board, P.auto] = await Promise.all([api('/admin/beat?day=' + P.day), P.auto ? P.auto : api('/admin/autoplan').catch(() => null)]); } catch (e) { toast('Could not load reps.'); }
    if (S.tab === 'plans') render();
  }
  async function loadRep(keepRoute = false) {
    if (!P.rep) return;
    P.loading = true; if (S.tab === 'plans') render();
    try {
      const r = await api(`/admin/beat?day=${P.day}&rep=${encodeURIComponent(P.rep)}${P.areas.size ? '&areas=' + encodeURIComponent([...P.areas].join(',')) : ''}`);
      P.board = { day: r.day, reps: r.reps }; P.pool = r.pool; P.plan = r.plan; P.areas = new Set(r.areas);
      const inPool = new Set(r.pool.map((s) => s.stopId));
      if (keepRoute) P.route = P.route.filter((id) => inPool.has(id));
      else {
        const open = (r.plan?.stops || []).filter((s) => s.state === 'open' && inPool.has(s.stopId)).map((s) => s.stopId);
        P.route = open.length ? open : r.suggest; P.dirty = !open.length && r.suggest.length > 0;
      }
    } catch (e) { toast('Could not load clinics.'); }
    P.loading = false; if (S.tab === 'plans') render();
  }

  function view() {
    if (!P.board) return '<div class="sk" style="height:560px"></div>';
    const days = Array.from({ length: 8 }, (_, i) => ist(i));
    const reps = P.board.reps || [];
    const rep = reps.find((r) => r.id === P.rep);
    const status = (r) => !r.plan ? '<span class="pillx">No plan</span>'
      : `<span class="pillx ${r.plan.assigned ? 'ok' : ''}">${r.plan.auto ? 'Auto' : r.plan.assigned ? 'Assigned' : 'Own plan'}, ${r.plan.visited}/${r.plan.planned}</span>`;
    const pool = byId();
    const calText = (r) => r.calendar?.from === 'off' ? 'Day off in the weekly calendar' : r.calendar?.areas?.length ? (r.calendar.from === 'calendar' ? 'Calendar: ' : '') + r.calendar.areas.join(', ') : 'No localities set';
    const unplanned = reps.filter((r) => !r.plan && r.calendar?.from !== 'off' && r.calendar?.areas?.length).length;
    const AUTO_MSG = { assigned: 'assigned', already_assigned: 'already had a plan', started: 'already started', day_off: 'day off', no_localities: 'no localities set', no_open_clinics: 'no open clinics left' };
    const out = P.autoOut && P.autoOut.day === P.day ? P.autoOut : null;
    const left = `<section class="panel bp-side">
      <div class="bp-days">${days.map((d, i) => `<button data-bpday="${d}" aria-pressed="${P.day === d}">${dayName(d, i)}</button>`).join('')}</div>
      <div class="bp-auto">
        <button class="btn dark sm" data-act="bpauto" ${P.busy || !unplanned ? 'disabled' : ''}>${unplanned ? `Auto-plan ${unplanned} rep${unplanned > 1 ? 's' : ''}` : 'Every rep is planned'}</button>
        <label class="bp-tog"><input type="checkbox" data-act="bpautotoggle" ${P.auto?.enabled ? 'checked' : ''}> Every morning at 7</label>
        <small class="muted">Builds a route from each rep's weekly calendar. Reps who already have a plan are left alone.${P.auto?.lastRun ? ` Last morning run: ${esc(P.auto.lastRun.day)}, ${P.auto.lastRun.assigned} assigned.` : ''}</small>
        ${out ? `<div class="log">${out.results.map((r) => `${esc(r.name || 'Rep')}: ${esc(AUTO_MSG[r.status] || r.status)}${r.planned ? `, ${r.planned} stops` : ''}`).join('\n')}</div>` : ''}
      </div>
      <div class="label">Reps</div>
      <div class="bp-reps">${reps.map((r) => `<button class="bp-rep" data-bprep="${esc(r.id)}" aria-pressed="${P.rep === r.id}"><span><b>${esc(r.name)}</b><small>${esc(calText(r))}</small></span>${status(r)}</button>`).join('') || '<p class="muted">No reps yet. Add them on the Team tab.</p>'}</div>
      ${rep ? `<div class="label">Localities for ${esc(rep.name.split(' ')[0])}</div>
        ${Object.entries(ZONES).map(([z, as]) => `<div class="bp-zone"><small>${z}</small><div>${as.map((a) => `<button class="chipx" data-bparea="${esc(a)}" aria-pressed="${P.areas.has(a)}">${esc(a)}</button>`).join('')}</div></div>`).join('')}` : ''}
    </section>`;
    if (!rep) return `<div class="bp">${left}<section class="panel bp-main bp-empty"><h2>Plan a rep's day</h2><p class="sub">Pick a day and a rep. You'll get a suggested route of clinics in their localities that you can change on the map, then assign it. The rep sees it as soon as they open the app that day.</p></section></div>`;
    const done = (P.plan?.stops || []).filter((s) => s.state !== 'open');
    const left2 = P.route.map((id, i) => { const s = pool.get(id); if (!s) return ''; return `<li><span class="n">${i + 1}</span><span class="tx"><b>${esc(s.name)}</b><small>${esc([s.area, s.revisitDue ? 'Revisit due' : s.lastVisit ? 'Visited before' : 'First visit', s.mobile ? '' : 'No mobile', s.lat == null ? 'No map pin' : ''].filter(Boolean).join('  •  '))}</small></span>
        <span class="acts"><button data-bpmove="${i}:-1" aria-label="Move up" ${i ? '' : 'disabled'}>↑</button><button data-bpmove="${i}:1" aria-label="Move down" ${i < P.route.length - 1 ? '' : 'disabled'}>↓</button><button data-bpdel="${esc(id)}" aria-label="Remove">✕</button></span></li>`; }).join('');
    const avail = P.pool.length - P.route.length;
    return `<div class="bp">${left}
      <section class="panel bp-main">
        <div class="bp-head"><div><h2>${esc(rep.name)}, ${dayName(P.day, Math.round((Date.parse(P.day) - Date.parse(ist(0))) / 864e5))}</h2>
          <div class="sub">${P.loading ? 'Loading clinics…' : `${P.route.length} stops on the route, about ${routeKm()} km. ${avail > 0 ? `${avail} more clinics in these localities: click a grey dot to add one.` : 'Every open clinic here is on the route.'}`}</div></div>
          <div class="bp-btns"><button class="btn light sm" data-act="bpsuggest">Suggest again</button><button class="btn light sm" data-act="bpopt">Shortest order</button>
          <button class="btn dark sm" data-act="bpassign" ${P.route.length && !P.busy ? '' : 'disabled'}>${P.plan?.assigned ? 'Update plan' : 'Assign to ' + esc(rep.name.split(' ')[0])}</button></div></div>
        ${P.plan && !P.plan.assigned && P.plan.open ? `<div class="note-line">${esc(rep.name.split(' ')[0])} already started their own plan for this day. Assigning replaces the ${P.plan.open} clinics still open; visits already made stay.</div>` : ''}
        ${done.length ? `<div class="note-line ok">${done.length} clinic${done.length > 1 ? 's' : ''} already visited or skipped today stay on record.</div>` : ''}
        <div class="bp-grid"><div id="bpmap" class="bpmap"></div>
          <ol class="bp-route">${left2 || '<li class="muted">No stops yet. Pick localities, then click dots on the map.</li>'}</ol></div>
        <div class="legend"><span><i style="background:#FFD100;border:1.5px solid #131313"></i>On the route</span><span><i style="background:#9D9D9D"></i>Available</span><span><i style="background:#159616"></i>Revisit due</span></div>
      </section></div>`;
  }

  let layers = null;
  async function mount() {
    const el = document.getElementById('bpmap'); if (!el) return;
    let L; try { L = await leaflet(); } catch { el.innerHTML = '<p class="muted" style="padding:20px">The map could not load. Check your internet.</p>'; return; }
    if (!document.body.contains(el)) return;
    const m = makeMap(L, el);
    if (layers) layers.remove();
    layers = L.layerGroup().addTo(m);
    const pool = byId(), on = new Set(P.route), pts = [];
    for (const s of P.pool) {
      if (s.lat == null || on.has(s.stopId)) continue;
      L.circleMarker([s.lat, s.lng], { radius: 6, color: '#fff', weight: 1.5, fillColor: s.revisitDue ? '#159616' : '#9D9D9D', fillOpacity: .95 })
        .bindTooltip(`${esc(s.name)}<br><small>${esc(s.area)}, click to add</small>`).on('click', () => { P.route.push(s.stopId); P.dirty = true; render(); }).addTo(layers);
      pts.push([s.lat, s.lng]);
    }
    const line = [];
    P.route.forEach((id, i) => { const s = pool.get(id); if (s?.lat == null) return; line.push([s.lat, s.lng]); pts.push([s.lat, s.lng]);
      L.marker([s.lat, s.lng], { icon: pin(L, i + 1, 'on') }).bindTooltip(`${i + 1}. ${esc(s.name)}<br><small>click to remove</small>`).on('click', () => { P.route = P.route.filter((x) => x !== id); P.dirty = true; render(); }).addTo(layers); });
    for (const s of (P.plan?.stops || []).filter((x) => x.state !== 'open' && x.lat != null)) L.marker([s.lat, s.lng], { icon: pin(L, '✓', s.state === 'visited' ? 'done' : 'skip') }).bindTooltip(`${esc(s.name)}: ${s.state}`).addTo(layers);
    if (line.length > 1) L.polyline(line, { color: '#131313', weight: 3, opacity: .7, dashArray: '2 8' }).addTo(layers);
    if (!el._fitted && pts.length) { m.fitBounds(pts, { padding: [30, 30], maxZoom: 15 }); el._fitted = P.rep + P.day + [...P.areas].join(); }
    else if (el._fitted !== P.rep + P.day + [...P.areas].join() && pts.length) { m.fitBounds(pts, { padding: [30, 30], maxZoom: 15 }); el._fitted = P.rep + P.day + [...P.areas].join(); }
    setTimeout(() => m.invalidateSize(), 0);
  }

  // Nearest-neighbour from the first stop: a fast, decent order for a day's walk or ride.
  function shortest() {
    const pool = byId(), have = P.route.map((id) => pool.get(id)).filter(Boolean);
    const loc = have.filter((s) => s.lat != null), rest = have.filter((s) => s.lat == null);
    if (loc.length < 3) return;
    const out = [loc.shift()];
    while (loc.length) { const cur = out[out.length - 1]; let bi = 0, bd = Infinity; loc.forEach((s, i) => { const d = km(cur, s); if (d < bd) { bd = d; bi = i; } }); out.push(loc.splice(bi, 1)[0]); }
    P.route = [...out, ...rest].map((s) => s.stopId); P.dirty = true; render();
  }
  async function assign() {
    const rep = P.board.reps.find((r) => r.id === P.rep);
    P.busy = true; render();
    try {
      const r = await api('/admin/beat', { repId: P.rep, day: P.day, areas: [...P.areas], stopIds: P.route });
      toast(`${r.plan.planned} stops assigned to ${rep?.name || 'the rep'}`); P.dirty = false;
      await loadRep(true);
    } catch (e) {
      toast(e.message === 'stops_unavailable' ? 'Some clinics were just taken by another rep. The list was refreshed.' : e.message === 'invalid_day' ? 'Pick today or a day in the next two weeks.' : 'Could not assign. Try again.');
      if (e.message === 'stops_unavailable') await loadRep(true);
    }
    P.busy = false; render();
  }

  async function autoPlan() {
    P.busy = true; render();
    try {
      const r = await api('/admin/beat/auto', { day: P.day });
      P.autoOut = r; toast(r.assigned ? `${r.assigned} plan${r.assigned > 1 ? 's' : ''} assigned` : 'No new plans');
      await loadBoard(); if (P.rep) await loadRep(false);
    } catch (e) { toast(e.message === 'invalid_day' ? 'Pick today or a day in the next two weeks.' : 'Auto-plan did not work. Try again.'); }
    P.busy = false; render();
  }
  async function toggleAuto(on) {
    try { P.auto = { ...(P.auto || {}), ...(await api('/admin/autoplan', { enabled: on })) }; toast(on ? 'Plans will be built every morning at 7' : 'Morning auto-plan is off'); }
    catch { toast('Could not change that. Try again.'); }
    render();
  }

  function click(t) {
    const d = t.dataset;
    if (d.bpday) { P.day = d.bpday; P.plan = null; P.pool = []; P.route = []; if (P.rep) loadRep(); else loadBoard(); return true; }
    if (d.bprep) { P.rep = d.bprep; P.areas = new Set(); P.pool = []; P.route = []; P.plan = null; loadRep(); return true; }
    if (d.bparea) { P.areas.has(d.bparea) ? P.areas.delete(d.bparea) : P.areas.add(d.bparea); if (P.areas.size) loadRep(true); else { P.pool = []; P.route = []; render(); } return true; }
    if (d.bpdel) { P.route = P.route.filter((x) => x !== d.bpdel); P.dirty = true; render(); return true; }
    if (d.bpmove) { const [i, dir] = d.bpmove.split(':').map(Number), j = i + dir; [P.route[i], P.route[j]] = [P.route[j], P.route[i]]; P.dirty = true; render(); return true; }
    if (d.act === 'bpsuggest') { P.route = []; loadRep(false); return true; }
    if (d.act === 'bpopt') { shortest(); return true; }
    if (d.act === 'bpassign') { assign(); return true; }
    if (d.act === 'bpauto') { autoPlan(); return true; }
    if (d.act === 'bpautotoggle') { toggleAuto(t.checked); return true; }
    return false;
  }
  return { view, mount, load: () => (P.board ? (P.rep ? null : loadBoard()) : loadBoard()), click };
}
