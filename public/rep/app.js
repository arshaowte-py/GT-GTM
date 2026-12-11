// Frido Care Field: rep app. No framework and no build step: one module, four tabs, one check-in sheet.
// Add ?demo=1 to the address to try it with made-up clinics and no sign-in.

const DEMO = new URLSearchParams(location.search).has('demo');
const $ = (s, el = document) => el.querySelector(s);
const esc = (v) => String(v ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const store = {
  get(k) { try { return JSON.parse(localStorage.getItem('gt:' + k)); } catch { return null; } },
  set(k, v) { try { localStorage.setItem('gt:' + k, JSON.stringify(v)); } catch { /* storage full or blocked */ } },
  del(k) { try { localStorage.removeItem('gt:' + k); } catch { /* ignore */ } },
};

const I = {
  home: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M3 11l9-8 9 8v9a1 1 0 0 1-1 1h-5v-6H9v6H4a1 1 0 0 1-1-1z"/></svg>',
  map: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M9 4L3 6v14l6-2 6 2 6-2V4l-6 2-6-2z"/><path d="M9 4v14M15 6v14"/></svg>',
  trophy: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M8 4h8v6a4 4 0 0 1-8 0z"/><path d="M8 6H4a4 4 0 0 0 4 4M16 6h4a4 4 0 0 1-4 4M12 14v4M8 20h8"/></svg>',
  talk: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M21 12a8 8 0 0 1-11.6 7.1L4 20l1-4.6A8 8 0 1 1 21 12z"/></svg>',
  nav: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M3 11l18-8-8 18-2-8z"/></svg>',
  phone: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M5 4h4l2 5-2.5 1.5a11 11 0 0 0 5 5L15 13l5 2v4a1 1 0 0 1-1 1A16 16 0 0 1 4 5a1 1 0 0 1 1-1z"/></svg>',
  pin: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 21s7-6.3 7-11a7 7 0 0 0-14 0c0 4.700 7 11 7 11z"/><circle cx="12" cy="10" r="2.500"/></svg>',
  check: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"><path d="M5 12.500l4.500 4.500L19 7.500"/></svg>',
  x: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.500" stroke-linecap="round"><path d="M6 6l12 12M18 6L6 18"/></svg>',
  chev: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.500" stroke-linecap="round" stroke-linejoin="round"><path d="M9 6l6 6-6 6"/></svg>',
  flame: '<svg viewBox="0 0 24 24" fill="currentColor"><path d="M12 2c1 4 5 5.500 5 10.500A5 5 0 0 1 7 13c0-1.500.500-2.500 1.500-3.500C9 11 10 11.500 10.500 11 11.500 9 10 6 12 2z"/></svg>',
  load: '<svg class="spin" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.500" stroke-linecap="round"><path d="M12 3a9 9 0 1 0 9 9"/></svg>',
  warn: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 4l9 16H3z"/><path d="M12 10v4M12 17.500v.010"/></svg>',
  star: '<svg viewBox="0 0 24 24" fill="currentColor"><path d="M12 3l2.700 5.600 6.100.900-4.400 4.300 1 6.100L12 17l-5.400 2.900 1-6.100L3.200 9.500l6.100-.900z"/></svg>',
};

// ---------- pitch content: edit here. Draft wording, to be replaced with the approved brochure text. ----------
const PITCH = {
  lead: 'Frido Care helps a physio run their practice from one app, and earn more from the patients they already see.',
  points: [
    ['Digital prescriptions', 'Write a prescription in the app and share it with the patient in seconds.'],
    ['Patient logbook', 'Every patient, visit and plan in one place.'],
    ['Referral passbook', 'Track what they earn from referrals.'],
    ['Frido products for patients', 'Recommend the right product and earn on it.'],
    ['Exercise library and certification', 'Frido exercises to share with patients, and a Frido certification.'],
  ],
  ask: 'Ask for: 5 minutes with the lead physio, and install the app with them before you leave.',
  faqs: [
    ['"I am too busy right now."', 'Ask when the clinic is quiet, set a revisit date in the app, and leave the brochure.'],
    ['"What does it cost me?"', 'Use the answer in the brochure. If you are not sure, say you will confirm and note the question in your visit report.'],
    ['"I already use another app."', 'Ask what they use it for. Show the one thing it does not do, usually the referral passbook or product earnings.'],
    ['"Send me details on WhatsApp."', 'Only if they ask. Note it in the visit report so the team can follow up.'],
  ],
};

// ---------- state ----------
const S = { tab: 'today', me: null, invite: null, today: null, ranks: null, pos: null, loading: false, offline: false };

function toast(msg) {
  const t = $('#toast'); t.textContent = msg; t.classList.add('on');
  clearTimeout(toast.t); toast.t = setTimeout(() => t.classList.remove('on'), 2600);
}

// ---------- API ----------
let getToken = async () => null;
let demo = null;
async function api(path, body) {
  if (DEMO) { demo = demo || await import('/rep/demo.js'); return demo.demoApi(path, body); }
  const r = await fetch('/api' + path, {
    method: body ? 'POST' : 'GET',
    headers: { authorization: 'Bearer ' + (await getToken()), ...(body ? { 'content-type': 'application/json' } : {}) },
    body: body ? JSON.stringify(body) : undefined,
  });
  const j = await r.json().catch(() => ({}));
  if (!r.ok) { const e = new Error(j.error || 'server_error'); e.status = r.status; throw e; }
  return j;
}

const ERR = {
  not_registered: 'This number is not on the field team yet. Ask your manager to add you.',
  not_your_clinic: 'This clinic is not on your list any more. Pull down to refresh.',
  already_reported: 'You already reported this clinic today.',
  invalid_revisitOn: 'Pick a revisit date.',
  invalid_revisitOn_past: 'The revisit date has to be today or later.',
};
const errText = (e) => ERR[e.message] || (navigator.onLine ? 'Something went wrong. Try again.' : 'No internet.');

// ---------- location ----------
function locate({ timeout = 15000, maximumAge = 0 } = {}) {
  return new Promise((resolve) => {
    if (DEMO) return setTimeout(() => resolve({ lat: 18.5594, lng: 73.7868, accuracy: 18 }), 700);
    if (!navigator.geolocation) return resolve(null);
    navigator.geolocation.getCurrentPosition(
      (p) => resolve({ lat: p.coords.latitude, lng: p.coords.longitude, accuracy: p.coords.accuracy }),
      () => resolve(null), { enableHighAccuracy: true, timeout, maximumAge });
  });
}
function metres(a, b) {
  if (!a || !b || b.lat == null) return null;
  const r = (d) => d * Math.PI / 180, dLat = r(b.lat - a.lat), dLng = r(b.lng - a.lng);
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(r(a.lat)) * Math.cos(r(b.lat)) * Math.sin(dLng / 2) ** 2;
  return Math.round(2 * 6371000 * Math.asin(Math.sqrt(h)));
}
const farText = (m) => m == null ? '' : m < 950 ? `${Math.round(m / 10) * 10} m away` : `${(m / 1000).toFixed(1)} km away`;

// ---------- data ----------
async function loadToday({ quiet = false } = {}) {
  if (!quiet && !S.today) { S.loading = true; render(); }
  if (!S.pos) S.pos = await locate({ timeout: 3000, maximumAge: 300000 });
  try {
    const q = S.pos ? `?lat=${S.pos.lat.toFixed(5)}&lng=${S.pos.lng.toFixed(5)}` : '';
    S.today = await api('/rep/today' + q); S.offline = false; store.set('today', S.today);
  } catch (e) {
    if (e.status === 401 || e.status === 403) { S.fatal = errText(e); }
    else { S.offline = true; if (!S.today) toast(errText(e)); }
  }
  S.loading = false; render();
}
const queue = () => store.get('queue') || [];
async function flushQueue() {
  const q = queue(); if (!q.length || DEMO) return;
  const left = [];
  for (const v of q) {
    try { await api('/rep/visit', v); }
    catch (e) { if (!e.status || e.status >= 500) left.push(v); } // 4xx: the server will never accept it; drop
  }
  store.set('queue', left);
  if (left.length < q.length) { toast(`${q.length - left.length} saved visit${q.length - left.length > 1 ? 's' : ''} sent`); loadToday({ quiet: true }); }
}
window.addEventListener('online', flushQueue);

// ---------- views ----------
const OUT = {
  met: ['Met the physio', 'Spoke, no decision yet'],
  interested: ['Interested', 'Wants to know more'],
  not_met: ['Not met', 'Closed or physio away'],
  revisit: ['Come back later', 'They gave a time'],
  onboarded: ['Onboarded', 'Signed up as a partner'],
};
const OUT_LABEL = { met: 'Met', interested: 'Interested', not_met: 'Not met', revisit: 'Revisit', onboarded: 'Onboarded' };

function greeting() {
  const h = new Date().getHours();
  return h < 12 ? 'Good morning' : h < 17 ? 'Good afternoon' : 'Good evening';
}

function viewToday() {
  const t = S.today, me = S.me || {};
  if (S.fatal) return `<div class="plain-head"><h1>Can't open your day</h1><p>${esc(S.fatal)}</p></div>`;
  if (!t) return `<div class="head"><div class="sk" style="height:34px;width:60%"></div><div class="sk" style="height:84px;margin-top:16px"></div></div><main><div class="sk" style="height:170px;margin-top:10px"></div><div class="sk" style="height:64px;margin-top:14px"></div><div class="sk" style="height:64px;margin-top:10px"></div></main>`;
  const g = t.game, m = g.mission, pct = Math.min(100, Math.round(100 * m.done / m.target));
  const next = t.stops[0], rest = t.stops.slice(1), q = queue();
  const patch = [...(t.patch.localities || []), ...(t.patch.zones || []).map((z) => z + ' Pune')].join(', ');
  const left = Math.max(0, m.target - m.done);
  return `
  <header class="head">
    <div class="head-row">
      <div><div class="hello">${greeting()}</div><h1>${esc((me.name || 'there').split(' ')[0])}</h1>${patch ? `<div class="patch">${esc(patch)}</div>` : ''}</div>
      <div class="streak ${g.streak ? '' : 'cold'}" title="Days in a row you hit your visit target">${I.flame}<span class="num">${g.streak} day${g.streak === 1 ? '' : 's'}</span></div>
    </div>
    <div class="tiles">
      <div class="tile"><b class="num">${m.done}<small>/${m.target}</small></b><span>Visits today</span></div>
      <div class="tile"><b class="num">${t.week.onboarded}<small>/${t.targets.onboardPerWeek}</small></b><span>Partners this week</span></div>
      <div class="tile"><b class="num">${g.points.today}</b><span>Points today</span></div>
    </div>
    <div class="mission">
      <div class="mission-top"><span>${m.complete ? '<b>Target done.</b> Every extra visit still earns points.' : `<b>${left} more</b> to finish today and earn +${m.bonus}`}</span></div>
      <div class="bar ${m.complete ? 'done' : ''}" role="progressbar" aria-valuemin="0" aria-valuemax="${m.target}" aria-valuenow="${m.done}"><i style="width:${pct}%"></i></div>
    </div>
  </header>
  <main>
    ${S.offline ? `<div class="note-line">${I.warn}<span>No internet. Showing your last saved list.</span><button data-act="refresh">Retry</button></div>` : ''}
    ${q.length ? `<div class="note-line">${I.load}<span>${q.length} visit${q.length > 1 ? 's' : ''} saved on this phone, waiting for internet.</span></div>` : ''}
    ${next ? `
    <div class="sec-title">Next stop <span>${t.stops.length} left on your list</span></div>
    <section class="next">
      <div class="next-top"><div class="pin num">${next.seq}</div><div>
        <h2>${esc(next.name)}</h2>
        <div class="where">${esc([next.area, farText(metres(S.pos, next))].filter(Boolean).join(', '))}</div>
        <div class="tags">${next.revisitDue ? '<span class="tag due">Revisit due today</span>' : ''}${next.lastVisit ? `<span class="tag">Last visit: ${esc(OUT_LABEL[next.lastVisit.outcome] || '')}</span>` : '<span class="tag">First visit</span>'}</div>
      </div></div>
      <div class="next-actions">
        ${next.directions ? `<a class="btn ghost" href="${esc(next.directions)}" target="_blank" rel="noopener" aria-label="Directions to ${esc(next.name)}">${I.nav}</a>` : `<span class="btn ghost" aria-disabled="true" style="opacity:.35">${I.nav}</span>`}
        ${next.phones?.[0] ? `<a class="btn ghost" href="tel:${esc(next.phones[0])}" aria-label="Call ${esc(next.name)}">${I.phone}</a>` : `<span class="btn ghost" aria-disabled="true" style="opacity:.35">${I.phone}</span>`}
        <button class="btn primary" data-act="checkin" data-stop="${esc(next.stopId)}">${I.pin}Check in</button>
      </div>
    </section>` : `
    <section class="card empty" style="margin-top:14px"><h2>${t.done.length ? 'List finished' : 'No clinics on your list yet'}</h2><p>${t.done.length ? 'Good work. New clinics arrive tomorrow morning.' : 'Your manager is setting up your area. Check again in a little while.'}</p></section>`}
    ${rest.length ? `<div class="sec-title">Then, in this order</div><ol class="route">${rest.map((s) => `
      <li><button class="stop" data-act="checkin" data-stop="${esc(s.stopId)}">
        <span class="n num">${s.seq}</span>
        <span><span class="t">${esc(s.name)}</span><div class="s">${esc([s.area, s.revisitDue ? 'Revisit due' : ''].filter(Boolean).join(', '))}</div></span>
        <span class="go">${I.chev}</span></button></li>`).join('')}</ol>` : ''}
    ${t.done.length ? `<div class="sec-title">Done today</div><ol class="route">${t.done.map((d) => `
      <li><div class="stop done ${d.flagged ? 'flag' : ''}"><span class="n">${d.flagged ? I.warn : I.check}</span>
        <span><span class="t">${esc(d.name || 'Clinic')}</span><div class="s"><span class="chip ${esc(d.outcome)}">${esc(OUT_LABEL[d.outcome] || d.outcome)}</span>${d.flagged ? ' <span class="chip">Location to be checked</span>' : ''}</div></span>
        <span class="chip pts num">+${d.points ?? 0}</span></div></li>`).join('')}</ol>` : ''}
  </main>`;
}

function viewRanks() {
  const g = S.today?.game, r = S.ranks;
  const lv = g?.level;
  const lvPct = lv?.next ? Math.max(4, Math.min(100, Math.round(100 * lv.points / lv.next.at))) : 100;
  return `
  <div class="plain-head"><h1>Ranks</h1><p>This week, Pune field team</p></div>
  <main>
    ${lv ? `<section class="level"><div class="lv">${esc(lv.name)}</div><div class="sub num">${lv.points} points${lv.next ? `, ${lv.next.left} to ${esc(lv.next.name)}` : ''}</div><div class="bar"><i style="width:${lvPct}%"></i></div></section>` : ''}
    <div class="sec-title">Leaderboard <span>resets Monday</span></div>
    ${r ? `<ol class="board">${r.board.map((x) => `<li class="${x.me ? 'me' : ''}"><span class="rk num">${x.rank}</span><span class="nm">${esc(x.name || 'Rep')}${x.me ? ' (you)' : ''}<small>${esc(x.level)}${x.streak ? `, ${x.streak}-day streak` : ''}</small></span><span class="pt num">${x.points}</span></li>`).join('')}</ol>` : '<div class="sk" style="height:180px"></div>'}
    ${g ? `<div class="sec-title">Badges <span>${g.badges.filter((b) => b.earned).length} of ${g.badges.length}</span></div>
    <div class="badges">${g.badges.map((b) => `<div class="badge ${b.earned ? 'earned' : ''}"><i>${I.star}</i><div><b>${esc(b.label)}</b><small>${esc(b.hint)}</small></div></div>`).join('')}</div>` : ''}
    <div class="sec-title">How points work</div>
    <section class="card rules">
      <div><span>Check in at the clinic</span><b>10</b></div>
      <div><span>Met the physio</span><b>+5</b></div>
      <div><span>Physio is interested</span><b>+15</b></div>
      <div><span>Partner onboarded</span><b>+60</b></div>
      <div><span>A useful note</span><b>+2</b></div>
      <div><span>Daily target finished</span><b>+25</b></div>
      <div><span>Check-in away from the clinic</span><b>2 only</b></div>
    </section>
  </main>`;
}

function viewPitch() {
  return `
  <div class="plain-head"><h1>Pitch</h1><p>What to say at the clinic</p></div>
  <main>
    <section class="card"><p class="pitch-lead">${esc(PITCH.lead)}</p></section>
    ${inviteCard()}
    <div class="sec-title">What the physio gets</div>
    <ul class="points">${PITCH.points.map(([a, b]) => `<li><b>${esc(a)}</b><span>${esc(b)}</span></li>`).join('')}</ul>
    <section class="card" style="margin-top:12px;background:var(--sun-soft)"><b>${esc(PITCH.ask)}</b></section>
    <div class="sec-title">When they say</div>
    ${PITCH.faqs.map(([a, b]) => `<details><summary>${esc(a)}</summary><p>${esc(b)}</p></details>`).join('')}
    <button class="btn light wide" style="margin-top:22px" data-act="signout">Sign out</button>
  </main>`;
}

// Invite: the rep's own app link and sign-up code, shared one doctor at a time on WhatsApp.
function inviteCard() {
  const v = S.invite;
  if (!v) return '<div class="sk" style="height:150px;margin-top:12px"></div>';
  return `<section class="card invite" style="margin-top:12px">
    <div class="invite-top"><div><div class="s">Your sign-up code</div><div class="code num">${esc(v.code)}</div></div>
      <div class="opens"><b class="num">${v.opens.total}</b><span>link opens</span></div></div>
    <a class="btn wa wide" href="${esc(v.whatsapp)}" target="_blank" rel="noopener">${I.talk}Share app on WhatsApp</a>
    <button class="btn light wide" data-act="copylink">Copy link</button>
  </section>`;
}
const waFor = (phone) => S.invite ? `https://wa.me/${String(phone || '').replace(/\D/g, '')}?text=${encodeURIComponent(S.invite.message)}` : null;
async function loadInvite() { try { S.invite = await api('/rep/invite'); if (S.tab === 'pitch') render(); } catch { /* shown as loading; retried on next open */ } }

function viewMap() { return '<div id="map" class="view"></div><div id="map-card"></div>'; }

let leaflet = null, mapObj = null;
async function mountMap() {
  const stops = (S.today?.stops || []).filter((s) => s.lat != null);
  const el = $('#map'); if (!el) return;
  if (!leaflet) {
    await new Promise((ok, bad) => {
      const l = document.createElement('link'); l.rel = 'stylesheet'; l.href = 'https://cdnjs.cloudflare.com/ajax/libs/leaflet/1.9.4/leaflet.min.css'; document.head.append(l);
      const s = document.createElement('script'); s.src = 'https://cdnjs.cloudflare.com/ajax/libs/leaflet/1.9.4/leaflet.min.js'; s.onload = ok; s.onerror = bad; document.head.append(s);
    }).catch(() => null);
    leaflet = window.L;
  }
  if (!leaflet || !$('#map')) { el.innerHTML = '<div class="empty"><h2>Map could not load</h2><p>Check your internet and open this tab again.</p></div>'; return; }
  const L = leaflet;
  mapObj = L.map(el, { zoomControl: false, attributionControl: true });
  L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', { maxZoom: 19, attribution: '&copy; OpenStreetMap' }).addTo(mapObj);
  const pts = [];
  stops.forEach((s, i) => {
    const icon = L.divIcon({ className: '', html: `<div class="map-pin ${i === 0 ? 'next' : ''}"><b>${s.seq}</b></div>`, iconSize: [34, 34], iconAnchor: [17, 34] });
    L.marker([s.lat, s.lng], { icon }).addTo(mapObj).on('click', () => showMapCard(s));
    pts.push([s.lat, s.lng]);
  });
  if (pts.length > 1) L.polyline(pts, { color: '#1A1A2E', weight: 3, opacity: .55, dashArray: '2 8' }).addTo(mapObj);
  if (S.pos) { L.circleMarker([S.pos.lat, S.pos.lng], { radius: 8, color: '#fff', weight: 3, fillColor: '#2F6BFF', fillOpacity: 1 }).addTo(mapObj); pts.push([S.pos.lat, S.pos.lng]); }
  if (pts.length) mapObj.fitBounds(pts, { padding: [40, 120], maxZoom: 16 }); else mapObj.setView([18.5204, 73.8567], 12);
  if (stops[0]) showMapCard(stops[0]);
}
function showMapCard(s) {
  const el = $('#map-card'); if (!el) return;
  el.innerHTML = `<div class="card map-card"><div><div class="t">${s.seq}. ${esc(s.name)}</div><div class="s">${esc([s.area, farText(metres(S.pos, s))].filter(Boolean).join(', '))}</div></div><button class="btn primary" data-act="checkin" data-stop="${esc(s.stopId)}">Check in</button></div>`;
}

const TABS = [['today', 'Today', I.home], ['map', 'Map', I.map], ['ranks', 'Ranks', I.trophy], ['pitch', 'Pitch', I.talk]];
function render() {
  if (mapObj) { mapObj.remove(); mapObj = null; }
  const body = { today: viewToday, map: viewMap, ranks: viewRanks, pitch: viewPitch }[S.tab]();
  $('#app').innerHTML = `<div class="view">${body}</div>
    <nav class="nav" aria-label="Sections">${TABS.map(([id, label, icon]) => `<button data-tab="${id}" ${S.tab === id ? 'aria-current="page"' : ''}>${icon}<span>${label}</span></button>`).join('')}</nav>`;
  if (S.tab === 'map') mountMap();
}

// ---------- check-in sheet ----------
let visit = null;
function openCheckin(stopId) {
  const stop = S.today.stops.find((s) => s.stopId === stopId); if (!stop) return;
  visit = { stop, outcome: null, note: '', revisitOn: '', fix: null, gps: 'finding', saving: false, err: '' };
  drawSheet(); requestAnimationFrame(() => $('#sheet-root').classList.add('open'));
  findFix();
}
async function findFix() {
  visit.gps = 'finding'; drawGps();
  const fix = await locate(); if (!visit) return;
  visit.fix = fix; if (fix) S.pos = fix;
  const d = metres(fix, visit.stop);
  visit.gps = !fix ? 'none' : d == null ? 'noclinic' : d <= 200 && !(fix.accuracy > 200) ? 'ok' : d > 200 ? 'far' : 'weak';
  visit.dist = d; drawGps();
}
function gpsHtml() {
  const v = visit, again = '<button data-act="regps">Try again</button>';
  if (v.gps === 'finding') return `<div class="gps">${I.load}<div>Finding your location…</div></div>`;
  if (v.gps === 'ok') return `<div class="gps ok">${I.pin}<div>You're at the clinic<small>${v.dist} m from the pin</small></div></div>`;
  if (v.gps === 'far') return `<div class="gps warn">${I.warn}<div>You're ${farText(v.dist).replace(' away', '')} from this clinic<small>You can still save. It will be checked and earns fewer points.</small></div>${again}</div>`;
  if (v.gps === 'weak') return `<div class="gps warn">${I.warn}<div>Weak GPS signal<small>Step outside or near a window for full points.</small></div>${again}</div>`;
  if (v.gps === 'noclinic') return `<div class="gps">${I.pin}<div>Location recorded<small>This clinic has no map pin yet.</small></div></div>`;
  return `<div class="gps warn">${I.warn}<div>Location is off<small>Turn on location for this site to earn full points.</small></div>${again}</div>`;
}
function drawGps() { const el = $('#gps'); if (el && visit) el.innerHTML = gpsHtml(); }
function isoDay(addDays) { const d = new Date(Date.now() + addDays * 86400000); return new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 10); }
function drawSheet() {
  const v = visit, s = v.stop;
  const ob = (id, cls = '') => `<button class="${cls}" data-out="${id}" aria-pressed="${v.outcome === id}"><span><b>${OUT[id][0]}</b><br><small>${OUT[id][1]}</small></span>${cls ? `<span class="chip pts">+60</span>` : ''}</button>`;
  $('#sheet-root').innerHTML = `<div class="scrim" data-act="close"></div>
  <section class="sheet" role="dialog" aria-modal="true" aria-label="Check in at ${esc(s.name)}">
    <div class="grab"></div><button class="x" data-act="close" aria-label="Close">${I.x}</button>
    <h2>${esc(s.name)}</h2><div class="where">${esc(s.address || s.area || '')}</div>
    <div id="gps">${gpsHtml()}</div>
    <div class="q">How did it go?</div>
    <div class="outcomes">${ob('met')}${ob('interested')}${ob('not_met')}${ob('revisit')}${ob('onboarded', 'big')}</div>
    <div id="more"></div>
    <div class="err" id="err"></div>
    <button class="btn dark wide save" data-act="save" disabled>Save visit</button>
  </section>`;
}
function drawMore() {
  const v = visit;
  $('#more').innerHTML = `
    ${v.outcome === 'revisit' ? `<label class="field"><span>Come back on</span><input type="date" id="revisit" min="${isoDay(0)}" value="${esc(v.revisitOn)}"></label>
      <div class="quick"><button data-day="1">Tomorrow</button><button data-day="3">In 3 days</button><button data-day="7">Next week</button></div>` : ''}
    <label class="field"><span>Note for the team (optional)</span><textarea id="note" rows="2" maxlength="500" placeholder="Who you met, what they asked">${esc(v.note)}</textarea></label>`;
  $('.sheet .save').disabled = false;
}
function closeSheet() {
  $('#sheet-root').classList.remove('open'); visit = null;
  setTimeout(() => { if (!visit) $('#sheet-root').innerHTML = ''; }, 320);
}
async function saveVisit() {
  const v = visit; if (!v || v.saving || !v.outcome) return;
  v.note = $('#note')?.value || ''; v.revisitOn = $('#revisit')?.value || '';
  if (v.outcome === 'revisit' && !v.revisitOn) { $('#err').textContent = ERR.invalid_revisitOn; return; }
  v.saving = true; const btn = $('.sheet .save'); btn.disabled = true; btn.innerHTML = I.load + 'Saving…'; $('#err').textContent = '';
  const body = { stopId: v.stop.stopId, outcome: v.outcome, note: v.note, revisitOn: v.revisitOn || undefined, fix: v.fix || undefined };
  try {
    const r = await api('/rep/visit', body);
    showReward(r, v);
    loadToday({ quiet: true }); S.ranks = null;
  } catch (e) {
    if (!e.status) { // no network: keep it on the phone and send later
      store.set('queue', [...queue(), body]);
      S.today.stops = S.today.stops.filter((s) => s.stopId !== v.stop.stopId); store.set('today', S.today);
      closeSheet(); render(); toast('Saved on this phone. It will send when you are online.');
      return;
    }
    v.saving = false; btn.disabled = false; btn.textContent = 'Save visit'; $('#err').textContent = errText(e);
  }
}
function showReward(r, v) {
  const m = r.game.mission, left = Math.max(0, m.target - m.done);
  const won = [
    r.levelUp ? `<div class="lvl">Level up: you are now ${esc(r.levelUp)}</div>` : '',
    r.missionJustDone ? `<div>Daily target finished, +${m.bonus} bonus</div>` : '',
    ...(r.newBadges || []).map((b) => `<div>New badge: ${esc(b)}</div>`),
  ].join('');
  $('.sheet').innerHTML = `<div class="grab"></div>
    <div class="reward">
      <div class="burst">${v.outcome === 'onboarded' ? I.star : I.check}</div>
      <div class="pts num">+${r.earned}</div>
      <p>${v.outcome === 'onboarded' ? 'New partner onboarded. Great work.' : r.flagged ? 'Visit saved. Location will be checked.' : 'Visit saved.'}</p>
      ${won ? `<div class="won">${won}</div>` : ''}
      <p style="margin-top:16px">${m.complete ? `${m.done} visits today` : `${m.done} of ${m.target} today, ${left} to go`}</p>
    </div>
    ${S.invite && ['met', 'interested', 'onboarded'].includes(v.outcome) ? `<a class="btn wa wide" style="margin-top:14px" href="${esc(waFor(v.stop.phones?.[0]))}" target="_blank" rel="noopener">${I.talk}Send them the app link</a>` : ''}
    <button class="btn dark wide save" data-act="close">Next clinic</button>`;
  if (navigator.vibrate) navigator.vibrate(v.outcome === 'onboarded' ? [40, 60, 40, 60, 120] : 40);
}

