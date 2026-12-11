// GT-GTM API. Every route needs a signed-in, registered phone (auth.js). /api/admin and /api/lab need role admin.
import express from 'express';
import { requireAdmin } from './auth.js';
import { buildBeat, inPatch, blockReason, placeOf } from './beat.js';
import { validateVisit, buildVisit, contactIdOfStop, leaderboard, weekStart, OUTCOMES } from './visits.js';
import { areaCoverage, haveFor, scoutedForPlanner } from './coverage.js';
import { SOURCES, SEGMENTS, ZONES, quote, runSources, keyStatus, saveKey, usageNow, parseGoal, planGoal, DEFAULT_RATES } from './sourcelab.js';
import { phoneId, maskPhone } from './phone.js';
import { repGame, weeklyBoard, visitPoints } from './game.js';
import { makeCode, storeLinks, shortLink, inviteMessage, whatsappUrl, platformOf, landingHtml, CODE_RE } from './invite.js';

const istNow = () => new Date().toISOString();
const istDay = (iso = istNow()) => new Date(Date.parse(iso) + 5.5 * 3600000).toISOString().slice(0, 10);
const daysAgo = (n, iso = istNow()) => istDay(new Date(Date.parse(iso) - n * 86400000).toISOString());
const num = (v) => (v === undefined || v === null || v === '' ? NaN : Number(v));

