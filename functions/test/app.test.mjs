import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { createApp } from '../src/app.js';

const REP = '919000000001', REP2 = '919000000002', ADMIN = '919000000009';
const users = {
  [REP]: { id: REP, role: 'rep', name: 'Asha', localities: ['Baner'], zones: [], targets: { visitsPerDay: 2 } },
  [REP2]: { id: REP2, role: 'rep', name: 'Ravi', localities: ['Kothrud'], zones: [], targets: {} },
  [ADMIN]: { id: ADMIN, role: 'admin', name: 'Boss', localities: [], zones: [], targets: {} },
};
const contacts = [
  { id: '919811111111', segment: 'physio_org', org_name: 'Baner Physio', address: 'Baner, Pune', city: 'Pune', lat: 18.559, lng: 73.786, phones: [{ number: '+919811111111', type: 'mobile' }], status: 'Yet to call', dnc: false },
  { id: '919822222222', segment: 'physio_org', org_name: 'Kothrud Physio', address: 'Kothrud, Pune', city: 'Pune', lat: 18.507, lng: 73.807, phones: [{ number: '+919822222222', type: 'mobile' }], status: 'Yet to call', dnc: false },
  { id: '919833333333', segment: 'physio_org', org_name: 'DNC Physio', address: 'Baner, Pune', city: 'Pune', lat: 18.56, lng: 73.786, phones: [{ number: '+919833333333', type: 'mobile' }], status: 'Yet to call', dnc: true },
];
const labStore = new Map();
const labKV = { get: async (k, t) => (labStore.has(k) ? (t === 'json' ? JSON.parse(labStore.get(k)) : labStore.get(k)) : null), put: async (k, v) => { labStore.set(k, v); }, delete: async (k) => { labStore.delete(k); } };
const visits = [], saved = [], opens = {}, sends = {}, plans = {}, photos = {};
const JPG = 'data:image/jpeg;base64,' + Buffer.concat([Buffer.from([0xff, 0xd8, 0xff, 0xe0]), Buffer.alloc(3000, 1)]).toString('base64');
const proof = (o = {}) => ({ note: 'Met the physio at the desk', photo: { data: JPG, takenAt: Date.parse('2026-12-12T05:59:00Z') }, ...o });
const store = {
  contacts: async () => contacts, dropCache() {},
  contact: async (id) => contacts.find((c) => c.id === id) || null,
  visitsSince: async (d) => visits.filter((v) => v.day >= d),
  visitsOn: async (d) => visits.filter((v) => v.day === d),
  visitsByRep: async (id) => visits.filter((v) => v.repId === id),
  saveVisit: async (cid, id, tp, log) => { saved.push({ cid, id, tp }); visits.push({ id, ...log }); },
  visit: async (id) => visits.find((v) => v.id === id) || null,
  plan: async (r, d) => plans[`${r}_${d}`] || null, savePlan: async (p) => { plans[`${p.repId}_${p.day}`] = structuredClone(p); },
  plansOn: async (d) => Object.values(plans).filter((p) => p.day === d),
  savePhoto: async (path, buf) => { photos[path] = buf; }, photo: async (path) => photos[path] || null,
  reps: async () => Object.values(users), saveRep: async (id, d) => { users[id] = { id, ...(users[id] || {}), ...d }; },
  runs: async () => [{ ok: true, area: 'Baner', at: '2026-12-10T05:00:00Z', found: 50, new: 20, by: 'x' }],
  inviteStats: async (c) => opens[c] || null, logInviteOpen: async (c, pf) => { opens[c] = opens[c] || { total: 0 }; opens[c].total++; opens[c][pf] = (opens[c][pf] || 0) + 1; },
  createInvite: async (i) => { sends[i.id] = i; }, getInvite: async (id) => sends[id] || null, logInviteClick: async (id, k) => { sends[id].clicks[k] = (sends[id].clicks[k] || 0) + 1; },
  invitesByRep: async (r) => Object.values(sends).filter((i) => i.repId === r), invitesAll: async () => Object.values(sends),
  labEnv: () => ({ DASH_KV: labKV }),
};
const settings = {}, installRows = {};
Object.assign(store, {
  setting: async (n) => settings[n] || null, saveSetting: async (n, d) => { settings[n] = { ...(settings[n] || {}), ...d }; },
  invitesSince: async (d) => Object.values(sends).filter((i) => i.day >= d),
  saveInstalls: async (rows) => { for (const r of rows) installRows[`${r.code}_${r.day}`] = r; }, installsSince: async (d) => Object.values(installRows).filter((r) => r.day >= d),
  logInviteClick: async (id, k) => { const i = sends[id]; i.clicks[k] = (i.clicks[k] || 0) + 1; i.first = i.first || {}; i.first[k] = i.first[k] || '2026-12-12T07:30:00.000Z'; },
});
const requireUser = (req, res, next) => { const u = users[req.get('x-test-user')]; if (!u) return res.status(401).json({ error: 'sign_in_required' }); req.user = u; next(); };

