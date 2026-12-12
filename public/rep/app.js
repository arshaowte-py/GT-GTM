// Frido Care Field: rep app. No framework and no build step: one module, four tabs, a full-screen 3-step visit report
// (photo proof, status, note), and bottom sheets for changing area, skipping a clinic and inviting a doctor.
// Add ?demo=1 to the address to try it with made-up clinics and no sign-in.

const DEMO = new URLSearchParams(location.search).has('demo');
const $ = (s, el = document) => el.querySelector(s);
const esc = (v) => String(v ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const store = {
  get(k) { try { return JSON.parse(localStorage.getItem('gt:' + k)); } catch { return null; } },
  set(k, v) { try { localStorage.setItem('gt:' + k, JSON.stringify(v)); return true; } catch { return false; /* storage full or blocked */ } },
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
  wa: '<svg viewBox="0 0 24 24" fill="currentColor"><path d="M7.25 18.49l.73.43A7.96 7.96 0 0 0 12 20a8 8 0 1 0-8-8c0 1.44.38 2.81 1.08 4.02l.43.73-.66 2.4 2.4-.66zM2 22l1.36-4.97A9.96 9.96 0 0 1 2 12C2 6.48 6.48 2 12 2s10 4.48 10 10-4.48 10-10 10a9.96 9.96 0 0 1-5.03-1.36L2 22z"/></svg>',
  back: '<svg viewBox="0 0 24 24" fill="currentColor"><path d="M7.83 11H20v2H7.83l5.36 5.36-1.41 1.42L4 12l7.78-7.78 1.41 1.42L7.83 11z"/></svg>',
  cam: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M4 8h3l2-3h6l2 3h3a1 1 0 0 1 1 1v10a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1V9a1 1 0 0 1 1-1z"/><circle cx="12" cy="13.500" r="3.500"/></svg>',
  plus: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.500" stroke-linecap="round"><path d="M12 5v14M5 12h14"/></svg>',
  star: '<svg viewBox="0 0 24 24" fill="currentColor"><path d="M12 3l2.700 5.600 6.100.900-4.400 4.300 1 6.100L12 17l-5.400 2.900 1-6.100L3.200 9.500l6.100-.900z"/></svg>',
  user: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="8" r="4"/><path d="M4 21a8 8 0 0 1 16 0"/></svg>',
  clock: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/></svg>',
  minus: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><circle cx="12" cy="12" r="9"/><path d="M8 12h8"/></svg>',
  note: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M5 4h14v16H5z"/><path d="M9 9h6M9 13h6M9 17h3"/></svg>',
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
const S = { tab: 'today', me: null, invite: null, today: null, ranks: null, pos: null, loading: false, offline: false, pick: null };
// Used when /me is from an older server.
const TAGS = [['brochure', 'Brochure shared'], ['code', 'Onboarding code shared'], ['owner', 'Met the owner'], ['callback', 'Wants a call back'], ['competitor', 'Uses another brand'], ['price', 'Asked about price']];
const SKIPS = [['closed_now', 'Closed right now'], ['closed_for_good', 'Shut down or moved'], ['not_found', 'Could not find it'], ['not_a_clinic', 'Not a physio clinic'], ['no_time', 'Ran out of time'], ['other', 'Other']];
const tagList = () => (S.me?.tags || TAGS.map(([id, label]) => ({ id, label })));
const skipList = () => (S.me?.skipReasons || SKIPS.map(([id, label]) => ({ id, label })));
const SUMMARY_MIN = 10;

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
  invalid_photo: 'Take a photo at the clinic first.',
  invalid_photo_size: 'The photo did not come through. Take it again.',
  invalid_summary: `Write a short summary (at least ${10} letters).`,
  invalid_areas: 'Pick 1 to 4 areas.',
  invalid_not_your_area: 'That area is not in your patch any more. Pull down to refresh.',
  invalid_note: 'Say why in a few words.',
  invalid_position: 'Turn on location to find clinics near you.',
  day_not_started: 'Start your day first.',
  not_on_plan: 'This clinic is not on today\'s list any more.',
};
const errText = (e) => ERR[e.message] || (navigator.onLine ? 'Something went wrong. Try again.' : 'No internet.');

// ---------- location ----------
function locate({ timeout = 15000, maximumAge = 0 } = {}) {
  return new Promise((resolve) => {
    if (DEMO) return setTimeout(() => { fixResult(true); resolve({ lat: 18.5594, lng: 73.7868, accuracy: 18, at: Date.now() }); }, 700);
    if (!navigator.geolocation) { fixResult(false); return resolve(null); }
    navigator.geolocation.getCurrentPosition(
      (p) => { fixResult(true); resolve({ lat: p.coords.latitude, lng: p.coords.longitude, accuracy: p.coords.accuracy, at: Date.now() }); },
      () => { fixResult(false); resolve(null); }, { enableHighAccuracy: true, timeout, maximumAge });
  });
}

// ---------- location pill + app heartbeat ----------
// The pill tells the rep, at a glance, whether the phone shares location with the app: green on, red off, grey not
// asked yet. It reads the browser's permission and the result of the last location fix (a "granted" permission with
// location switched off on the phone still fails, so it shows red). The heartbeat tells admins who has the app open
// and the same on/off state. It never sends a position.
const APP_VERSION = '2.1';
let perm = null, lastFix = null; // perm: 'granted' | 'denied' | 'prompt' | null (no Permissions API)
function locNow() {
  if (perm === 'denied') return 'off';
  if (perm === 'granted') return lastFix === false ? 'off' : 'on';
  if (perm === 'prompt') return lastFix === true ? 'on' : 'ask';
  return lastFix === true ? 'on' : lastFix === false ? 'off' : 'ask';
}
function fixResult(ok) { const was = locNow(); lastFix = ok; locChanged(was); }
function locChanged(was) {
  const now = locNow(); if (now === was) return;
  document.querySelectorAll('.locpill').forEach((el) => { el.outerHTML = locPill(); });
  ping('loc');
}
async function watchPerm() {
  try {
    const st = await navigator.permissions.query({ name: 'geolocation' });
    const was = locNow(); perm = st.state; locChanged(was);
    st.onchange = () => { const w = locNow(); perm = st.state; if (st.state === 'granted') lastFix = null; locChanged(w); if (st.state === 'granted') locate({ timeout: 8000, maximumAge: 60000 }); };
  } catch { /* Safari before 16: the last fix decides */ }
}
const LOC_TEXT = { on: 'Location on', off: 'Location off', ask: 'Share location' };
function locPill() {
  const st = locNow();
  return `<button class="locpill ${st}" data-act="locinfo" aria-label="${LOC_TEXT[st]}. Tap for details"><i></i>${LOC_TEXT[st]}</button>`;
}
function openLocInfo() {
  const st = locNow();
  if (st === 'ask') { locate({ timeout: 10000 }); return; } // the browser asks
  const ios = /iPhone|iPad|iPod/i.test(navigator.userAgent);
  const steps = ios
    ? ['Open the iPhone <b>Settings</b> → <b>Privacy &amp; Security</b> → <b>Location Services</b>, and turn it on.', 'In the same list, open <b>Safari Websites</b> (or this app) and pick <b>While Using the App</b>.', 'Come back here and tap <b>Check again</b>.']
    : ['Pull down from the top of the screen and turn on <b>Location</b>.', 'In Chrome, tap the icon left of the address, then <b>Permissions</b> → <b>Location</b> → <b>Allow</b>.', 'Come back here and tap <b>Check again</b>.'];
  const root = $('#sheet-root'), flow = root.querySelector('.flow');
  const host = flow ? document.body.appendChild(Object.assign(document.createElement('div'), { id: 'loc-root' })) : root;
  host.innerHTML = `<div class="scrim" data-act="locclose"></div>
  <section class="sheet" role="dialog" aria-modal="true" aria-label="Location">
    <div class="sheet-top"><div><h2>${st === 'on' ? 'Location is on' : 'Location is off'}</h2><p>${st === 'on' ? 'Check-ins at the clinic earn full points.' : 'Visits saved without it earn 2 points and are checked by hand.'}</p></div><button class="x" data-act="locclose" aria-label="Close">${I.x}</button></div>
    ${st === 'on' ? '' : `<ol class="steps-list">${steps.map((x) => `<li>${x}</li>`).join('')}</ol>`}
    <button class="btn ${st === 'on' ? 'light' : 'dark'} wide" data-act="${st === 'on' ? 'locclose' : 'loccheck'}">${st === 'on' ? 'Done' : 'Check again'}</button>
  </section>`;
  host.classList.add('locsheet'); requestAnimationFrame(() => host.classList.add('open'));
}
function closeLocInfo() {
  const host = $('#loc-root') || $('#sheet-root');
  if (host.id === 'loc-root') { host.remove(); return; }
  if (host.classList.contains('locsheet')) { host.classList.remove('open', 'locsheet'); setTimeout(() => { if (!sheetMode) host.innerHTML = ''; }, 320); }
}
async function checkLoc() {
  const btn = $('[data-act="loccheck"]'); if (btn) { btn.disabled = true; btn.innerHTML = I.load + 'Checking…'; }
  const fix = await locate({ timeout: 10000 }); if (fix) S.pos = fix;
  closeLocInfo(); toast(fix ? 'Location is on' : 'Location is still off');
}
let pingTimer = null;
function ping(ev) {
  if (DEMO || !S.me) return;
  api('/rep/ping', { ev, loc: locNow(), version: APP_VERSION, standalone: matchMedia('(display-mode: standalone)').matches || navigator.standalone === true }).catch(() => { /* offline: the next one counts */ });
}
function startPings() {
  watchPerm(); ping('open');
  clearInterval(pingTimer); pingTimer = setInterval(() => { if (!document.hidden) ping('tick'); }, 5 * 60 * 1000);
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
// First name for the greeting, skipping titles: "Dr. Asha Rao" -> "Asha".
const TITLES = /^(dr|mr|mrs|ms|miss|shri|smt|sri|kum)\.?$/i;
function firstName(name) { return String(name || '').trim().split(/\s+/).find((w) => w && !TITLES.test(w)) || 'there'; }
const streakChip = (g) => `<div class="streak ${g.streak ? '' : 'cold'}" title="Days in a row you hit your visit target">${I.flame}<span class="num">${g.streak} day${g.streak === 1 ? '' : 's'}</span></div>`;
const plural = (n, w) => `${n} ${w}${n === 1 ? '' : 's'}`;

function viewToday() {
  const t = S.today, me = S.me || {};
  if (S.fatal) return `<div class="title"><h1>Can't open your day</h1></div><main><p class="lead">${esc(S.fatal)}</p></main>`;
  if (!t) return `<div class="head"><div class="sk" style="height:56px;width:60%"></div><div class="sk" style="height:84px;margin-top:18px"></div></div><main><div class="sk" style="height:220px;margin-top:24px"></div><div class="sk" style="height:128px;margin-top:14px"></div></main>`;
  const g = t.game, m = g.mission, pct = Math.min(100, Math.round(100 * m.done / m.target));
  const q = queue(), name = esc(firstName(me.name));
  const notes = `${S.offline ? `<div class="note-line">${I.warn}<span>No internet. Showing your last saved list.</span><button data-act="refresh">Retry</button></div>` : ''}
    ${q.length ? `<div class="note-line">${I.load}<span>${plural(q.length, 'visit')} saved on this phone, waiting for internet.</span></div>` : ''}`;
  // Before the day starts: only the area picker and one button.
  if (!t.plan && !S.pick) S.pick = defaultPick(t);
  if (!t.plan) return `
  <header class="head short">
    <div class="head-row"><div><div class="hello">Hi, ${name}</div><h1>Plan your day</h1></div><div class="head-side">${streakChip(g)}${locPill()}</div></div>
  </header>
  <main>${notes}
    <div class="label">Pick up to 4 areas<b id="pickn">${S.pick.size} picked</b></div>
    ${areaPicker(t)}
    ${doneLists(t)}
  </main>
  ${t.suggest?.length ? `<div class="dock"><button class="btn primary wide" data-act="start" ${S.pick.size ? '' : 'disabled'}>Start my day<span id="picksum">${pickSum(t)}</span></button></div>` : ''}`;
  const left = Math.max(0, m.target - m.done);
  const next = t.stops[0], rest = t.stops.slice(1);
  return `
  <header class="head">
    <div class="head-row"><div><div class="hello">Hi, ${name}</div><h1>${greeting()}</h1></div><div class="head-side">${streakChip(g)}${locPill()}</div></div>
    <div class="stats">
      <div class="stat"><b class="num">${m.done}<small>/${m.target}</small></b><span>Visits today</span></div>
      <div class="stat"><b class="num">${t.week.onboarded}<small>/${t.targets.onboardPerWeek}</small></b><span>Partners this week</span></div>
      <div class="stat"><b class="num">${g.points.today}</b><span>Points today</span></div>
    </div>
    <div class="target">
      <div class="bar ${m.complete ? 'done' : ''}" role="progressbar" aria-label="Visits today" aria-valuemin="0" aria-valuemax="${m.target}" aria-valuenow="${m.done}"><i style="width:${pct}%"></i></div>
      <p>${m.complete ? 'Target done. Extra visits still earn points.' : `${plural(left, 'more visit')} to earn +${m.bonus}`}</p>
    </div>
  </header>
  <main>${notes}
    ${planBody(t, next, rest)}
    <div class="label">Share the app</div>
    <div class="list"><button class="row invite" data-act="invite"><span class="n">${I.wa}</span><span class="tx"><span class="t">Invite a doctor</span><span class="s">Send the app and your code on WhatsApp</span></span><span class="go">${I.chev}</span></button></div>
    ${doneLists(t)}
  </main>`;
}
function doneLists(t) {
  return `${t.done.length ? `<div class="label">Done today<b>${t.done.length}</b></div><div class="list">${t.done.map((d) => `
      <div class="row done ${d.flagged ? 'flag' : ''}"><span class="n">${d.flagged ? I.warn : I.check}</span>
        <span class="tx"><span class="t">${esc(d.name || 'Clinic')}</span><span class="s">${esc(OUT_LABEL[d.outcome] || d.outcome)}${d.flagged ? '  ·  Location to be checked' : ''}</span></span>
        <span class="pts num">+${d.points ?? 0}</span></div>`).join('')}</div>` : ''}
    ${t.skipped?.length ? `<div class="label">Skipped<b>${t.skipped.length}</b></div><div class="list">${t.skipped.map((d) => `
      <div class="row skip"><span class="n">${I.minus}</span>
        <span class="tx"><span class="t">${esc(d.name || 'Clinic')}</span><span class="s">${esc(skipList().find((r) => r.id === d.reason)?.label || '')}</span></span></div>`).join('')}</div>` : ''}`;
}

// ---------- the day plan ----------
// Default pick: the best-suggested localities until they hold a full day (target plus spares), at most 2.
function defaultPick(t) {
  // The weekly beat calendar comes first: the localities the manager set for this weekday.
  const cal = (t.calendar?.areas || []).filter((a) => (t.suggest || []).some((x) => x.area === a));
  if (cal.length) return new Set(cal);
  const need = (t.targets?.visitsPerDay || 15) + 3, pick = [];
  let n = 0;
  for (const a of t.suggest || []) { if (!a.open || pick.length >= 2 || n >= need) break; pick.push(a.area); n += a.open; }
  return new Set(pick);
}
// "  ·  14 clinics" on the start button: open clinics in the picked areas, capped at a full day.
function pickSum(t) {
  const n = (t.suggest || []).filter((a) => S.pick?.has(a.area)).reduce((x, a) => x + a.open, 0);
  return S.pick?.size && n ? `  ·  ${plural(Math.min(n, (t.targets?.visitsPerDay || 15) + 3), 'clinic')}` : '';
}
function areaPicker(t) {
  if (!S.pick) S.pick = t.plan ? new Set(t.plan.areas) : defaultPick(t);
  const rows = t.suggest || [];
  if (!rows.length) return `<div class="empty"><h2>No areas yet</h2><p>Ask your manager to add your localities.</p></div>`;
  return `<div class="areas">${rows.map((a) => `<button class="area" data-area="${esc(a.area)}" aria-pressed="${S.pick.has(a.area)}">
      <span><b>${esc(a.area)}</b><small>${a.open ? plural(a.open, 'clinic') : 'All covered'}${a.due ? `  ·  ${plural(a.due, 'revisit')}` : ''}${a.km != null ? `  ·  ${a.km} km` : ''}</small></span><i class="box">${I.check}</i></button>`).join('')}</div>`;
}
function planBody(t, next, rest) {
  const p = t.plan;
  const head = `<div class="planline">${I.pin}<span><b>${esc(p.areas.join(', '))}</b><small>${p.visited} of ${p.planned} visited${p.skipped ? `  ·  ${p.skipped} skipped` : ''}</small></span><button data-act="changearea">Change</button></div>`;
  if (!next) return `${head}
    <div class="empty" style="margin-top:16px"><h2>${p.planned ? 'List finished' : 'No clinics left here'}</h2><p>${p.planned ? 'Good work. Add clinics near you, or pick another area.' : 'Pick another area, or add clinics near you.'}</p>
      <div class="two"><button class="btn primary" data-act="more">${I.plus}Add nearby</button><button class="btn light" data-act="changearea">Change area</button></div></div>`;
  const far = metres(S.pos, next);
  const meta = [next.area, far != null ? farText(far).replace(' away', '') : '', next.revisitDue ? 'Revisit due' : next.lastVisit ? `Last: ${OUT_LABEL[next.lastVisit.outcome] || ''}` : 'First visit'].filter(Boolean).join('  ·  ');
  return `${head}
    <div class="label">Next clinic</div>
    <section class="next">
      <div class="chips"><span class="chip num">1 of ${t.stops.length}</span>${next.added ? '<span class="chip soft">Added</span>' : ''}</div>
      <h2>${esc(next.name)}</h2>
      <div class="where">${I.pin}<span>${esc(meta)}</span></div>
      <div class="next-actions">
        ${next.directions ? `<a class="sqbtn" href="${esc(next.directions)}" target="_blank" rel="noopener" aria-label="Directions to ${esc(next.name)}">${I.nav}</a>` : `<span class="sqbtn off" aria-hidden="true">${I.nav}</span>`}
        ${next.phones?.[0] ? `<a class="sqbtn" href="tel:${esc(next.phones[0])}" aria-label="Call ${esc(next.name)}">${I.phone}</a>` : `<span class="sqbtn off" aria-hidden="true">${I.phone}</span>`}
        <button class="btn primary" data-act="checkin" data-stop="${esc(next.stopId)}">${I.cam}Check in</button>
      </div>
      <button class="linkbtn" data-act="skip" data-stop="${esc(next.stopId)}">Can't visit? Skip</button>
    </section>
    ${rest.length ? `<div class="label">Up next<b>${rest.length} more</b></div><div class="list">${rest.map((s) => `
      <button class="row" data-act="checkin" data-stop="${esc(s.stopId)}">
        <span class="n num">${s.seq}</span>
        <span class="tx"><span class="t">${esc(s.name)}</span><span class="s">${esc([s.area, farText(metres(S.pos, s)).replace(' away', ''), s.revisitDue ? 'Revisit due' : '', s.added ? 'Added' : ''].filter(Boolean).join('  ·  '))}</span></span>
        <span class="go">${I.chev}</span></button>`).join('')}</div>` : ''}
    <button class="btn light wide" style="margin-top:12px" data-act="more">${I.plus}Add clinics near me</button>`;
}
async function startDay() {
  if (!S.pick?.size) return;
  const btn = $('[data-act="start"]') || $('[data-act="restart"]'); if (btn) { btn.disabled = true; btn.innerHTML = I.load + 'Building your route…'; }
  const pos = await locate({ timeout: 8000, maximumAge: 60000 }); if (pos) S.pos = pos;
  try {
    S.today = await api('/rep/start', { areas: [...S.pick], lat: pos?.lat, lng: pos?.lng }); store.set('today', S.today);
    closeSheet(); render(); toast(S.today.stops.length ? `${S.today.stops.length} clinics on your route` : 'No open clinics there. Try another area.');
  } catch (e) { toast(errText(e)); if (btn) { btn.disabled = false; btn.textContent = 'Try again'; } }
}
function openAreas() {
  S.pick = new Set(S.today.plan.areas); sheetMode = 'areas';
  $('#sheet-root').innerHTML = `<div class="scrim" data-act="close"></div>
  <section class="sheet" role="dialog" aria-modal="true" aria-label="Change area">
    <div class="sheet-top"><div><h2>Change area</h2><p>Visited and skipped clinics stay done.</p></div><button class="x" data-act="close" aria-label="Close">${I.x}</button></div>
    ${areaPicker(S.today)}
    <button class="btn dark wide" data-act="restart">Update my list<span id="picksum">${pickSum(S.today)}</span></button>
  </section>`;
  requestAnimationFrame(() => $('#sheet-root').classList.add('open'));
}
async function addNearby() {
  const btn = $('[data-act="more"]'); if (btn) { btn.disabled = true; btn.innerHTML = I.load + 'Finding clinics near you…'; }
  const pos = await locate({ timeout: 10000 }); if (pos) S.pos = pos;
  if (!pos) { toast(ERR.invalid_position); render(); return; }
  try { const r = await api('/rep/more', { lat: pos.lat, lng: pos.lng }); S.today = r; store.set('today', r); render(); toast(r.added ? `${r.added} clinic${r.added === 1 ? '' : 's'} added near you` : 'No more open clinics nearby'); }
  catch (e) { toast(errText(e)); render(); }
}

// ---------- skip a clinic ----------
let skip = null;
function openSkip(stopId) {
  const stop = S.today.stops.find((s) => s.stopId === stopId); if (!stop) return;
  closeSheetNow(); sheetMode = 'skip'; skip = { stop, reason: null, saving: false };
  $('#sheet-root').innerHTML = `<div class="scrim" data-act="close"></div>
  <section class="sheet" role="dialog" aria-modal="true" aria-label="Skip ${esc(stop.name)}">
    <div class="sheet-top"><div><h2>Skip this clinic?</h2><p>${esc(stop.name)}</p></div><button class="x" data-act="close" aria-label="Close">${I.x}</button></div>
    <div class="opts" role="group" aria-label="Why">${skipList().map((r) => `<button class="opt" data-skipr="${esc(r.id)}" aria-pressed="false"><i class="radio"></i><span>${esc(r.label)}</span></button>`).join('')}</div>
    <label class="field" id="skipnote" hidden><span>A few words</span><div class="input"><input id="sknote" maxlength="200" placeholder="What happened"></div></label>
    <div class="err" id="err"></div>
    <button class="btn dark wide save" data-act="saveskip" disabled>Skip clinic</button>
  </section>`;
  requestAnimationFrame(() => $('#sheet-root').classList.add('open'));
}
async function saveSkip() {
  const k = skip; if (!k || k.saving || !k.reason) return;
  const note = $('#sknote')?.value.trim() || '';
  if (k.reason === 'other' && note.length < 3) { $('#err').textContent = ERR.invalid_note; return; }
  k.saving = true; const btn = $('.sheet .save'); btn.disabled = true; btn.innerHTML = I.load + 'Saving…';
  try {
    const r = await api('/rep/skip', { stopId: k.stop.stopId, reason: k.reason, note });
    S.today.stops = S.today.stops.filter((s) => s.stopId !== k.stop.stopId);
    S.today.skipped = [...(S.today.skipped || []), { stopId: k.stop.stopId, name: k.stop.name, area: k.stop.area, reason: k.reason }];
    if (r.plan) S.today.plan = r.plan; store.set('today', S.today);
    closeSheet(); render(); toast('Skipped. On to the next clinic.');
  } catch (e) { k.saving = false; btn.disabled = false; btn.textContent = 'Skip clinic'; $('#err').textContent = errText(e); }
}

function viewRanks() {
  const g = S.today?.game, r = S.ranks;
  const lv = g?.level;
  const lvPct = lv?.next ? Math.max(4, Math.min(100, Math.round(100 * lv.points / lv.next.at))) : 100;
  const badgeIc = { first_onboard: I.star, hat_trick: I.trophy, perfect_day: I.check, explorer: I.map, streak_5: I.flame, closer: I.user };
  return `
  <div class="title yellow"><h1>Ranks</h1></div>
  <main>
    ${lv ? `<section class="level"><div class="r"><div><small>Your level</small><div class="lv">${esc(lv.name)}</div></div><span class="badge-ic">${I.trophy}</span></div>
      <div class="bar"><i style="width:${lvPct}%"></i></div><div class="sub num">${lv.points} points${lv.next ? `  ·  ${lv.next.left} to ${esc(lv.next.name)}` : ''}</div></section>` : ''}
    <div class="label">This week  ·  Pune team</div>
    ${r ? `<ol class="board">${r.board.map((x) => `<li class="${x.me ? 'me' : ''}"><span class="rk num">${x.rank}</span><span class="nm">${esc(x.name || 'Rep')}${x.me ? ' (you)' : ''}<small>${esc(x.level)}${x.streak ? `  ·  ${x.streak}-day streak` : ''}</small></span><span class="pt num">${x.points}</span></li>`).join('')}</ol>` : '<div class="sk" style="height:320px"></div>'}
    ${g ? `<div class="label">Badges<b>${g.badges.filter((b) => b.earned).length} of ${g.badges.length}</b></div>
    <div class="badges">${g.badges.map((b) => `<div class="badge ${b.earned ? 'earned' : ''}" title="${esc(b.hint)}"><i>${badgeIc[b.id] || I.star}</i><b>${esc(b.label)}</b><small>${esc(b.hint)}</small></div>`).join('')}</div>` : ''}
    <div class="label">How points work</div>
    <section class="card rules">
      <div><span>Visit with photo at the clinic</span><b>10</b></div>
      <div><span>Met the physio</span><b>+5</b></div>
      <div><span>Physio is interested</span><b>+15</b></div>
      <div><span>Come back later</span><b>+5</b></div>
      <div><span>Partner onboarded</span><b>+60</b></div>
      <div><span>A useful note</span><b>+2</b></div>
      <div><span>Daily target finished</span><b>+25</b></div>
      <div><span>Visit away from the clinic</span><b>2 only</b></div>
    </section>
  </main>`;
}

function viewPitch() {
  const ic = [I.note, I.user, I.star, I.check, I.trophy];
  return `
  <div class="title"><h1>Pitch</h1></div>
  <main>
    <section class="pitch-hero" style="margin-top:16px"><p>${esc(PITCH.lead)}</p>${inviteCard()}</section>
    <div class="label">What the physio gets</div>
    <div class="list points">${PITCH.points.map(([a, b], i) => `<div class="row"><span class="n">${ic[i % ic.length]}</span><span class="tx"><span class="t">${esc(a)}</span><span class="s">${esc(b)}</span></span></div>`).join('')}</div>
    <div class="ask">${esc(PITCH.ask)}</div>
    <div class="label">When they say</div>
    ${PITCH.faqs.map(([a, b]) => `<details><summary>${esc(a)}${I.chev}</summary><p>${esc(b)}</p></details>`).join('')}
    <button class="btn light wide" style="margin-top:24px" data-act="signout">Sign out</button>
  </main>`;
}

// Invite: the rep's own app link and sign-up code, shared one doctor at a time on WhatsApp.
function inviteCard() {
  return `<button class="btn dark wide" data-act="invite">${I.wa}Invite a doctor</button>`;
}
// Invite sheet, like "Refer a Product" in the Frido Care app: item card, onboarding code, doctor's mobile, Send on WhatsApp.
function openInvite(pre = {}) {
  visit = null; $('#sheet-root').classList.remove('flow-on'); const v = S.invite;
  S.inv = { audience: pre.audience || S.inv?.audience || 'solo', name: pre.name || '', phone: pre.phone || '', stopId: pre.stopId || '' };
  const f = S.inv, sent = S.sent || [];
  const chip = (n, l) => n ? `<em class="on">${l}</em>` : '';
  const body = !v ? `<div class="sk" style="height:160px;margin-top:16px"></div>`
    : !v.code ? `<div class="item"><i>${I.warn}</i><div><b>Your onboarding code is not set yet</b><span>Ask your manager to add it.</span></div></div>`
    : `<div class="codebox"><div><span>Your code</span><b class="num">${esc(v.code)}</b></div><button data-act="copycode">Copy</button></div>
      <div class="field"><span>Who is it for?</span><div class="segc" role="group"><button data-aud="solo" aria-pressed="${f.audience === 'solo'}">Individual physio</button><button data-aud="clinic" aria-pressed="${f.audience === 'clinic'}">Clinic</button></div></div>
      <label class="field"><span id="nmlabel">${f.audience === 'clinic' ? 'Clinic name' : "Doctor's name"}</span><div class="input"><input id="docname" maxlength="60" autocomplete="off" value="${esc(f.name)}" placeholder="${f.audience === 'clinic' ? 'Sunrise Physio Clinic' : 'Mehta'}"></div></label>
      <label class="field"><span>Mobile (optional)</span><div class="input pre"><em>+91</em><input id="docph" type="tel" inputmode="numeric" maxlength="10" placeholder="00000 00000" autocomplete="off" value="${esc(String(f.phone).replace(/\D/g, '').slice(-10))}"></div></label>
      <p class="hint">They get the Android link, the iPhone link, the <span id="brword">${f.audience === 'clinic' ? 'clinic' : 'physio'}</span> brochure and your code.</p>
      <button class="btn wa wide save" data-act="sendwa">${I.wa}Send on WhatsApp</button>
      ${sent.length ? `<div class="label">Sent</div><div class="sent">${sent.slice(0, 8).map((x) => `<div><span><b>${esc(x.name || (x.audience === 'clinic' ? 'Clinic' : 'Doctor'))}</b><small>${esc(new Date(x.at).toLocaleDateString('en-IN', { day: 'numeric', month: 'short' }))}</small></span><span class="st">${chip(x.clicks.play + x.clicks.ios, 'App link opened')}${chip(x.clicks.brochure, 'Brochure opened')}${x.clicks.play + x.clicks.ios + x.clicks.brochure ? '' : '<em>Not opened yet</em>'}</span></div>`).join('')}</div>` : ''}`;
  $('#sheet-root').innerHTML = `<div class="scrim" data-act="close"></div>
  <section class="sheet" role="dialog" aria-modal="true" aria-label="Invite a doctor">
    <div class="sheet-top"><div><h2>Invite a doctor</h2><p>They get the app with your code</p></div><button class="x" data-act="close" aria-label="Close">${I.x}</button></div>${body}</section>`;
  requestAnimationFrame(() => $('#sheet-root').classList.add('open'));
  if (!v) loadInvite().then(() => { if ($('.sheet[aria-label="Invite a doctor"]')) openInvite(pre); });
  else if (v.code && !S.sentLoaded) { S.sentLoaded = true; api('/rep/invites').then((r) => { S.sent = r.invites; if ($('.sheet[aria-label="Invite a doctor"]') && !$('#docname')?.value) openInvite(pre); }).catch(() => {}); }
}
async function sendWa() {
  const d = ($('#docph')?.value || '').replace(/\D/g, ''), name = $('#docname')?.value || '';
  if (d && !/^[6-9]\d{9}$/.test(d)) { toast('Check the mobile number, or leave it empty to pick a contact.'); return; }
  const btn = $('[data-act=sendwa]'); btn.disabled = true;
  const w = window.open('', '_blank'); // opened now, while the tap still counts, then pointed at WhatsApp
  try {
    const r = await api('/rep/invites', { name, audience: S.inv.audience, phone: d || undefined, ...(S.inv.stopId ? { stopId: S.inv.stopId } : {}) });
    if (w) w.location = r.whatsapp; else location.href = r.whatsapp;
    S.sentLoaded = false; closeSheet(); toast('Invite ready in WhatsApp');
  } catch (e) { if (w) w.close(); btn.disabled = false; toast(e.message === 'code_not_set' ? 'Your onboarding code is not set yet.' : errText(e)); }
}
async function loadInvite() { try { S.invite = await api('/rep/invite'); } catch { /* retried when the sheet opens */ } }

function viewMap() {
  const n = S.today?.stops?.length || 0;
  return `<div id="map" class="view"></div>${n ? `<div class="map-sum"><span>${I.map}${plural(n, 'stop')} left</span></div>` : ''}<div id="map-card"></div>`;
}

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
  if (!leaflet || !$('#map')) { el.innerHTML = '<div class="map-empty"><div class="empty"><h2>Map could not load</h2><p>Check your internet and open this tab again.</p></div></div>'; return; }
  const L = leaflet;
  mapObj = L.map(el, { zoomControl: false, attributionControl: true });
  // The site sends Referrer-Policy: same-origin, so OSM would get no Referer and block the tiles. Send the origin.
  L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', { maxZoom: 19, attribution: '&copy; OpenStreetMap', referrerPolicy: 'strict-origin-when-cross-origin' }).addTo(mapObj);
  const pts = [];
  stops.forEach((s, i) => {
    const big = i === 0, sz = big ? 44 : 34;
    const icon = L.divIcon({ className: '', html: `<div class="map-pin ${big ? 'next' : ''}"><b>${s.seq}</b></div>`, iconSize: [sz, sz], iconAnchor: [sz / 2, sz / 2] });
    L.marker([s.lat, s.lng], { icon, zIndexOffset: big ? 1000 : 0 }).addTo(mapObj).on('click', () => showMapCard(s));
    pts.push([s.lat, s.lng]);
  });
  if (pts.length > 1) L.polyline(pts, { color: '#131313', weight: 3, opacity: .6, dashArray: '2 8' }).addTo(mapObj);
  if (S.pos) {
    L.circleMarker([S.pos.lat, S.pos.lng], { radius: 22, stroke: false, fillColor: '#307FE2', fillOpacity: .15 }).addTo(mapObj);
    L.circleMarker([S.pos.lat, S.pos.lng], { radius: 8, color: '#fff', weight: 3, fillColor: '#307FE2', fillOpacity: 1 }).addTo(mapObj); pts.push([S.pos.lat, S.pos.lng]);
  }
  if (pts.length) mapObj.fitBounds(pts, { paddingTopLeft: [40, 80], paddingBottomRight: [40, 220], maxZoom: 16 }); else mapObj.setView([18.5204, 73.8567], 12);
  if (stops[0]) showMapCard(stops[0]);
  else $('#map-card').innerHTML = `<div class="map-card"><div class="t">${S.today?.plan ? 'No clinics left on your list' : 'Start your day to see your route'}</div><div class="acts"><button class="btn dark" data-tab="today">Go to Today</button></div></div>`;
}
function showMapCard(s) {
  const el = $('#map-card'); if (!el) return;
  el.innerHTML = `<div class="map-card"><div class="r"><span class="n num">${s.seq}</span><div><div class="t">${esc(s.name)}</div><div class="s">${esc([s.area, farText(metres(S.pos, s)).replace(' away', '')].filter(Boolean).join('  ·  '))}</div></div></div>
    <div class="acts">${s.directions ? `<a class="sqbtn" href="${esc(s.directions)}" target="_blank" rel="noopener" aria-label="Directions to ${esc(s.name)}">${I.nav}</a>` : ''}<button class="btn primary" data-act="checkin" data-stop="${esc(s.stopId)}">${I.cam}Check in</button></div></div>`;
}

const TABS = [['today', 'Today', I.home], ['map', 'Route', I.map], ['ranks', 'Ranks', I.trophy], ['pitch', 'Pitch', I.talk]];
function render() {
  if (mapObj) { mapObj.remove(); mapObj = null; }
  const body = { today: viewToday, map: viewMap, ranks: viewRanks, pitch: viewPitch }[S.tab]();
  $('#app').classList.toggle('mapview', S.tab === 'map');
  $('#app').innerHTML = `<div class="view">${body}</div>
    <nav class="nav" aria-label="Sections"><div class="tabs">${TABS.map(([id, label, icon]) => `<button data-tab="${id}" ${S.tab === id ? 'aria-current="page"' : ''}><i>${icon}</i><span>${label}</span></button>`).join('')}</div></nav>`;
  if (S.tab === 'map') mountMap();
}

// ---------- visit report: full screen, 3 steps (photo proof, status, note) ----------
let visit = null, sheetMode = null;
function openCheckin(stopId) {
  const stop = S.today.stops.find((s) => s.stopId === stopId); if (!stop) return;
  closeSheetNow(); sheetMode = 'visit';
  visit = { step: 1, stop, outcome: null, note: '', tags: new Set(), revisitOn: '', fix: null, gps: 'finding', photo: null, photoBusy: false, saving: false };
  drawFlow();
  findFix();
}
async function findFix() {
  visit.gps = 'finding'; drawGps();
  const fix = await locate(); if (!visit) return;
  setFix(fix);
}
function setFix(fix) {
  visit.fix = fix; if (fix) S.pos = fix;
  const d = metres(fix, visit.stop);
  visit.gps = !fix ? 'none' : d == null ? 'noclinic' : d <= 200 && !(fix.accuracy > 200) ? 'ok' : d > 200 ? 'far' : 'weak';
  visit.dist = d; drawGps();
}
function gpsHtml() {
  const v = visit, again = '<button data-act="regps">Try again</button>';
  const maps = v.fix ? `<a href="https://www.google.com/maps?q=${v.fix.lat},${v.fix.lng}" target="_blank" rel="noopener">Map</a>` : '';
  if (v.gps === 'finding') return `<div class="gps">${I.load}<div>Finding your location…</div></div>`;
  if (v.gps === 'ok') return `<div class="gps ok"><span class="dot">${I.check}</span><div>At the clinic  ·  ${v.dist} m away</div>${maps}</div>`;
  if (v.gps === 'far') return `<div class="gps warn">${I.warn}<div>${farText(v.dist).replace(' away', '')} from this clinic<small>You can still save. It is checked and earns fewer points.</small></div>${again}</div>`;
  if (v.gps === 'weak') return `<div class="gps warn">${I.warn}<div>Weak GPS signal<small>Step outside or near a window for full points.</small></div>${again}</div>`;
  if (v.gps === 'noclinic') return `<div class="gps">${I.pin}<div>Location recorded<small>This clinic has no map pin yet.</small></div>${maps}</div>`;
  return `<div class="gps warn">${I.warn}<div>Location is off<small>Turn on location to earn full points.</small></div>${again}</div>`;
}
function drawGps() { const el = $('#gps'); if (el && visit) el.innerHTML = gpsHtml(); }
function photoHtml() {
  const v = visit;
  if (v.photoBusy) return `<div class="photo-take busy">${I.load}<b>Adding location to the photo…</b></div>`;
  if (v.photo) return `<div class="photo-done"><img src="${v.photo.data}" alt="Proof photo of ${esc(v.stop.name)}"><button class="retake" data-act="photo">${I.cam}Retake</button></div>`;
  return `<button class="photo-take" data-act="photo"><span class="cam">${I.cam}</span><b>Take photo</b><small>The clinic board or front. Time and location are added.</small></button>`;
}
function drawPhoto() { const el = $('#photo'); if (el && visit) el.innerHTML = photoHtml(); checkSave(); }
function isoDay(addDays) { const d = new Date(Date.now() + addDays * 86400000); return new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 10); }
// Points shown on the status tiles. Same rules as the Ranks tab; the server decides the real number.
const OUT_PTS = { met: '+5', interested: '+15', revisit: '+5', onboarded: '+60' };
const OUT_IC = { met: I.user, interested: I.star, not_met: I.minus, revisit: I.clock, onboarded: I.check };
function stepBody() {
  const v = visit;
  if (v.step === 1) return `<h3>Take a photo at the clinic</h3>
    <div id="photo">${photoHtml()}</div>
    <div id="gps">${gpsHtml()}</div>
    <button class="linkbtn" style="margin-top:8px" data-act="skip" data-stop="${esc(v.stop.stopId)}">Can't visit? Skip this clinic</button>`;
  if (v.step === 2) {
    const tile = (id) => `<button class="out" data-out="${id}" aria-pressed="${v.outcome === id}"><span class="top"><span class="ic">${OUT_IC[id]}</span>${OUT_PTS[id] ? `<em>${OUT_PTS[id]}</em>` : ''}<span class="tick">${I.check}</span></span><b>${OUT[id][0]}</b></button>`;
    return `<h3>How did it go?</h3>
    <div class="outs" role="group" aria-label="Status">${tile('met')}${tile('interested')}${tile('not_met')}${tile('revisit')}
      <button class="out wide" data-out="onboarded" aria-pressed="${v.outcome === 'onboarded'}"><span class="ic">${I.check}</span><span class="txt"><b>${OUT.onboarded[0]}</b><small>${OUT.onboarded[1]}</small></span><em>+60</em><span class="tick">${I.check}</span></button>
    </div>
    <div id="more" class="more"></div>`;
  }
  return `<h3>Add a short note</h3>
    <div class="input notebox"><textarea id="note" rows="4" maxlength="500" placeholder="Who you met, what they said, what happens next">${esc(v.note)}</textarea></div>
    <div class="pts-hint">+2 points for a useful note</div>
    <div class="label">Tap all that apply</div>
    <div class="quick chips">${tagList().map((t) => `<button data-tag="${esc(t.id)}" aria-pressed="${v.tags.has(t.id)}">${I.check}${esc(t.label)}</button>`).join('')}</div>`;
}
function drawFlow() {
  const v = visit, s = v.stop, last = v.step === 3;
  const root = $('#sheet-root'); root.classList.add('flow-on'); root.classList.remove('open');
  root.innerHTML = `<section class="flow" role="dialog" aria-modal="true" aria-label="Report visit at ${esc(s.name)}">
    <div class="flow-top">
      ${v.step === 1 ? `<button class="x" data-act="close" aria-label="Close">${I.x}</button>` : `<button class="x" data-act="vback" aria-label="Back">${I.back}</button>`}
      <h2>Report visit</h2><span class="count num">${v.step}/3</span>
    </div>
    <div class="steps" aria-hidden="true"><i class="on"></i><i class="${v.step > 1 ? 'on' : ''}"></i><i class="${v.step > 2 ? 'on' : ''}"></i></div>
    <div class="flow-clinic"><i>${I.pin}</i><div><b>${esc(s.name)}</b><span>${esc(s.area || s.address || '')}</span></div>${locPill()}</div>
    <div class="flow-body" id="fbody">${stepBody()}</div>
    <input type="file" id="cam" accept="image/*" capture="environment" hidden>
    <div class="flow-foot"><div class="err" id="err"></div><div class="missing" id="missing"></div>
      ${last ? '<button class="btn primary wide save" data-act="save" disabled>Save visit</button>' : '<button class="btn dark wide go" data-act="vnext" disabled>Next</button>'}</div>
  </section>`;
  if (v.step === 2) drawMore(); else checkSave();
  $('#fbody').scrollTop = 0;
}
function goStep(n) {
  const v = visit; if (!v) return;
  if (v.step === 3) v.note = $('#note')?.value ?? v.note;
  if (v.step === 2) v.revisitOn = $('#revisit')?.value || v.revisitOn;
  v.step = n; drawFlow();
}
function drawMore() {
  const v = visit, el = $('#more'); if (!el) return;
  el.innerHTML = v.outcome === 'revisit' ? `<label class="field"><span>Come back on</span><div class="input"><input type="date" id="revisit" min="${isoDay(0)}" value="${esc(v.revisitOn)}"></div></label>
      <div class="quick"><button data-day="1">Tomorrow</button><button data-day="3">In 3 days</button><button data-day="7">Next week</button></div>` : '';
  checkSave();
}
// What is still missing before the visit can be saved, in plain words.
function missing() {
  const v = visit; if (!v) return [];
  const out = [];
  if (!v.photo) out.push('a photo');
  if (!v.outcome) out.push('the status');
  if (($('#note')?.value ?? v.note).trim().length < SUMMARY_MIN) out.push('a short note');
  return out;
}
// Each step's button: step 1 needs the photo, step 2 the status (and a date for "come back later"), step 3 the note.
function checkSave() {
  const v = visit; if (!v || sheetMode !== 'visit') return;
  const btn = $('.flow-foot .btn'), el = $('#missing'); if (!btn) return;
  let ok = false, msg = '';
  if (v.step === 1) ok = !!v.photo && !v.photoBusy;
  else if (v.step === 2) { ok = !!v.outcome && (v.outcome !== 'revisit' || !!($('#revisit')?.value || v.revisitOn)); msg = v.outcome === 'revisit' && !ok ? 'Pick a day to come back.' : ''; }
  else { const m = missing(); ok = !m.length; msg = m.length ? `Add ${m.join(', ').replace(/, ([^,]*)$/, ' and $1')} to save.` : ''; }
  btn.disabled = !ok || v.saving || v.photoBusy;
  if (el) el.textContent = msg;
}
// Photo proof: the camera photo is shrunk and stamped with the clinic, time and GPS position, like a geo-tagged
// camera app, so the picture alone shows where and when. The GPS is read again at the moment the photo is taken.
function loadImg(file) {
  return new Promise((ok, bad) => { const u = URL.createObjectURL(file), im = new Image(); im.onload = () => { URL.revokeObjectURL(u); ok(im); }; im.onerror = (e) => { URL.revokeObjectURL(u); bad(e); }; im.src = u; });
}
async function stampPhoto(file, stop, fix) {
  const im = await loadImg(file);
  const k = Math.min(1, 1280 / Math.max(im.naturalWidth, im.naturalHeight));
  const w = Math.round(im.naturalWidth * k), h = Math.round(im.naturalHeight * k);
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  const x = c.getContext('2d'); x.drawImage(im, 0, 0, w, h);
  const fs = Math.max(13, Math.round(Math.min(w, h) / 26)), lh = Math.round(fs * 1.35), pad = Math.round(fs * 0.8);
  const when = new Date().toLocaleString('en-IN', { timeZone: 'Asia/Kolkata', day: 'numeric', month: 'short', year: 'numeric', hour: 'numeric', minute: '2-digit' });
  const lines = [[600, stop.name], [400, when + ' IST'],
    [400, fix ? `${fix.lat.toFixed(6)}, ${fix.lng.toFixed(6)}  (±${Math.round(fix.accuracy || 0)} m)` : 'Location was off'],
    [400, [stop.area, 'Pune'].filter(Boolean).join(', ') + '  •  Frido Care Field']];
  const bh = pad * 2 + lines.length * lh;
  x.fillStyle = 'rgba(19,19,19,.62)'; x.fillRect(0, h - bh, w, bh);
  x.fillStyle = '#FFD100'; x.fillRect(0, h - bh, Math.round(fs / 3), bh);
  x.fillStyle = '#fff'; x.textBaseline = 'top';
  lines.forEach(([wt, t], i) => {
    x.font = `${wt} ${fs}px Outfit, system-ui, sans-serif`;
    let s = String(t); while (s.length > 4 && x.measureText(s).width > w - pad * 2) s = s.slice(0, -2);
    x.fillText(s === String(t) ? s : s + '…', pad + Math.round(fs / 3), h - bh + pad + i * lh);
  });
  return c.toDataURL('image/jpeg', 0.74);
}
async function takePhoto(file) {
  const v = visit; if (!v || !file) return;
  v.photoBusy = true; drawPhoto();
  const fix = await locate({ timeout: 12000 }); if (visit !== v) return;
  if (fix) setFix(fix); else if (!v.fix) setFix(null);
  try {
    v.photo = { data: await stampPhoto(file, v.stop, v.fix), takenAt: file.lastModified || Date.now() };
  } catch { $('#err').textContent = 'Could not read that photo. Take it again.'; }
  v.photoBusy = false; drawPhoto();
}
function closeSheet() {
  const root = $('#sheet-root');
  root.classList.remove('open', 'flow-on'); visit = null; skip = null; sheetMode = null;
  if (root.querySelector('.flow')) { root.innerHTML = ''; return; }
  setTimeout(() => { if (!sheetMode) root.innerHTML = ''; }, 320);
}
function closeSheetNow() { visit = null; skip = null; sheetMode = null; $('#sheet-root').classList.remove('open', 'flow-on'); $('#sheet-root').innerHTML = ''; }
async function saveVisit() {
  const v = visit; if (!v || v.saving || missing().length) return;
  v.note = $('#note')?.value ?? v.note; v.revisitOn = $('#revisit')?.value || v.revisitOn;
  if (v.outcome === 'revisit' && !v.revisitOn) { $('#err').textContent = ERR.invalid_revisitOn; return; }
  v.saving = true; const btn = $('.flow .save'); btn.disabled = true; btn.innerHTML = I.load + 'Saving…'; $('#err').textContent = '';
  const body = { stopId: v.stop.stopId, outcome: v.outcome, note: v.note, tags: [...v.tags], revisitOn: v.revisitOn || undefined, fix: v.fix || undefined, photo: v.photo };
  try {
    const r = await api('/rep/visit', body);
    showReward(r, v);
    loadToday({ quiet: true }); S.ranks = null;
  } catch (e) {
    if (!e.status) { // no network: keep it on the phone (photo included) and send later
      if (!store.set('queue', [...queue(), body])) { v.saving = false; btn.disabled = false; btn.textContent = 'Save visit'; $('#err').textContent = 'No internet, and the phone has no room to keep this photo. Try again when you are online.'; return; }
      S.today.stops = S.today.stops.filter((s) => s.stopId !== v.stop.stopId); store.set('today', S.today);
      closeSheet(); render(); toast('Saved on this phone. It will send when you are online.');
      return;
    }
    v.saving = false; btn.disabled = false; btn.textContent = 'Save visit'; $('#err').textContent = errText(e);
  }
}
function showReward(r, v) {
  S.lastStop = v.stop; sheetMode = 'saved';
  const m = r.game.mission, left = Math.max(0, m.target - m.done);
  const won = [
    r.levelUp ? `<div>Level up: you are now ${esc(r.levelUp)}</div>` : '',
    r.missionJustDone ? `<div>Daily target done  ·  +${m.bonus} bonus</div>` : '',
    ...(r.newBadges || []).map((b) => `<div>New badge: ${esc(b)}</div>`),
  ].join('');
  const share = S.invite?.code && ['met', 'interested', 'onboarded'].includes(v.outcome);
  $('#sheet-root').innerHTML = `<section class="flow saved" role="dialog" aria-modal="true" aria-label="Visit saved">
    <div class="reward">
      <div class="ring"><div class="burst">${v.outcome === 'onboarded' ? I.star : I.check}</div></div>
      <div class="pts num">+${r.earned}</div>
      <h2>${v.outcome === 'onboarded' ? 'New partner onboarded' : r.flagged ? 'Saved. Location to be checked.' : 'Visit saved'}</h2>
      <div class="sub num">${m.complete ? `${m.done} visits today` : `${m.done} of ${m.target} today  <span>·  ${left} to go</span>`}</div>
      ${won ? `<div class="won">${won}</div>` : ''}
    </div>
    <div class="flow-foot">
      ${share ? `<button class="btn wa wide" data-act="invitestop">${I.wa}${v.tags.has('code') || v.tags.has('brochure') ? 'Send app link on WhatsApp' : 'Share brochure and code on WhatsApp'}</button>` : ''}
      <button class="btn dark wide" data-act="close">Next clinic</button>
    </div>
  </section>`;
  if (navigator.vibrate) navigator.vibrate(v.outcome === 'onboarded' ? [40, 60, 40, 60, 120] : 40);
}