// ---------- events ----------
document.addEventListener('click', (e) => {
  const t = e.target.closest('[data-tab],[data-act],[data-out],[data-day]'); if (!t) return;
  if (t.dataset.tab) {
    S.tab = t.dataset.tab; render(); window.scrollTo(0, 0);
    if (S.tab === 'pitch' && !S.invite) loadInvite();
    if (S.tab === 'ranks' && !S.ranks) api('/rep/ranks').then((r) => { S.ranks = r; if (S.tab === 'ranks') render(); }).catch(() => toast('Could not load the leaderboard.'));
    return;
  }
  if (t.dataset.out && visit) {
    visit.outcome = t.dataset.out; visit.note = $('#note')?.value || visit.note;
    document.querySelectorAll('[data-out]').forEach((b) => b.setAttribute('aria-pressed', b.dataset.out === visit.outcome));
    drawMore(); return;
  }
  if (t.dataset.day && visit) { visit.revisitOn = isoDay(Number(t.dataset.day)); $('#revisit').value = visit.revisitOn; return; }
  const a = t.dataset.act;
  if (a === 'checkin') openCheckin(t.dataset.stop);
  else if (a === 'close') closeSheet();
  else if (a === 'regps') findFix();
  else if (a === 'save') saveVisit();
  else if (a === 'refresh') loadToday({ quiet: true });
  else if (a === 'signout') signOut();
  else if (a === 'copylink' && S.invite) navigator.clipboard.writeText(S.invite.link).then(() => toast('Link copied'), () => toast(S.invite.link));
});
document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && visit) closeSheet(); });
document.addEventListener('visibilitychange', () => { if (!document.hidden && S.me && Date.now() - (S.loadedAt || 0) > 120000) { S.loadedAt = Date.now(); loadToday({ quiet: true }); flushQueue(); } });