let server, base;
let root;
before(async () => { server = createApp({ store, requireUser, now: () => '2026-12-12T06:00:00.000Z' }).listen(0); root = `http://127.0.0.1:${server.address().port}`; base = root + '/api'; });
after(() => server.close());
const call = async (who, path, body) => {
  const r = await fetch(base + path, { method: body ? 'POST' : 'GET', headers: { 'x-test-user': who, 'content-type': 'application/json' }, body: body ? JSON.stringify(body) : undefined });
  return { status: r.status, body: await r.json() };
};

test('signed-out calls are refused', async () => { assert.equal((await call('', '/me')).status, 401); });

test('before the day starts: no list, localities from the patch are suggested', async () => {
  const r = await call(REP, '/rep/today?lat=18.55&lng=73.78');
  assert.equal(r.status, 200); assert.equal(r.body.plan, null); assert.deepEqual(r.body.stops, []);
  assert.deepEqual(r.body.suggest.map((a) => [a.area, a.open]), [['Baner', 1]]);
  assert.ok(!JSON.stringify(r.body).includes('9811111111'));
});

test('start my day: only localities in the patch; the list is saved without phones', async () => {
  assert.equal((await call(REP, '/rep/start', { areas: ['Kothrud'] })).status, 400);
  assert.equal((await call(REP, '/rep/start', { areas: [] })).status, 400);
  const s = await call(REP, '/rep/start', { areas: ['Baner'], lat: 18.55, lng: 73.78 });
  assert.equal(s.status, 200); assert.deepEqual(s.body.plan.areas, ['Baner']); assert.equal(s.body.plan.planned, 1);
  const p = plans[`${REP}_2026-12-12`];
  assert.deepEqual(p.stops.map((x) => [x.stopId, x.state]), [['919811111111', 'open']]);
  assert.ok(!JSON.stringify(p).includes('+91981'));
});

test('a rep gets only their own patch, with phones only for those stops, and never a DNC contact', async () => {
  const r = await call(REP, '/rep/today?lat=18.55&lng=73.78');
  assert.equal(r.status, 200);
  assert.deepEqual(r.body.stops.map((s) => s.name), ['Baner Physio']);
  const text = JSON.stringify(r.body);
  assert.ok(text.includes('+919811111111')); assert.ok(!text.includes('9822222222')); assert.ok(!text.includes('9833333333'));
  assert.equal(r.body.game.mission.target, 2);
});

test('a rep cannot report on another rep\'s clinic or a DNC contact', async () => {
  const fix = { lat: 18.507, lng: 73.807 };
  assert.equal((await call(REP, '/rep/visit', proof({ stopId: '919822222222', outcome: 'met', fix }))).status, 403);
  assert.equal((await call(REP, '/rep/visit', proof({ stopId: '919833333333', outcome: 'met', fix }))).status, 403);
  assert.equal((await call(REP, '/rep/visit', proof({ stopId: 'nope', outcome: 'met', fix }))).status, 403);
});

test('a visit needs a photo and a short summary', async () => {
  const fix = { lat: 18.5591, lng: 73.786 };
  assert.equal((await call(REP, '/rep/visit', { stopId: '919811111111', outcome: 'met', note: 'Met the physio at the desk', fix })).body.error, 'invalid_photo');
  assert.equal((await call(REP, '/rep/visit', proof({ stopId: '919811111111', outcome: 'met', note: 'ok', fix }))).body.error, 'invalid_summary');
});