// ---------- events ----------
document.addEventListener('click', (e) => {
  const t = e.target.closest('[data-tab],[data-act],[data-out],[data-day],[data-aud],[data-area],[data-tag],[data-skipr]'); if (!t) return;
  if (t.dataset.area) {
    const a = t.dataset.area;
    if (S.pick.has(a)) S.pick.delete(a); else if (S.pick.size < 4) S.pick.add(a); else { toast('Up to 4 areas a day'); return; }
    t.setAttribute('aria-pressed', S.pick.has(a));
    const sum = $('#picksum'), pn = $('#pickn');
    if (sum) sum.textContent = pickSum(S.today);
    if (pn) pn.textContent = `${S.pick.size} picked`;
    const go = $('[data-act="start"]') || $('[data-act="restart"]'); if (go) go.disabled = !S.pick.size;
    return;
  }
  if (t.dataset.tag && visit) { const k = t.dataset.tag; if (visit.tags.has(k)) visit.tags.delete(k); else visit.tags.add(k); t.setAttribute('aria-pressed', visit.tags.has(k)); return; }
  if (t.dataset.skipr && skip) {
    skip.reason = t.dataset.skipr; document.querySelectorAll('[data-skipr]').forEach((b) => b.setAttribute('aria-pressed', b.dataset.skipr === skip.reason));
    $('#skipnote').hidden = skip.reason !== 'other'; $('.sheet .save').disabled = false; return;
  }
  if (t.dataset.aud) { S.inv.audience = t.dataset.aud; document.querySelectorAll('[data-aud]').forEach((b) => b.setAttribute('aria-pressed', b.dataset.aud === S.inv.audience)); $('#nmlabel').textContent = S.inv.audience === 'clinic' ? 'Clinic name' : "Doctor's name"; $('#docname').placeholder = S.inv.audience === 'clinic' ? 'Sunrise Physio Clinic' : 'Mehta'; $('#brword').textContent = S.inv.audience === 'clinic' ? 'clinic' : 'physio'; return; }
  if (t.dataset.tab) {
    S.tab = t.dataset.tab; render(); window.scrollTo(0, 0);
    if (S.tab === 'ranks' && !S.ranks) api('/rep/ranks').then((r) => { S.ranks = r; if (S.tab === 'ranks') render(); }).catch(() => toast('Could not load the leaderboard.'));
    return;
  }
  if (t.dataset.out && visit) {
    visit.outcome = t.dataset.out; visit.note = $('#note')?.value ?? visit.note;
    document.querySelectorAll('[data-out]').forEach((b) => b.setAttribute('aria-pressed', b.dataset.out === visit.outcome));
    drawMore(); return;
  }
  if (t.dataset.day && visit) { visit.revisitOn = isoDay(Number(t.dataset.day)); $('#revisit').value = visit.revisitOn; checkSave(); return; }
  const a = t.dataset.act;
  if (a === 'checkin') openCheckin(t.dataset.stop);
  else if (a === 'vnext' && visit) goStep(visit.step + 1);
  else if (a === 'locinfo') openLocInfo();
  else if (a === 'locclose') closeLocInfo();
  else if (a === 'loccheck') checkLoc();
  else if (a === 'vback' && visit) goStep(visit.step - 1);
  else if (a === 'start' || a === 'restart') startDay();
  else if (a === 'changearea') openAreas();
  else if (a === 'more') addNearby();
  else if (a === 'skip') openSkip(t.dataset.stop);
  else if (a === 'saveskip') saveSkip();
  else if (a === 'photo' && visit && !visit.photoBusy) { const inp = $('#cam'); inp.value = ''; inp.click(); }
  else if (a === 'close') closeSheet();
  else if (a === 'regps') findFix();
  else if (a === 'save') saveVisit();
  else if (a === 'refresh') loadToday({ quiet: true });
  else if (a === 'signout') signOut();
  else if (a === 'invite') openInvite();
  else if (a === 'invitestop') { const st = S.lastStop || {}; openInvite({ name: st.name, phone: st.phones?.[0], audience: 'clinic', stopId: st.stopId }); }
  else if (a === 'sendwa') sendWa();
  else if (a === 'copycode' && S.invite?.code) navigator.clipboard.writeText(S.invite.code).then(() => toast('Code copied'), () => toast(S.invite.code));
  else if (a === 'copylink' && S.invite?.code) navigator.clipboard.writeText(S.invite.link).then(() => toast('Link copied'), () => toast(S.invite.link));
});
document.addEventListener('change', (e) => { if (e.target.id === 'cam' && visit) takePhoto(e.target.files?.[0]); });
document.addEventListener('input', (e) => {
  if (e.target.id === 'note' && visit) { visit.note = e.target.value; checkSave(); }
  if (e.target.id === 'revisit' && visit) { visit.revisitOn = e.target.value; checkSave(); }
});
document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && ($('#sheet-root').classList.contains('open') || $('#sheet-root').classList.contains('flow-on'))) closeSheet(); });
document.addEventListener('visibilitychange', () => {
  if (document.hidden || !S.me) return;
  ping('show');
  if (Date.now() - (S.loadedAt || 0) > 120000) { S.loadedAt = Date.now(); loadToday({ quiet: true }); flushQueue(); }
});