// ---------- sign-in (SMS code through Firebase) ----------
let fb = null, signOut = () => { location.search = ''; };
const loadScript = (src) => new Promise((ok, bad) => { const s = document.createElement('script'); s.src = src; s.onload = ok; s.onerror = bad; document.head.append(s); });

function viewSignin(step, phone = '', err = '') {
  $('#app').innerHTML = `<div class="signin view">
    <img class="mark" src="/icon.svg" alt="">
    <h1>Frido Care Field</h1>
    <p>${step === 'code' ? `Enter the 6-digit code sent to +91 ${esc(phone)}.` : 'Sign in with your mobile number to see today\'s clinics.'}</p>
    <form id="f" novalidate>
      ${step === 'code'
        ? `<div class="phone-in"><input id="code" inputmode="numeric" autocomplete="one-time-code" maxlength="6" placeholder="••••••" aria-label="6-digit code" autofocus></div>`
        : `<div class="phone-in"><span>+91</span><input id="ph" type="tel" inputmode="numeric" autocomplete="tel-national" maxlength="10" placeholder="98765 43210" aria-label="Mobile number" value="${esc(phone)}" autofocus></div>`}
      <div class="err" id="err">${esc(err)}</div>
      <button class="btn dark wide" id="go">${step === 'code' ? 'Sign in' : 'Send code'}</button>
      ${step === 'code' ? '<button type="button" class="alt" id="back">Use a different number</button>' : ''}
    </form></div>`;
}
async function startAuth() {
  try {
    await loadScript('/__/firebase/10.14.1/firebase-app-compat.js');
    await loadScript('/__/firebase/10.14.1/firebase-auth-compat.js');
    await loadScript('/__/firebase/init.js');
  } catch { viewSignin('phone', '', 'Sign-in could not load. Check your internet and reload.'); return; }
  fb = window.firebase.auth();
  getToken = () => fb.currentUser.getIdToken();
  signOut = async () => { store.del('today'); store.del('me'); store.del('queue'); await fb.signOut(); };
  fb.onAuthStateChanged(async (u) => {
    if (!u) { S.me = null; S.today = null; store.del('today'); store.del('me'); return phoneStep(); }
    try { S.me = await api('/me'); store.set('me', S.me); }
    catch (e) {
      // No network: open the last saved day for this signed-in rep. Any real refusal signs them out.
      if (!e.status && store.get('me')) { S.me = store.get('me'); S.today = store.get('today'); S.offline = true; }
      else { await fb.signOut(); return phoneStep('', errText(e)); }
    }
    S.loadedAt = Date.now(); render(); loadToday(); flushQueue(); loadInvite();
  });
}
let verifier = null;
function phoneStep(phone = '', err = '') {
  viewSignin('phone', phone, err);
  $('#f').onsubmit = async (e) => {
    e.preventDefault();
    const ph = $('#ph').value.replace(/\D/g, '').slice(-10);
    if (!/^[6-9]\d{9}$/.test(ph)) { $('#err').textContent = 'Enter your 10-digit mobile number.'; return; }
    $('#go').disabled = true; $('#go').innerHTML = I.load + 'Sending…';
    try {
      verifier = verifier || new window.firebase.auth.RecaptchaVerifier('recaptcha', { size: 'invisible' });
      const conf = await fb.signInWithPhoneNumber('+91' + ph, verifier);
      codeStep(ph, conf);
    } catch (x) {
      phoneStep(ph, x.code === 'auth/too-many-requests' ? 'Too many tries. Wait a few minutes and try again.' : 'Could not send the code. Check the number and try again.');
    }
  };
}
function codeStep(ph, conf, err = '') {
  viewSignin('code', ph, err);
  $('#back').onclick = () => phoneStep(ph);
  $('#f').onsubmit = async (e) => {
    e.preventDefault();
    const code = $('#code').value.replace(/\D/g, '');
    if (code.length !== 6) { $('#err').textContent = 'Enter the 6-digit code.'; return; }
    $('#go').disabled = true; $('#go').innerHTML = I.load + 'Checking…';
    try { await conf.confirm(code); } catch { codeStep(ph, conf, 'That code is not right. Try again.'); }
  };
}

// ---------- start ----------
if (DEMO) {
  api('/me').then((me) => { S.me = me; S.today = null; render(); loadToday(); loadInvite(); });
} else {
  startAuth(); // the saved list is only shown once Firebase confirms who is signed in
}