test('a visit is saved as a touchpoint, earns points once, and leaves today\'s list', async () => {
  const r = await call(REP, '/rep/visit', proof({ stopId: '919811111111', outcome: 'onboarded', note: 'Signed up, wants brochures', tags: ['brochure', 'code'], fix: { lat: 18.5591, lng: 73.786, accuracy: 15, at: Date.parse('2026-12-12T05:59:30Z') } }));
  assert.equal(r.status, 200); assert.equal(r.body.flagged, false); assert.equal(r.body.earned, 72);
  assert.deepEqual(r.body.newBadges, ['First partner']);
  assert.equal(saved[0].cid, '919811111111'); assert.equal(saved[0].tp.status, 'Onboarded (visit)');
  assert.deepEqual(saved[0].tp.tags, ['brochure', 'code']); assert.equal(saved[0].tp.photo_stale, false);
  assert.ok(photos[saved[0].tp.proof_photo]); assert.equal(plans[`${REP}_2026-12-12`].stops[0].state, 'visited');
  assert.equal((await call(REP, '/rep/visit', proof({ stopId: '919811111111', outcome: 'met', fix: { lat: 18.5591, lng: 73.786 } }))).status, 409);
  const t = await call(REP, '/rep/today');
  assert.equal(t.body.stops.length, 0); assert.equal(t.body.done.length, 1); assert.equal(t.body.week.onboarded, 1);
});

test('ranks show names and points, no phone numbers', async () => {
  const r = await call(REP2, '/rep/ranks');
  assert.deepEqual(r.body.board.map((x) => [x.rank, x.name, x.me]), [[1, 'Asha', false], [2, 'Ravi', true]]);
  assert.ok(!/91\d{10}/.test(JSON.stringify(r.body)));
});

test('reps are kept out of admin and Source Lab', async () => {
  for (const p of ['/admin/reps', '/admin/overview', '/admin/map', '/admin/plans', '/admin/visits', '/lab', '/lab/areas', '/lab/runs']) assert.equal((await call(REP, p)).status, 403, p);
  assert.equal((await call(REP, '/lab/run', { seg: 'clinic', source: 'gplaces' })).status, 403);
  assert.equal((await call(REP, '/lab/key', { name: 'APIFY_TOKEN', value: 'x' })).status, 403);
});

test('admin: team list masks phones; overview has leaderboard and live check-ins without phones', async () => {
  const reps = await call(ADMIN, '/admin/reps');
  assert.ok(reps.body.reps.every((r) => /^•+\d{4}$/.test(r.phone)));
  const o = await call(ADMIN, '/admin/overview');
  assert.equal(o.body.live.length, 1); assert.equal(o.body.live[0].name, 'Baner Physio');
  assert.deepEqual([o.body.live[0].photo, o.body.live[0].tags, o.body.live[0].maps], [true, ['Brochure shared', 'Onboarding code shared'], 'https://www.google.com/maps?q=18.5591,73.786']);
  const img = await fetch(base + '/admin/proof/' + o.body.live[0].id, { headers: { 'x-test-user': ADMIN } });
  assert.equal(img.status, 200); assert.equal(img.headers.get('content-type'), 'image/jpeg');
  assert.equal((await fetch(base + '/admin/proof/' + o.body.live[0].id, { headers: { 'x-test-user': REP } })).status, 403);
  const plansToday = (await call(ADMIN, '/admin/plans')).body;
  assert.deepEqual([plansToday.day, plansToday.plans[0].rep, plansToday.plans[0].visited], ['2026-12-12', 'Asha', 1]);
  const vis = await call(ADMIN, '/admin/visits?day=2026-12-12');
  assert.deepEqual([vis.body.summary.visits, vis.body.summary.review, vis.body.visits[0].summary, vis.body.visits[0].photo], [1, 0, 'Signed up, wants brochures', true]);
  assert.ok(!JSON.stringify(vis.body).includes('9811111111'));
  assert.equal((await call(ADMIN, '/admin/visits?day=2026-12-13')).status, 400);   // future
  assert.equal((await call(ADMIN, '/admin/visits?day=2026-01-01')).status, 400);   // too old
  assert.equal((await call(ADMIN, '/admin/plans?day=bad')).status, 400);
  assert.equal((await call(ADMIN, '/admin/visits?day=2026-12-11')).body.summary.visits, 0);
  assert.ok(!JSON.stringify(o.body).includes('9811111111'));
});

