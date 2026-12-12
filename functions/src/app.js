// GT-GTM API. Every route needs a signed-in, registered phone (auth.js). /api/admin and /api/lab need role admin.
import express from 'express';
import { requireAdmin } from './auth.js';
import { buildBeat, inPatch, blockReason, placeOf, patchAreas, suggestAreas, nearbyStops, sequence, candidates } from './beat.js';
import { validateVisit, buildVisit, contactIdOfStop, leaderboard, weekStart, OUTCOMES, TAGS, visitIdOf, photoPathOf } from './visits.js';
import { makePlan, appendStops, markStop, takenByOthers, ownStops, stopsForRep, planSummary, validateStart, validateSkip, SKIP_REASONS } from './dayplan.js';
import { areaCoverage, haveFor, scoutedForPlanner, leadMap } from './coverage.js';
import { SOURCES, SEGMENTS, ZONES, quote, runSources, keyStatus, saveKey, usageNow, parseGoal, planGoal, DEFAULT_RATES, actorsNow, saveActor, scoutSteps, rawKeys, usageKey } from './sourcelab.js';
import { enrichStats, runWebsiteEnrich, runFindSites, databarCheck } from './enrich.js';
import { phoneId, maskPhone } from './phone.js';
import { repGame, weeklyBoard, visitPoints } from './game.js';
import { cleanCode, storeLinks, shortLink, inviteMessage, whatsappUrl, platformOf, landingHtml, CODE_RE, AUDIENCES, KINDS, INVITE_ID_RE, cleanName, inviteText, inviteWhatsapp, inviteTarget } from './invite.js';
import { randomBytes } from 'node:crypto';
import { distanceM, directionsUrl } from './geo.js';
import { cleanCalendar, areasFor, runAutoPlan, WEEKDAYS } from './autoplan.js';
import { inviteFunnel, cleanInstallRows } from './funnel.js';
import { cleanPing, platformOfUa, liveRows } from './sessions.js';
import { leadPlan } from './leadplan.js';
import { fieldUsers, importPlan } from './fieldassist.js';

const istNow = () => new Date().toISOString();
const istDay = (iso = istNow()) => new Date(Date.parse(iso) + 5.5 * 3600000).toISOString().slice(0, 10);
const daysAgo = (n, iso = istNow()) => istDay(new Date(Date.parse(iso) - n * 86400000).toISOString());
const num = (v) => (v === undefined || v === null || v === '' ? NaN : Number(v));