// ---------- sign-in (SMS code through Firebase) ----------
let fb = null, signOut = () => { location.search = ''; };
const loadScript = (src) => new Promise((ok, bad) => { const s = document.createElement('script'); s.src = src; s.onload = ok; s.onerror = bad; document.head.append(s); });

function viewSignin(step, phone = '', err = '') {
  const code = step === 'code';
  $('#app').innerHTML = `<div class="signin view ${code ? 'code' : ''}">
    ${code ? `<button type="button" class="backbtn" id="back" aria-label="Use a different number">${I.back}</button>`
      : `<div class="lander"><div class="brand">frido</div><div class="app">Care Field</div></div>`}
    <form id="f" novalidate>
      ${code ? `<h1>Enter the code</h1><p class="sub">Sent to <b>+91 ${esc(phone)}</b></p>
        <label class="field"><div class="input"><input id="code" inputmode="numeric" autocomplete="one-time-code" maxlength="6" placeholder="······" aria-label="6-digit code" autofocus></div></label>`
      : `<h1>Sign in</h1><p class="sub">Use your work mobile number.</p>
        <label class="field"><div class="input pre"><em>+91</em><input id="ph" type="tel" inputmode="numeric" autocomplete="tel-national" maxlength="10" placeholder="00000 00000" aria-label="Mobile number" value="${esc(phone)}"></div></label>`}
      <div class="err" id="err">${esc(err)}</div>
      <button class="btn dark wide" id="go">${code ? 'Sign in' : 'Continue'}</button>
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
    S.loadedAt = Date.now(); render(); loadToday(); flushQueue(); loadInvite(); startPings();
  });
}
let verifier = null;
// Say what actually went wrong, with Firebase's own code at the end so it can be looked up.
function smsError(x) {
  const c = String(x?.code || '');
  const why = { 'auth/too-many-requests': 'Too many tries from this phone. Wait a while and try again.', 'auth/invalid-phone-number': 'That mobile number is not valid.',
    'auth/operation-not-allowed': 'SMS sign-in is not allowed for this country yet. An admin has to allow India in Firebase.', 'auth/quota-exceeded': 'The SMS limit for today is used up.',
    'auth/billing-not-enabled': 'SMS needs billing turned on for the project.', 'auth/captcha-check-failed': 'The security check failed. Reload and try again.',
    'auth/invalid-app-credential': 'The security check failed. Reload and try again.', 'auth/network-request-failed': 'No internet. Try again.' }[c];
  return (why || 'Could not send the code.') + (c ? ` (${c})` : '');
}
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
      console.error('send code', x);
      phoneStep(ph, smsError(x));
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
if (DEMO && new URLSearchParams(location.search).has('signin')) {
  viewSignin('phone'); // preview of the sign-in page
} else if (DEMO) {
  api('/me').then((me) => { S.me = me; S.today = null; render(); loadToday(); loadInvite(); startPings(); });
} else {
  startAuth(); // the saved list is only shown once Firebase confirms who is signed in
}