test('admin: add a rep with a patch and targets; bad input is cleaned', async () => {
  const r = await call(ADMIN, '/admin/reps', { phone: '98765 43210', name: 'New', localities: ['Aundh', 'Mars'], zones: ['West', 'Up'], targets: { visitsPerDay: 500, onboardPerWeek: 3 } });
  assert.equal(r.body.id, '919876543210');
  assert.deepEqual([users['919876543210'].localities, users['919876543210'].zones, users['919876543210'].targets.visitsPerDay], [['Aundh'], ['West'], 40]);
  assert.equal((await call(ADMIN, '/admin/reps', { phone: '12' })).status, 400);
  assert.equal((await call(ADMIN, '/admin/reps', { id: ADMIN, role: 'rep' })).status, 400);
});

test('Source Lab: plan, quote, areas; run log hides who ran it', async () => {
  const p = await call(ADMIN, '/lab/plan', { goal: 'Onboard 10 physio clinics in Pune West' });
  assert.deepEqual([p.body.plan.need, p.body.plan.have, p.body.plan.zone], [167, 2, 'West']);
  assert.ok(!p.body.plan.pick.includes('Baner'));
  const q = await call(ADMIN, '/lab/quote', { seg: 'clinic', city: 'Pune', n: 100 });
  assert.equal(q.body.quote.find((x) => x.id === 'gplaces').inr, 0);
  assert.equal((await call(ADMIN, '/lab/areas')).body.areas.length, 37);
  assert.ok(!('by' in (await call(ADMIN, '/lab/runs')).body.runs[0]));
  assert.equal((await call(ADMIN, '/lab/run', { seg: 'clinic', source: 'nope' })).status, 400);
  assert.equal((await call(ADMIN, '/lab/run', { seg: 'clinic', source: 'gplaces', area: 'Mars' })).status, 400);
});

test('invite: pending until the admin loads the Frido Care code; then link, redirects and open counts work', async () => {
  assert.deepEqual((await call(REP, '/rep/invite')).body, { code: null, pending: true });
  assert.equal((await call(REP, '/admin/codes', { codes: [] })).status, 403);
  const load = await call(ADMIN, '/admin/codes', { codes: [{ phone: '9000000001', code: 'FC-Asha01' }, { phone: '9000000002', code: 'FC-Asha01' }, { phone: '9000000002', code: 'bad code' }, { phone: '9111111111', code: 'FC-X1' }] });
  assert.deepEqual([load.body.set, load.body.duplicate.length, load.body.invalidCode.length, load.body.unknownPhone.length], [1, 1, 1, 1]);
  const r = await call(REP, '/rep/invite');
  assert.equal(r.body.code, 'FC-Asha01'); assert.ok(r.body.link.endsWith('/i/FC-Asha01')); assert.ok(r.body.message.includes('Onboarding code: FC-Asha01'));
  const and = await fetch(root + '/i/FC-Asha01', { redirect: 'manual', headers: { 'user-agent': 'Mozilla/5.0 (Linux; Android 14)' } });
  assert.equal(and.status, 302); assert.ok(and.headers.get('location').includes('com.frido.care') && and.headers.get('location').includes('FC-Asha01'));
  const ios = await fetch(root + '/i/FC-Asha01', { redirect: 'manual', headers: { 'user-agent': 'iPhone' } });
  assert.ok(ios.headers.get('location').includes('apps.apple.com') && ios.headers.get('location').includes('ct=FC-Asha01'));
  const pc = await fetch(root + '/i/FC-Asha01', { headers: { 'user-agent': 'Macintosh' } });
  assert.equal(pc.status, 200); assert.ok((await pc.text()).includes('Google Play'));
  assert.equal((await fetch(root + '/i/<script>', { redirect: 'manual' })).status, 302);
  assert.deepEqual((await call(REP, '/rep/invite')).body.opens, { total: 3, android: 1, ios: 1 });
  assert.equal((await call(ADMIN, '/admin/reps', { id: REP2, code: 'FC-Asha01' })).status, 409);
});