export function createApp({ store, requireUser, now = istNow }) {
  const api = express.Router();
  api.use(express.json({ limit: '64kb' }));
  api.use(requireUser);
  const wrap = (fn) => (req, res) => Promise.resolve(fn(req, res)).catch((e) => {
    console.error(req.path, e);
    res.status(500).json({ error: 'server_error' });
  });

  // ---------- everyone ----------
  api.get('/me', (req, res) => {
    const { id, role, name, zones, localities, targets } = req.user;
    res.json({ id: maskPhone(id), role, name, zones, localities, targets, outcomes: Object.entries(OUTCOMES).map(([k, o]) => ({ id: k, label: o.label })) });
  });

  // ---------- rep ----------
  async function beatFor(user, start) {
    const [contacts, visits] = await Promise.all([store.contacts(), store.visitsSince(daysAgo(60, now()))]);
    return buildBeat(contacts, user, { visits, today: istDay(now()), start });
  }

  api.get('/rep/today', wrap(async (req, res) => {
    const lat = num(req.query.lat), lng = num(req.query.lng);
    const start = Number.isFinite(lat) && Number.isFinite(lng) ? { lat, lng } : null;
    const stops = await beatFor(req.user, start);
    const today = istDay(now());
    const all = await store.visitsByRep(req.user.id);
    const mine = all.filter((v) => v.day === today);
    const target = req.user.targets?.visitsPerDay || 15;
    res.json({
      day: today, stops,
      done: mine.map((v) => ({ stopId: v.stopId, name: v.name, area: v.area, outcome: v.outcome, at: v.at, flagged: v.flagged, points: visitPoints(v) })),
      game: repGame(all, { today, week: weekStart(now()), target }),
      week: { onboarded: all.filter((v) => v.day >= weekStart(now()) && v.outcome === 'onboarded').length },
      targets: { visitsPerDay: req.user.targets?.visitsPerDay || 15, onboardPerWeek: req.user.targets?.onboardPerWeek || 5 },
      patch: { zones: req.user.zones, localities: req.user.localities },
    });
  }));

  api.post('/rep/visit', wrap(async (req, res) => {
    const today = istDay(now());
    const chk = validateVisit(req.body, today);
    if (!chk.ok) return res.status(400).json({ error: 'invalid_' + chk.error });
    const v = chk.value;
    const c = await store.contact(contactIdOfStop(v.stopId));
    // A rep may only report on clinics in their own patch, and never on blocked contacts.
    if (!c || !inPatch(c, req.user) || blockReason(c)) return res.status(403).json({ error: 'not_your_clinic' });
    const bi = v.stopId.includes('#b') ? Number(v.stopId.split('#b')[1]) : -1;
    const b = bi >= 0 ? (c.branches || [])[bi] : null;
    if (bi >= 0 && !b) return res.status(400).json({ error: 'invalid_stopId' });
    const p = placeOf(c);
    const stop = { lat: b?.lat ?? c.lat, lng: b?.lng ?? c.lng, name: b?.name || c.org_name || c.name || '', area: p.area, zone: p.zone };
    const at = now();
    const { id, touchpoint, log, geo } = buildVisit({ v, stop, user: req.user, now: at });
    // One report per stop per day: a second tap must not earn points twice.
    const before = await store.visitsByRep(req.user.id);
    if (before.some((x) => x.day === today && x.stopId === v.stopId)) return res.status(409).json({ error: 'already_reported' });
    await store.saveVisit(c.id, id, touchpoint, log);
    const target = req.user.targets?.visitsPerDay || 15, week = weekStart(at);
    const game = repGame([...before, log], { today, week, target });
    const was = repGame(before, { today, week, target });
    res.json({ ok: true, id, flagged: geo.flagged, reason: geo.reason, distanceM: geo.distanceM,
      earned: game.points.total - was.points.total, missionJustDone: game.mission.complete && !was.mission.complete,
      newBadges: game.badges.filter((b) => b.earned && !was.badges.find((x) => x.id === b.id).earned).map((b) => b.label),
      levelUp: game.level.index > was.level.index ? game.level.name : null, game });
  }));

  // The rep's own invite link and code for the Frido Care app, plus how many times the link was opened.
  async function codeFor(user) {
    if (user.code) return user.code;
    const reps = await store.reps();
    const mine = reps.find((r) => r.id === user.id);
    if (mine?.code) return mine.code;
    const code = makeCode(user.name, user.id, reps.map((r) => r.code).filter(Boolean));
    await store.saveRep(user.id, { code });
    return code;
  }
  api.get('/rep/invite', wrap(async (req, res) => {
    const code = await codeFor(req.user);
    const st = (await store.inviteStats(code)) || {};
    res.json({ code, link: shortLink(code), stores: storeLinks(code), message: inviteMessage(code), whatsapp: whatsappUrl(code),
      opens: { total: st.total || 0, android: st.android || 0, ios: st.ios || 0 } });
  }));

  // Weekly points table for the team: first names and points only.
  api.get('/rep/ranks', wrap(async (req, res) => {
    const today = istDay(now()), week = weekStart(now());
    const [reps, visits] = await Promise.all([store.reps(), store.visitsSince('2000-01-01')]);
    const field = reps.filter((r) => r.active !== false && r.role !== 'admin');
    const board = weeklyBoard(visits, field, { today, week });
    res.json({ week, board: board.map((r, i) => ({ rank: i + 1, name: r.name, points: r.week, level: r.level, streak: r.streak, me: r.id === req.user.id })) });
  }));

  // ---------- admin: team ----------
  const admin = express.Router();
  admin.use(requireAdmin);

  admin.get('/reps', wrap(async (req, res) => {
    const reps = await store.reps();
    res.json({ reps: reps.map((r) => ({ id: r.id, phone: maskPhone(r.id), name: r.name || '', role: r.role || 'rep', active: r.active !== false, code: r.code || '', zones: r.zones || [], localities: r.localities || [], targets: r.targets || {} })), zones: ZONES });
  }));

  admin.post('/reps', wrap(async (req, res) => {
    const b = req.body || {};
    const id = b.id && /^\d{11,15}$/.test(b.id) ? b.id : phoneId(b.phone);
    if (!id) return res.status(400).json({ error: 'invalid_phone' });
    if (id === req.user.id && (b.role === 'rep' || b.active === false)) return res.status(400).json({ error: 'cannot_demote_self' });
    const allAreas = Object.values(ZONES.pune).flat(), allZones = Object.keys(ZONES.pune);
    const data = {};
    if (b.name !== undefined) data.name = String(b.name).trim().slice(0, 60);
    if (b.role !== undefined) data.role = b.role === 'admin' ? 'admin' : 'rep';
    if (b.active !== undefined) data.active = !!b.active;
    if (b.zones !== undefined) data.zones = (Array.isArray(b.zones) ? b.zones : []).filter((z) => allZones.includes(z));
    if (b.localities !== undefined) data.localities = (Array.isArray(b.localities) ? b.localities : []).filter((a) => allAreas.includes(a));
    if (b.targets !== undefined) data.targets = {
      visitsPerDay: Math.max(1, Math.min(40, Number(b.targets.visitsPerDay) || 15)),
      onboardPerWeek: Math.max(0, Math.min(100, Number(b.targets.onboardPerWeek) || 5)),
    };
    const all = await store.reps();
    const cur = all.find((r) => r.id === id);
    if (!cur?.code) data.code = makeCode(data.name ?? cur?.name, id, all.map((r) => r.code).filter(Boolean));
    await store.saveRep(id, data);
    res.json({ ok: true, id, code: data.code || cur.code });
  }));

  admin.get('/overview', wrap(async (req, res) => {
    const today = istDay(now()), week = weekStart(now());
    const [reps, visits] = await Promise.all([store.reps(), store.visitsSince(week < today ? week : today)]);
    const field = reps.filter((r) => r.active !== false);
    res.json({
      today, week,
      leaderboard: leaderboard(visits, field, { today, week }).map((r) => ({ ...r, repId: undefined, phone: maskPhone(r.repId) })),
      // Live check-ins: where and when, never the clinic's phone.
      live: visits.filter((v) => v.day === today).sort((a, b) => String(b.at).localeCompare(String(a.at))).slice(0, 100)
        .map((v) => ({ at: v.at, rep: v.repName, name: v.name, area: v.area, zone: v.zone, outcome: v.outcome, lat: v.lat, lng: v.lng, flagged: v.flagged, flagReason: v.flagReason, distanceM: v.distanceM })),
    });
  }));

  // ---------- admin: Source Lab ----------
  const lab = express.Router();
  lab.use(requireAdmin);

  lab.get('/', wrap(async (req, res) => {
    const env = store.labEnv();
    const [keys, usage] = await Promise.all([keyStatus(env), usageNow(env)]);
    res.json({ sources: SOURCES.map(({ unitsFor, ...s }) => ({ ...s, free: s.free === Infinity ? null : s.free })), segments: SEGMENTS, zones: ZONES, keys, usage, rates: DEFAULT_RATES });
  }));

  lab.post('/quote', wrap(async (req, res) => {
    const { seg, city, n } = req.body || {};
    if (!SEGMENTS[seg]) return res.status(400).json({ error: 'invalid_segment' });
    const usage = await usageNow(store.labEnv());
    res.json({ quote: quote({ seg, city: String(city || 'Pune'), n: Math.max(1, Math.min(Number(n) || 50, 300)) }, usage) });
  }));

  lab.post('/plan', wrap(async (req, res) => {
    const text = String(req.body?.goal || '').slice(0, 200);
    if (!text.trim()) return res.status(400).json({ error: 'invalid_goal' });
    const g = parseGoal(text);
    const [contacts, runs] = await Promise.all([store.contacts(), store.runs()]);
    const plan = planGoal(g, { have: haveFor(g, contacts), scouted: scoutedForPlanner(runs, now()) });
    res.json({ plan });
  }));

  lab.get('/areas', wrap(async (req, res) => {
    const [contacts, runs] = await Promise.all([store.contacts(), store.runs()]);
    res.json({ areas: areaCoverage(runs, contacts, { city: 'Pune', now: now() }) });
  }));

  lab.get('/runs', wrap(async (req, res) => {
    res.json({ runs: (await store.runs(100)).map(({ by, ...r }) => r) });
  }));

  // One source, one locality per call: Hosting gives a rewritten request at most 60 s.
  lab.post('/run', wrap(async (req, res) => {
    const { seg, city = 'Pune', n = 60, source, area = '' } = req.body || {};
    if (!SEGMENTS[seg]) return res.status(400).json({ error: 'invalid_segment' });
    if (!SOURCES.some((s) => s.id === source)) return res.status(400).json({ error: 'invalid_source' });
    if (area && !Object.values(ZONES.pune).flat().includes(area)) return res.status(400).json({ error: 'invalid_area' });
    const out = await runSources(store.labEnv(), { seg, city, n, sources: [source], area }, req.user.name || maskPhone(req.user.id));
    store.dropCache();
    res.json({ results: out.results.map(({ by, ...r }) => r), usage: out.usage });
  }));

  lab.post('/key', wrap(async (req, res) => {
    const { name, value } = req.body || {};
    try { await saveKey(store.labEnv(), name, value ? String(value).slice(0, 400) : ''); }
    catch { return res.status(400).json({ error: 'invalid_key_name' }); }
    res.json({ keys: await keyStatus(store.labEnv()) });
  }));

  api.use('/admin', admin);
  api.use('/lab', lab);
  api.use((req, res) => res.status(404).json({ error: 'not_found' }));

  const appX = express();
  appX.disable('x-powered-by');
  // Public short link: /i/CODE → the right store with the rep's campaign tags. Counts opens, stores nothing about the visitor.
  appX.get('/i/:code', (req, res) => {
    const code = String(req.params.code || '').toUpperCase();
    res.set('cache-control', 'no-store'); res.set('x-robots-tag', 'noindex');
    if (!CODE_RE.test(code)) return res.redirect(302, storeLinks('unknown').play);
    const pf = platformOf(req.get('user-agent')), l = storeLinks(code);
    Promise.resolve(store.logInviteOpen(code, pf)).catch((e) => console.error('invite log', e));
    if (pf === 'ios') return res.redirect(302, l.ios);
    if (pf === 'android') return res.redirect(302, l.play);
    res.type('html').send(landingHtml(code));
  });
  appX.use('/api', api);
  return appX;
}