export function createApp({ store, requireUser, now = istNow }) {
  const api = express.Router();
  // Visit reports carry a proof photo (≈150-400 KB as base64); everything else stays small.
  const small = express.json({ limit: '64kb' }), big = express.json({ limit: '3mb' });
  api.use((req, res, next) => (req.path === '/rep/visit' || req.path === '/admin/import/fieldassist' ? big : small)(req, res, next));
  api.use(requireUser);
  const wrap = (fn) => (req, res) => Promise.resolve(fn(req, res)).catch((e) => {
    console.error(req.path, e);
    res.status(500).json({ error: 'server_error' });
  });

  // ---------- everyone ----------
  api.get('/me', (req, res) => {
    const { id, role, name, zones, localities, targets, email, stfRole } = req.user;
    res.json({ id: email || maskPhone(id), role, name, zones, localities, targets, ...(email ? { email, stfRole, signIn: 'email' } : { signIn: 'phone' }), outcomes: Object.entries(OUTCOMES).map(([k, o]) => ({ id: k, label: o.label })),
      tags: Object.entries(TAGS).map(([k, label]) => ({ id: k, label })), skipReasons: Object.entries(SKIP_REASONS).map(([k, label]) => ({ id: k, label })) });
  });

  // ---------- rep ----------
  // The day: the rep picks localities from their patch ("Start my day"); the list is built once from where they
  // stand, saved in gt_beats, and stays put. Stops held by another rep today are left out.
  const posOf = (q) => { const lat = num(q.lat), lng = num(q.lng); return Number.isFinite(lat) && Number.isFinite(lng) ? { lat, lng } : null; };
  async function dayContext(user) {
    const today = istDay(now());
    const [contacts, visits, plans] = await Promise.all([store.contacts(), store.visitsSince(daysAgo(60, now())), store.plansOn(today)]);
    const plan = plans.find((p) => p.repId === user.id) || null;
    return { today, contacts, visits, plan, taken: takenByOthers(plans, user.id) };
  }
  async function todayPayload(user, ctx, pos) {
    const { today, contacts, visits, plan, taken } = ctx;
    const all = await store.visitsByRep(user.id);
    const mine = all.filter((v) => v.day === today);
    const target = user.targets?.visitsPerDay || 15;
    const byId = new Map(contacts.map((c) => [c.id, c]));
    return {
      day: today,
      plan: plan ? planSummary(plan) : null,
      stops: plan ? stopsForRep(plan, byId, blockReason) : [],
      // Which localities to cover, best first (to start the day, or to change area later).
      suggest: suggestAreas(contacts, user, { visits, today, pos, exclude: new Set([...taken, ...ownStops(plan)]) }),
      skipped: plan ? plan.stops.filter((s) => s.state === 'skipped').map((s) => ({ stopId: s.stopId, name: s.name, area: s.area, reason: s.skipReason })) : [],
      done: mine.map((v) => ({ stopId: v.stopId, name: v.name, area: v.area, outcome: v.outcome, at: v.at, flagged: v.flagged, points: visitPoints(v) })),
      game: repGame(all, { today, week: weekStart(now()), target }),
      week: { onboarded: all.filter((v) => v.day >= weekStart(now()) && v.outcome === 'onboarded').length },
      targets: { visitsPerDay: target, onboardPerWeek: user.targets?.onboardPerWeek || 5 },
      patch: { zones: user.zones, localities: user.localities, areas: patchAreas(user) },
      // Today's localities from the weekly beat calendar (preselected on Start my day).
      calendar: (() => { const c = areasFor(user, today), p = patchAreas(user); return { from: c.from, areas: c.areas.filter((a) => p.includes(a)) }; })(),
    };
  }

  api.get('/rep/today', wrap(async (req, res) => {
    res.json(await todayPayload(req.user, await dayContext(req.user), posOf(req.query)));
  }));

  // Start my day, or change localities later in the day (visited and skipped stops stay on record).
  api.post('/rep/start', wrap(async (req, res) => {
    const chk = validateStart(req.body, patchAreas(req.user));
    if (!chk.ok) return res.status(400).json({ error: 'invalid_' + chk.error });
    const { areas, start } = chk.value;
    const ctx = await dayContext(req.user);
    if (ctx.plan?.assignedBy && ctx.plan.stops.some((s) => s.state === 'open')) return res.status(409).json({ error: 'plan_assigned' });
    const done = new Set((await store.visitsByRep(req.user.id)).filter((v) => v.day === ctx.today).map((v) => v.stopId));
    const kept = new Set((ctx.plan?.stops || []).filter((s) => s.state !== 'open').map((s) => s.stopId));
    const exclude = new Set([...ctx.taken, ...done, ...kept]);
    const size = Math.max(req.user.targets?.visitsPerDay || 15, 5) + 3;   // the target plus a few spares
    const stops = buildBeat(ctx.contacts, req.user, { visits: ctx.visits, today: ctx.today, start, size, areas, exclude });
    const plan = makePlan({ repId: req.user.id, repName: req.user.name || '', day: ctx.today, areas, start, stops, at: now(), prev: ctx.plan });
    await store.savePlan(plan);
    res.json(await todayPayload(req.user, { ...ctx, plan }, start));
  }));

  // Add nearby: up to 5 more stops closest to where the rep is now, from today's localities, else the whole patch.
  api.post('/rep/more', wrap(async (req, res) => {
    const pos = posOf(req.body || {});
    if (!pos) return res.status(400).json({ error: 'invalid_position' });
    const ctx = await dayContext(req.user);
    if (!ctx.plan) return res.status(409).json({ error: 'day_not_started' });
    const done = new Set((await store.visitsByRep(req.user.id)).filter((v) => v.day === ctx.today).map((v) => v.stopId));
    const exclude = new Set([...ctx.taken, ...ownStops(ctx.plan), ...done]);
    const opts = { visits: ctx.visits, today: ctx.today, pos, n: 5, exclude };
    let add = nearbyStops(ctx.contacts, req.user, { ...opts, areas: ctx.plan.areas });
    if (!add.length) add = nearbyStops(ctx.contacts, req.user, opts);
    const plan = appendStops(ctx.plan, sequence(add, pos), now());
    if (add.length) await store.savePlan(plan);
    res.json({ added: add.length, ...(await todayPayload(req.user, { ...ctx, plan }, pos)) });
  }));

  // Skip a stop with a reason. Kept on the plan (not the contact) so admins can clean up bad data.
  api.post('/rep/skip', wrap(async (req, res) => {
    const chk = validateSkip(req.body);
    if (!chk.ok) return res.status(400).json({ error: 'invalid_' + chk.error });
    const ctx = await dayContext(req.user);
    const plan = markStop(ctx.plan, chk.value.stopId, 'skipped', { skipReason: chk.value.reason, skipNote: chk.value.note }, now());
    if (!plan) return res.status(404).json({ error: 'not_on_plan' });
    await store.savePlan(plan);
    res.json({ ok: true, plan: planSummary(plan) });
  }));

  api.post('/rep/visit', wrap(async (req, res) => {
    const today = istDay(now());
    const chk = validateVisit(req.body, today);
    if (!chk.ok) return res.status(400).json({ error: 'invalid_' + chk.error });
    const v = chk.value;
    const c = await store.contact(contactIdOfStop(v.stopId));
    // A rep may only report on clinics in their own patch, and never on blocked contacts.
    const onPlan = !!(await store.plan(req.user.id, today))?.stops?.some((s) => s.stopId === v.stopId && s.state === 'open');
    if (!c || !(onPlan || inPatch(c, req.user)) || blockReason(c)) return res.status(403).json({ error: 'not_your_clinic' });
    const bi = v.stopId.includes('#b') ? Number(v.stopId.split('#b')[1]) : -1;
    const b = bi >= 0 ? (c.branches || [])[bi] : null;
    if (bi >= 0 && !b) return res.status(400).json({ error: 'invalid_stopId' });
    const p = placeOf(c);
    const stop = { lat: b?.lat ?? c.lat, lng: b?.lng ?? c.lng, name: b?.name || c.org_name || c.name || '', area: p.area, zone: p.zone };
    const at = now();
    // One report per stop per day: a second tap must not earn points twice.
    const before = await store.visitsByRep(req.user.id);
    if (before.some((x) => x.day === today && x.stopId === v.stopId)) return res.status(409).json({ error: 'already_reported' });
    const photoPath = photoPathOf(today, req.user.id, visitIdOf(at, req.user));
    await store.savePhoto(photoPath, v.photo.buf);
    const { id, touchpoint, log, geo } = buildVisit({ v, stop, user: req.user, now: at, photoPath });
    await store.saveVisit(c.id, id, touchpoint, log);
    const plan = markStop(await store.plan(req.user.id, today), v.stopId, 'visited', { outcome: v.outcome, visitId: id }, at);
    if (plan) await store.savePlan(plan);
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
    return (await store.reps()).find((r) => r.id === user.id)?.code || null;
  }
  api.get('/rep/invite', wrap(async (req, res) => {
    const code = await codeFor(req.user);
    if (!code) return res.json({ code: null, pending: true }); // the admin has not loaded this rep's Frido Care code yet
    const st = (await store.inviteStats(code)) || {};
    res.json({ code, link: shortLink(code), stores: storeLinks(code), message: inviteMessage(code), whatsapp: whatsappUrl(code),
      opens: { total: st.total || 0, android: st.android || 0, ios: st.ios || 0 } });
  }));

  // One invite per doctor or clinic. The message carries three tracked links (Android, iPhone, brochure).
  const clicksOf = (i) => ({ play: i.clicks?.play || 0, ios: i.clicks?.ios || 0, brochure: i.clicks?.brochure || 0 });
  api.post('/rep/invites', wrap(async (req, res) => {
    const code = await codeFor(req.user);
    if (!code) return res.status(409).json({ error: 'code_not_set' });
    const b = req.body || {};
    const audience = AUDIENCES[b.audience] ? b.audience : 'solo';
    const name = cleanName(b.name);
    const to = b.phone ? phoneId(b.phone) : null;
    if (b.phone && !to) return res.status(400).json({ error: 'invalid_phone' });
    const id = BigInt('0x' + randomBytes(6).toString('hex')).toString(36).padStart(8, '0').slice(-8);
    const at = now(), day = istDay(at);
    // Sent from a visit: link the invite to that clinic and visit, so the funnel can trace it back.
    let link = {};
    if (typeof b.stopId === 'string' && b.stopId && b.stopId.length <= 200) {
      const c = await store.contact(contactIdOfStop(b.stopId));
      const onPlan = !!(await store.plan(req.user.id, day))?.stops?.some((s) => s.stopId === b.stopId);
      if (c && (onPlan || inPatch(c, req.user))) {
        const v = (await store.visitsByRep(req.user.id)).find((x) => x.day === day && x.stopId === b.stopId);
        link = { stopId: b.stopId, contactId: c.id, area: placeOf(c).area || '', ...(v ? { visitId: v.id } : {}) };
      }
    }
    const inv = { id, repId: req.user.id, repName: req.user.name || '', code, audience, name, to, at, day, clicks: {}, ...link };
    await store.createInvite(inv);
    res.json({ id, message: inviteText(inv), whatsapp: inviteWhatsapp(inv, to) });
  }));
  api.get('/rep/invites', wrap(async (req, res) => {
    const list = await store.invitesByRep(req.user.id);
    res.json({ invites: list.sort((a, b) => String(b.at).localeCompare(String(a.at))).slice(0, 50).map((i) => ({ id: i.id, name: i.name, audience: i.audience, at: i.at, clicks: clicksOf(i) })) });
  }));

  // App heartbeat: the app is open, and whether location is shared. Never a position.
  api.post('/rep/ping', wrap(async (req, res) => {
    const ping = cleanPing({ ...req.body, platform: req.body?.platform || platformOfUa(req.get('user-agent')) });
    const at = now(), s = await store.ping(req.user.id, istDay(at), ping, at);
    res.json({ ok: true, loc: s.loc });
  }));

  // Weekly points table for the team: first names and points only.
  api.get('/rep/ranks', wrap(async (req, res) => {
    const today = istDay(now()), week = weekStart(now());
    const [reps, visits] = await Promise.all([store.reps(), store.visitsSince('2000-01-01')]);
    const field = reps.filter((r) => r.active !== false && String(r.role || '').toLowerCase() !== 'admin');
    const board = weeklyBoard(visits, field, { today, week });
    res.json({ week, board: board.map((r, i) => ({ rank: i + 1, name: r.name, points: r.week, level: r.level, streak: r.streak, me: r.id === req.user.id })) });
  }));

  // ---------- admin: team ----------
  const admin = express.Router();
  admin.use(requireAdmin);

  admin.get('/reps', wrap(async (req, res) => {
    const reps = await store.reps();
    res.json({ reps: reps.map((r) => ({ id: r.id, phone: maskPhone(r.id), name: r.name || '', role: r.role || 'rep', active: r.active !== false, code: r.code || '', zones: r.zones || [], localities: r.localities || [], targets: r.targets || {}, calendar: r.calendar || {} })), zones: ZONES, weekdays: WEEKDAYS });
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
    if (b.calendar !== undefined) data.calendar = cleanCalendar(b.calendar);
    if (b.targets !== undefined) data.targets = {
      visitsPerDay: Math.max(1, Math.min(40, Number(b.targets.visitsPerDay) || 15)),
      onboardPerWeek: Math.max(0, Math.min(100, Number(b.targets.onboardPerWeek) || 5)),
    };
    if (b.code !== undefined && b.code !== '') {
      const code = cleanCode(b.code);
      if (!code) return res.status(400).json({ error: 'invalid_code' });
      if ((await store.reps()).some((r) => r.code === code && r.id !== id)) return res.status(409).json({ error: 'code_in_use' });
      data.code = code;
    }
    await store.saveRep(id, data);
    res.json({ ok: true, id });
  }));

  // Load the onboarding codes issued by the Frido Care backend: [{ phone, code }]. Only existing reps are updated.
  admin.post('/codes', wrap(async (req, res) => {
    const rows = Array.isArray(req.body?.codes) ? req.body.codes.slice(0, 500) : null;
    if (!rows) return res.status(400).json({ error: 'invalid_codes' });
    const reps = await store.reps(), byId = new Map(reps.map((r) => [r.id, r]));
    const taken = new Map(reps.filter((r) => r.code).map((r) => [r.code, r.id]));
    const out = { set: 0, unknownPhone: [], invalidCode: [], duplicate: [] };
    for (const row of rows) {
      const id = phoneId(row?.phone), code = cleanCode(row?.code);
      if (!id || !byId.has(id)) { out.unknownPhone.push(maskPhone(id || row?.phone)); continue; }
      if (!code) { out.invalidCode.push(maskPhone(id)); continue; }
      if (taken.has(code) && taken.get(code) !== id) { out.duplicate.push(maskPhone(id)); continue; }
      await store.saveRep(id, { code }); taken.set(code, id); out.set++;
    }
    res.json(out);
  }));

  // FieldAssist Users export → reps. apply=false previews; apply=true writes. New reps start switched off.
  admin.post('/import/fieldassist', wrap(async (req, res) => {
    let parsed;
    try { parsed = fieldUsers(String(req.body?.csv || '')); } catch (e) { return res.status(400).json({ error: e.message }); }
    const plan = importPlan(parsed, await store.reps());
    const { writes, ...preview } = plan;
    if (req.body?.apply !== true) return res.json({ ...preview, applied: false });
    for (const w of writes) await store.saveRep(w.id, w.data);
    res.json({ ...preview, applied: true });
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
        .map((v) => ({ id: v.id, at: v.at, rep: v.repName, name: v.name, area: v.area, zone: v.zone, outcome: v.outcome, lat: v.lat, lng: v.lng, flagged: v.flagged, flagReason: v.flagReason, distanceM: v.distanceM,
          summary: v.summary || '', tags: (v.tags || []).map((t) => TAGS[t] || t), photo: !!v.photo, photoStale: !!v.photoStale, maps: v.maps || null })),
    });
  }));

  // Live: who has the app open today, location on or off, day started, visits against target. No phones, no positions.
  admin.get('/live', wrap(async (req, res) => {
    const day = istDay(now());
    const [reps, sessions, plans, visits] = await Promise.all([store.reps(), store.sessionsOn(day), store.plansOn(day), store.visitsOn(day)]);
    const out = liveRows({ reps, sessions, plans, visits, now: now() });
    res.json({ day, at: now(), totals: out.totals, rows: out.rows.map(({ id, ...r }) => ({ ...r, phone: maskPhone(id) })) });
  }));

  // Lead plans: which channel works each open lead (field where a rep covers the locality, else remote), and a
  // weekly plan and target per field rep. Counts only: no names of clinics, no phone numbers.
  admin.get('/leadplan', wrap(async (req, res) => {
    const today = istDay(now());
    const [reps, contacts, visits] = await Promise.all([store.reps(), store.contacts(), store.visitsSince(daysAgo(60, now()))]);
    const p = leadPlan({ contacts, reps, visits, today });
    res.json({ ...p, week: weekStart(now()), reps: p.reps.map(({ id, ...r }) => ({ ...r, phone: maskPhone(id) })) });
  }));

  // Proof photo of one visit (admins only; the bucket itself stays private).
  admin.get('/proof/:id', wrap(async (req, res) => {
    const id = String(req.params.id || '');
    if (!/^visit-\d{14}-\d{4}$/.test(id)) return res.status(400).json({ error: 'invalid_id' });
    const v = await store.visit(id);
    const buf = v?.photo ? await store.photo(v.photo) : null;
    if (!buf) return res.status(404).json({ error: 'not_found' });
    res.set('cache-control', 'private, max-age=3600'); res.type('image/jpeg').send(buf);
  }));

  // Field review for one day (default today, at most 60 days back): each rep's plan, every visit with its proof,
  // and skipped clinics. Clinic names and summaries, never phone numbers.
  function reviewDay(q) {
    const today = istDay(now()), d = String(q.day || '');
    if (!d) return today;
    if (!DAY_RE.test(d) || d > today || d < daysAgo(60, now())) return null;
    return d;
  }
  const needsReview = (v) => !!(v.flagged || v.photoStale || !v.photo);
  const visitRow = (v) => ({ id: v.id, at: v.at, rep: v.repName, name: v.name, area: v.area, zone: v.zone, outcome: v.outcome,
    lat: v.lat, lng: v.lng, accuracy: v.accuracy ?? null, flagged: !!v.flagged, flagReason: v.flagReason || null, distanceM: v.distanceM ?? null,
    summary: v.summary || '', tags: (v.tags || []).map((t) => TAGS[t] || t), photo: !!v.photo, photoStale: !!v.photoStale, maps: v.maps || null, review: needsReview(v) });

  // ---------- Beat planner: an admin designs a rep's day and assigns it ----------
  // Today or up to 14 days ahead. The pool is every open clinic in the chosen localities that no other rep holds
  // that day, with no phone numbers; the suggestion is the best-scored ones in route order.
  const DAY_RE = /^\d{4}-\d{2}-\d{2}$/;
  const PLAN_DAYS = 14;
  function planDay(d) {
    const today = istDay(now()), max = istDay(new Date(Date.parse(now()) + PLAN_DAYS * 86400000).toISOString());
    d = String(d || today);
    return DAY_RE.test(d) && d >= today && d <= max ? d : null;
  }
  const ALL_AREAS = Object.values(ZONES.pune).flat();
  const poolRow = (s) => ({ stopId: s.stopId, name: s.name, address: s.address, area: s.area, zone: s.zone, lat: s.lat, lng: s.lng,
    segment: s.segment, mobile: s.phones.length > 0, lastVisit: s.lastVisit, revisitDue: s.revisitDue, score: s.score });
  async function beatContext(repId, day, areas) {
    const [reps, contacts, visits, plans] = await Promise.all([store.reps(), store.contacts(), store.visitsSince(daysAgo(60, now())), store.plansOn(day)]);
    const rep = reps.find((r) => r.id === repId && r.active !== false);
    if (!rep) return null;
    const plan = plans.find((p) => p.repId === repId) || null;
    const exclude = new Set([...takenByOthers(plans, repId), ...(plan?.stops || []).filter((s) => s.state !== 'open').map((s) => s.stopId)]);
    const pool = candidates(contacts, { localities: areas }, { visits, today: day, areas, exclude });
    return { rep, plan, pool, plans };
  }

  admin.get('/beat', wrap(async (req, res) => {
    const day = planDay(req.query.day);
    if (!day) return res.status(400).json({ error: 'invalid_day' });
    const reps = (await store.reps()).filter((r) => r.active !== false && String(r.role || '').toLowerCase() !== 'admin');
    const plans = await store.plansOn(day);
    const board = reps.map((r) => { const p = plans.find((x) => x.repId === r.id); return { id: r.id, name: r.name || maskPhone(r.id), localities: r.localities || [], calendar: areasFor(r, day), target: r.targets?.visitsPerDay || 15, plan: p ? { ...planSummary(p), assigned: !!p.assignedBy, auto: !!p.auto } : null }; })
      .sort((a, b) => a.name.localeCompare(b.name));
    const repId = String(req.query.rep || '');
    if (!repId) return res.json({ day, reps: board });
    const areas = String(req.query.areas || '').split(',').map((a) => a.trim()).filter((a) => ALL_AREAS.includes(a)).slice(0, 6);
    const rep = board.find((r) => r.id === repId);
    if (!rep) return res.status(404).json({ error: 'unknown_rep' });
    const use = areas.length ? areas : rep.calendar.areas.length ? rep.calendar.areas : rep.localities.filter((a) => ALL_AREAS.includes(a));
    const ctx = await beatContext(repId, day, use);
    const plan = ctx.plan;
    const size = Math.max(rep.target, 5) + 3;
    const suggest = sequence([...ctx.pool].sort((a, b) => b.score - a.score || a.name.localeCompare(b.name)).slice(0, size), null).map((s) => s.stopId);
    res.json({ day, reps: board, rep, areas: use, pool: ctx.pool.map(poolRow), suggest,
      plan: plan ? { ...planSummary(plan), stops: plan.stops.map(({ phones, ...s }) => s) } : null });
  }));

  admin.post('/beat', wrap(async (req, res) => {
    const b = req.body || {};
    const day = planDay(b.day);
    if (!day) return res.status(400).json({ error: 'invalid_day' });
    const areas = [...new Set((Array.isArray(b.areas) ? b.areas : []).map(String))].filter((a) => ALL_AREAS.includes(a)).slice(0, 6);
    const ids = [...new Set((Array.isArray(b.stopIds) ? b.stopIds : []).map(String))].slice(0, 40);
    if (!areas.length) return res.status(400).json({ error: 'invalid_areas' });
    if (!ids.length) return res.status(400).json({ error: 'no_stops' });
    const ctx = await beatContext(String(b.repId || ''), day, areas);
    if (!ctx) return res.status(404).json({ error: 'unknown_rep' });
    const byId = new Map(ctx.pool.map((s) => [s.stopId, s]));
    const missing = ids.filter((id) => !byId.has(id));
    if (missing.length) return res.status(409).json({ error: 'stops_unavailable', missing });
    let kmTotal = 0, prev = null;
    const stops = ids.map((id) => byId.get(id)).map((s) => {
      if (prev && s.lat != null && prev.lat != null) kmTotal += distanceM(prev, s) / 1000;
      if (s.lat != null) prev = s;
      return { ...s, directions: directionsUrl(s), kmFromStart: Math.round(kmTotal * 10) / 10 };
    });
    const plan = { ...makePlan({ repId: ctx.rep.id, repName: ctx.rep.name || '', day, areas, start: null, stops, at: now(), prev: ctx.plan }),
      assignedBy: req.user.name || maskPhone(req.user.id), assignedAt: now() };
    await store.savePlan(plan);
    res.json({ ok: true, plan: planSummary(plan), km: Math.round(kmTotal * 10) / 10 });
  }));

  // Auto-plan: build and assign the day's plan for every rep who has none yet, from their weekly calendar.
  admin.post('/beat/auto', wrap(async (req, res) => {
    const day = planDay(req.body?.day);
    if (!day) return res.status(400).json({ error: 'invalid_day' });
    const only = Array.isArray(req.body?.repIds) ? req.body.repIds.map(String).slice(0, 200) : null;
    const out = await runAutoPlan(store, { day, at: now(), by: 'Auto-plan, ' + (req.user.name || maskPhone(req.user.id)), since: daysAgo(60, now()), only });
    res.json({ day, results: out.results, assigned: out.plans.length });
  }));
  // The morning run (07:00 IST) is off until an admin turns it on.
  admin.get('/autoplan', wrap(async (req, res) => { res.json(await autoplanSetting()); }));
  admin.post('/autoplan', wrap(async (req, res) => {
    const v = { enabled: !!req.body?.enabled, by: req.user.name || maskPhone(req.user.id), at: now() };
    await store.saveSetting('autoplan', v);
    res.json(v);
  }));
  async function autoplanSetting() { const s = (await store.setting('autoplan')) || {}; return { enabled: !!s.enabled, by: s.by || null, at: s.at || null, lastRun: s.lastRun || null }; }

  admin.get('/plans', wrap(async (req, res) => {
    const day = reviewDay(req.query);
    if (!day) return res.status(400).json({ error: 'invalid_day' });
    const plans = await store.plansOn(day);
    res.json({ day, plans: plans.map((p) => ({ rep: p.repName, areas: p.areas, startedAt: p.startedAt, restarts: p.restarts || 0, ...planSummary(p),
      skips: p.stops.filter((s) => s.state === 'skipped').map((s) => ({ name: s.name, area: s.area, reason: SKIP_REASONS[s.skipReason] || s.skipReason, note: s.skipNote || '', at: s.at || null })) }))
      .sort((a, b) => a.rep.localeCompare(b.rep)) });
  }));

  admin.get('/visits', wrap(async (req, res) => {
    const day = reviewDay(req.query);
    if (!day) return res.status(400).json({ error: 'invalid_day' });
    const rows = (await store.visitsOn(day)).sort((a, b) => String(b.at).localeCompare(String(a.at))).map(visitRow);
    const sum = { visits: rows.length, review: rows.filter((r) => r.review).length, offSite: rows.filter((r) => r.flagged).length,
      stale: rows.filter((r) => r.photoStale).length, onboarded: rows.filter((r) => r.outcome === 'onboarded').length, interested: rows.filter((r) => r.outcome === 'interested').length };
    res.json({ day, summary: sum, visits: rows.slice(0, 300) });
  }));

  // Invites sent by the team and what was opened. Shows the name the rep typed, never the number.
  admin.get('/invites', wrap(async (req, res) => {
    const list = (await store.invitesAll()).sort((a, b) => String(b.at).localeCompare(String(a.at)));
    const sum = { sent: list.length, play: 0, ios: 0, brochure: 0, anyOpen: 0 };
    for (const i of list) { const c = clicksOf(i); if (c.play) sum.play++; if (c.ios) sum.ios++; if (c.brochure) sum.brochure++; if (c.play || c.ios || c.brochure) sum.anyOpen++; }
    res.json({ summary: sum, invites: list.slice(0, 200).map((i) => ({ at: i.at, rep: i.repName, name: i.name, audience: i.audience, clicks: clicksOf(i) })) });
  }));

  // Invite funnel per rep and per day (default the last 14 days, at most 90).
  admin.get('/funnel', wrap(async (req, res) => {
    const today = istDay(now());
    const to = DAY_RE.test(String(req.query.to || '')) && req.query.to <= today ? String(req.query.to) : today;
    let from = DAY_RE.test(String(req.query.from || '')) ? String(req.query.from) : daysAgo(13, now());
    if (from > to) from = to;
    if (from < daysAgo(89, now())) from = daysAgo(89, now());
    const [invites, installs, reps] = await Promise.all([store.invitesSince(from), store.installsSince(from), store.reps()]);
    const f = inviteFunnel(invites, installs, reps, { from, to });
    res.json({ ...f, byRep: f.byRep.map(({ repId, ...r }) => r), installsLoaded: installs.length > 0 });
  }));
  // Installs and sign-ups by onboarding code and day, from the Frido Care backend: [{ code, day, installs, signups }].
  admin.post('/installs', wrap(async (req, res) => {
    const { ok, bad } = cleanInstallRows(req.body?.rows, CODE_RE);
    if (!ok.length) return res.status(400).json({ error: 'invalid_rows', bad });
    const known = new Set((await store.reps()).map((r) => r.code).filter(Boolean));
    await store.saveInstalls(ok);
    res.json({ saved: ok.length, bad, unknownCodes: [...new Set(ok.map((r) => r.code).filter((c) => !known.has(c)))] });
  }));

  // Lead map: counts and locations only, never names or phone numbers.
  admin.get('/map', wrap(async (req, res) => {
    const [contacts, visits] = await Promise.all([store.contacts(), store.visitsSince('2000-01-01')]);
    res.json(leadMap(contacts, visits));
  }));

  // ---------- admin: Source Lab ----------
  const lab = express.Router();
  lab.use(requireAdmin);

  lab.get('/', wrap(async (req, res) => {
    const env = store.labEnv();
    const [keys, usage, actors] = await Promise.all([keyStatus(env), usageNow(env), actorsNow(env)]);
    res.json({ sources: SOURCES.map(({ unitsFor, ...s }) => ({ ...s, free: s.free === Infinity ? null : s.free })), segments: SEGMENTS, zones: ZONES, keys, usage, actors, rates: DEFAULT_RATES });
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

  // Auto-scout: the goal plan plus, for each picked locality, the cheapest source that can run now.
  // Paid runs are only included up to capInr (₹). The browser then runs the steps one by one through /lab/run.
  lab.post('/autoscout', wrap(async (req, res) => {
    const text = String(req.body?.goal || '').slice(0, 200);
    if (!text.trim()) return res.status(400).json({ error: 'invalid_goal' });
    const capInr = Math.max(0, Math.min(50000, Math.round(Number(req.body?.capInr) || 0)));
    const env = store.labEnv(), g = parseGoal(text);
    const [contacts, runs, usage, keys] = await Promise.all([store.contacts(), store.runs(), usageNow(env), keyStatus(env)]);
    const plan = planGoal(g, { have: haveFor(g, contacts), scouted: scoutedForPlanner(runs, now()) });
    res.json({ plan, capInr, ...scoutSteps(plan, { usage, keys, capInr }) });
  }));

  // Enrichment: fill mobiles and emails from clinic websites, or find missing websites with SerpAPI.
  lab.get('/enrich', wrap(async (req, res) => { res.json(enrichStats(await store.contacts(), now())); }));
  lab.post('/enrich', wrap(async (req, res) => {
    const { kind, area = '', limit = 20 } = req.body || {};
    if (area && !Object.values(ZONES.pune).flat().includes(area)) return res.status(400).json({ error: 'invalid_area' });
    const by = req.user.name || maskPhone(req.user.id), at = now();
    if (kind === 'website') return res.json(await runWebsiteEnrich(store, { area, limit: Number(limit) || 20, now: at, by }));
    if (kind === 'findsite') {
      const env = store.labEnv(), keys = await rawKeys(env);
      if (!keys.SERPAPI_KEY) return res.status(409).json({ error: 'key_missing' });
      return res.json(await runFindSites(store, env, { area, limit: Number(limit) || 10, now: at, by, key: keys.SERPAPI_KEY, usageKey: usageKey() }));
    }
    res.status(400).json({ error: 'invalid_kind' });
  }));

  // Directory sources (Justdial, Practo) run a community Apify actor. An admin can swap the actor or its input.
  lab.post('/actor', wrap(async (req, res) => {
    const { source, actor, input, reset } = req.body || {};
    try { await saveActor(store.labEnv(), String(source || ''), { actor, input, reset: !!reset }); }
    catch (e) { return res.status(400).json({ error: e.message }); }
    res.json({ actors: await actorsNow(store.labEnv()) });
  }));

  // Databar: check the key and show the balance. Enrichment runs come once a Databar enrichment is chosen.
  lab.post('/databar', wrap(async (req, res) => { res.json(await databarCheck((await rawKeys(store.labEnv())).DATABAR_API_KEY)); }));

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
    const code = String(req.params.code || '');
    res.set('cache-control', 'no-store'); res.set('x-robots-tag', 'noindex');
    if (!CODE_RE.test(code)) return res.redirect(302, storeLinks('unknown').play);
    const pf = platformOf(req.get('user-agent')), l = storeLinks(code);
    Promise.resolve(store.logInviteOpen(code, pf)).catch((e) => console.error('invite log', e));
    if (pf === 'ios') return res.redirect(302, l.ios);
    if (pf === 'android') return res.redirect(302, l.play);
    res.type('html').send(landingHtml(code));
  });
  // Tracked links inside an invite: /p/ID Play Store, /a/ID App Store, /b/ID brochure.
  appX.get('/:k(p|a|b)/:id', wrap(async (req, res) => {
    res.set('cache-control', 'no-store'); res.set('x-robots-tag', 'noindex');
    const kind = KINDS[req.params.k], id = String(req.params.id || '');
    const inv = INVITE_ID_RE.test(id) ? await store.getInvite(id) : null;
    if (!inv) return res.redirect(302, kind === 'brochure' ? '/brochure/frido-care-for-physiotherapists.pdf' : kind === 'ios' ? storeLinks('unknown').ios : storeLinks('unknown').play);
    Promise.resolve(store.logInviteClick(id, kind)).catch((e) => console.error('invite click', e));
    res.redirect(302, inviteTarget(kind, inv));
  }));
  appX.use('/api', api);
  return appX;
}