test('invites: named message with Android, iPhone and brochure links; every tap is counted against that invite', async () => {
  assert.equal((await call(REP2, '/rep/invites', { name: 'X' })).status, 409); // no onboarding code yet
  const r = await call(REP, '/rep/invites', { name: 'Mehta <b>', audience: 'clinic', phone: '98111 11111' });
  assert.equal(r.status, 200);
  const m = r.body.message, id = r.body.id;
  assert.ok(m.startsWith('Hello Mehta b team,')); assert.ok(m.includes(`Android: https://fridocare-gt.web.app/p/${id}`) && m.includes(`iPhone: https://fridocare-gt.web.app/a/${id}`) && m.includes(`Brochure: https://fridocare-gt.web.app/b/${id}`) && m.includes('Onboarding code: FC-Asha01'));
  assert.ok(r.body.whatsapp.startsWith('https://wa.me/919811111111?text='));
  assert.equal((await call(REP, '/rep/invites', { phone: '12' })).status, 400);
  const go = (k) => fetch(`${root}/${k}/${id}`, { redirect: 'manual' });
  const p = await go('p'); assert.equal(p.status, 302); assert.ok(p.headers.get('location').includes('com.frido.care') && decodeURIComponent(p.headers.get('location')).includes('utm_content=' + id));
  assert.ok((await go('a')).headers.get('location').includes('apps.apple.com'));
  assert.ok((await go('b')).headers.get('location').endsWith('/brochure/frido-care-for-clinics.pdf')); await go('b');
  assert.equal((await fetch(root + '/b/nope12', { redirect: 'manual' })).status, 302);
  const mine = await call(REP, '/rep/invites');
  assert.deepEqual(mine.body.invites[0].clicks, { play: 1, ios: 1, brochure: 2 }); assert.ok(!JSON.stringify(mine.body).includes('9811111111'));
  assert.equal((await call(REP, '/admin/invites')).status, 403);
  const all = await call(ADMIN, '/admin/invites');
  assert.deepEqual([all.body.summary.sent, all.body.summary.anyOpen, all.body.summary.brochure], [1, 1, 1]); assert.ok(!JSON.stringify(all.body).includes('9811111111'));
});

test('weekly calendar: an admin sets it, unknown localities are dropped; the beat board and rep app show today\'s', async () => {
  const r = await call(ADMIN, '/admin/reps', { id: REP2, calendar: { mon: ['Kothrud', 'Mars'], sat: ['Kothrud'], xyz: ['Baner'] } });
  assert.equal(r.status, 200); assert.deepEqual(users[REP2].calendar, { mon: ['Kothrud'], sat: ['Kothrud'] });
  assert.equal((await call(REP2, '/admin/reps', { id: REP2, calendar: {} })).status, 403);
  const list = await call(ADMIN, '/admin/reps');
  assert.deepEqual(list.body.reps.find((x) => x.id === REP2).calendar, { mon: ['Kothrud'], sat: ['Kothrud'] });
  const board = await call(ADMIN, '/admin/beat?day=2026-12-12');                     // a Saturday
  assert.deepEqual(board.body.reps.find((x) => x.id === REP2).calendar, { areas: ['Kothrud'], from: 'calendar' });
  assert.deepEqual((await call(ADMIN, '/admin/beat?day=2026-12-13')).body.reps.find((x) => x.id === REP2).calendar, { areas: [], from: 'off' });
  assert.deepEqual((await call(REP2, '/rep/today')).body.calendar, { from: 'calendar', areas: ['Kothrud'] });
});

test('auto-plan: plans every rep without a plan from the calendar, leaves started and assigned reps alone', async () => {
  assert.equal((await call(REP, '/admin/beat/auto', { day: '2026-12-12' })).status, 403);
  assert.equal((await call(ADMIN, '/admin/beat/auto', { day: '2026-11-01' })).status, 400);
  const r = await call(ADMIN, '/admin/beat/auto', { day: '2026-12-12' });
  assert.equal(r.status, 200); assert.equal(r.body.assigned, 1);
  const by = Object.fromEntries(r.body.results.map((x) => [x.repId, x.status]));
  assert.deepEqual([by[REP], by[REP2], by[ADMIN]], ['started', 'assigned', undefined]);   // admins are never planned
  const p = plans[`${REP2}_2026-12-12`];
  assert.ok(p.auto && p.assignedBy.startsWith('Auto-plan')); assert.deepEqual(p.stops.map((s) => s.stopId), ['919822222222']);
  assert.ok(!JSON.stringify(p).includes('+91982'));
  assert.equal((await call(ADMIN, '/admin/beat/auto', { day: '2026-12-12' })).body.results.find((x) => x.repId === REP2).status, 'already_assigned');
  assert.equal((await call(ADMIN, '/admin/beat/auto', { day: '2026-12-13' })).body.results.find((x) => x.repId === REP2).status, 'day_off');
  assert.equal((await call(REP2, '/rep/start', { areas: ['Kothrud'] })).status, 409);   // the assigned plan stays
  assert.deepEqual((await call(ADMIN, '/admin/autoplan')).body.enabled, false);
  assert.equal((await call(ADMIN, '/admin/autoplan', { enabled: true })).body.enabled, true);
  assert.equal(settings.autoplan.enabled, true);
});

test('invite funnel: invites sent from a visit are linked to it; installs by code complete the funnel', async () => {
  const r = await call(REP, '/rep/invites', { name: 'Baner Physio', audience: 'clinic', stopId: '919811111111' });
  assert.equal(r.status, 200);
  const inv = sends[r.body.id];
  assert.deepEqual([inv.stopId, inv.contactId, inv.area, !!inv.visitId], ['919811111111', '919811111111', 'Baner', true]);
  const other = await call(REP, '/rep/invites', { name: 'X', stopId: '919822222222' });   // not this rep's clinic: sent, not linked
  assert.equal(other.status, 200); assert.equal(sends[other.body.id].stopId, undefined);
  await fetch(`${root}/b/${r.body.id}`, { redirect: 'manual' });
  assert.equal(sends[r.body.id].first.brochure, '2026-12-12T07:30:00.000Z');
  const bad = await call(ADMIN, '/admin/installs', { rows: [{ code: 'nope code', day: '2026-12-12', installs: 1 }] });
  assert.equal(bad.status, 400);
  const ins = await call(ADMIN, '/admin/installs', { rows: [{ code: 'FC-Asha01', day: '2026-12-12', installs: 3, signups: 1 }, { code: 'FC-Asha01', day: '12/12/2026', installs: 1 }, { code: 'FC-Nobody', day: '2026-12-11', installs: 1, signups: 0 }] });
  assert.deepEqual([ins.body.saved, ins.body.bad, ins.body.unknownCodes], [2, [2], ['FC-Nobody']]);
  assert.equal((await call(REP, '/admin/funnel')).status, 403);
  const f = (await call(ADMIN, '/admin/funnel')).body;
  assert.deepEqual([f.from, f.to, f.installsLoaded], ['2026-11-29', '2026-12-12', true]);
  assert.deepEqual([f.totals.sent, f.totals.fromVisit, f.totals.brochure, f.totals.installs, f.totals.signups], [3, 1, 2, 4, 1]);
  const asha = f.byRep.find((x) => x.name === 'Asha');
  assert.deepEqual([asha.sent, asha.installs, asha.repId], [3, 3, undefined]);
  assert.ok(!/91\d{10}/.test(JSON.stringify(f)));
});

test('Source Lab Phase 2: auto-scout steps, enrichment counts, actor settings, Databar without a key; admins only', async () => {
  assert.equal((await call(REP, '/lab/autoscout', { goal: 'x' })).status, 403);
  const a = await call(ADMIN, '/lab/autoscout', { goal: 'Onboard 20 physio clinics in Baner', capInr: 0 });
  assert.equal(a.status, 200); assert.deepEqual(a.body.plan.pick, ['Baner']); assert.deepEqual(a.body.steps.map((s) => s.source), ['gplaces']); assert.equal(a.body.inr, 0);
  assert.equal((await call(ADMIN, '/lab/autoscout', {})).status, 400);
  const e = await call(ADMIN, '/lab/enrich');
  assert.equal(e.status, 200); assert.ok('website' in e.body && 'findsite' in e.body);
  assert.equal((await call(ADMIN, '/lab/enrich', { kind: 'nope' })).status, 400);
  assert.equal((await call(ADMIN, '/lab/enrich', { kind: 'website', area: 'Mars' })).status, 400);
  assert.equal((await call(ADMIN, '/lab/enrich', { kind: 'findsite' })).status, 409);           // no SerpAPI key
  assert.equal((await call(ADMIN, '/lab/actor', { source: 'justdial', actor: 'bad' })).status, 400);
  const ac = await call(ADMIN, '/lab/actor', { source: 'practo', actor: 'me/practo-x', input: { city: '{citylc}' } });
  assert.equal(ac.status, 200); assert.equal(ac.body.actors.practo.actor, 'me/practo-x');
  assert.deepEqual((await call(ADMIN, '/lab/databar', {})).body, { ok: false, error: 'no_key' });
  const lab = await call(ADMIN, '/lab');
  assert.ok(lab.body.sources.some((s) => s.id === 'justdial') && lab.body.actors.justdial.actor);
});
