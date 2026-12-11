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
const visits = [], saved = [], opens = {};
const store = {
  contacts: async () => contacts, dropCache() {},
  contact: async (id) => contacts.find((c) => c.id === id) || null,
  visitsSince: async (d) => visits.filter((v) => v.day >= d),
  visitsByRep: async (id) => visits.filter((v) => v.repId === id),
  saveVisit: async (cid, id, tp, log) => { saved.push({ cid, id, tp }); visits.push(log); },
  reps: async () => Object.values(users), saveRep: async (id, d) => { users[id] = { id, ...(users[id] || {}), ...d }; },
  runs: async () => [{ ok: true, area: 'Baner', at: '2026-12-10T05:00:00Z', found: 50, new: 20, by: 'x' }],
  inviteStats: async (c) => opens[c] || null, logInviteOpen: async (c, pf) => { opens[c] = opens[c] || { total: 0 }; opens[c].total++; opens[c][pf] = (opens[c][pf] || 0) + 1; },
  labEnv: () => ({ DASH_KV: { get: async () => null, put: async () => {}, delete: async () => {} } }),
};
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
  assert.equal((await call(REP, '/rep/visit', { stopId: '919822222222', outcome: 'met', fix })).status, 403);
  assert.equal((await call(REP, '/rep/visit', { stopId: '919833333333', outcome: 'met', fix })).status, 403);
  assert.equal((await call(REP, '/rep/visit', { stopId: 'nope', outcome: 'met', fix })).status, 403);
});

test('a visit is saved as a touchpoint, earns points once, and leaves today\'s list', async () => {
  const r = await call(REP, '/rep/visit', { stopId: '919811111111', outcome: 'onboarded', note: 'Signed up, wants brochures', fix: { lat: 18.5591, lng: 73.786, accuracy: 15 } });
  assert.equal(r.status, 200); assert.equal(r.body.flagged, false); assert.equal(r.body.earned, 72);
  assert.deepEqual(r.body.newBadges, ['First partner']);
  assert.equal(saved[0].cid, '919811111111'); assert.equal(saved[0].tp.status, 'Onboarded (visit)');
  assert.equal((await call(REP, '/rep/visit', { stopId: '919811111111', outcome: 'met', fix: { lat: 18.5591, lng: 73.786 } })).status, 409);
  const t = await call(REP, '/rep/today');
  assert.equal(t.body.stops.length, 0); assert.equal(t.body.done.length, 1); assert.equal(t.body.week.onboarded, 1);
});

test('ranks show names and points, no phone numbers', async () => {
  const r = await call(REP2, '/rep/ranks');
  assert.deepEqual(r.body.board.map((x) => [x.rank, x.name, x.me]), [[1, 'Asha', false], [2, 'Ravi', true]]);
  assert.ok(!/91\d{10}/.test(JSON.stringify(r.body)));
});

test('reps are kept out of admin and Source Lab', async () => {
  for (const p of ['/admin/reps', '/admin/overview', '/lab', '/lab/areas', '/lab/runs']) assert.equal((await call(REP, p)).status, 403, p);
  assert.equal((await call(REP, '/lab/run', { seg: 'clinic', source: 'gplaces' })).status, 403);
  assert.equal((await call(REP, '/lab/key', { name: 'APIFY_TOKEN', value: 'x' })).status, 403);
});

test('admin: team list masks phones; overview has leaderboard and live check-ins without phones', async () => {
  const reps = await call(ADMIN, '/admin/reps');
  assert.ok(reps.body.reps.every((r) => /^•+\d{4}$/.test(r.phone)));
  const o = await call(ADMIN, '/admin/overview');
  assert.equal(o.body.live.length, 1); assert.equal(o.body.live[0].name, 'Baner Physio');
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

test('invite: a rep gets a code and link; the public short link redirects by phone type and counts opens', async () => {
  const r = await call(REP, '/rep/invite');
  assert.equal(r.body.code, 'ASHA001'); assert.equal(users[REP].code, 'ASHA001');
  assert.ok(r.body.link.endsWith('/i/ASHA001')); assert.ok(r.body.whatsapp.startsWith('https://wa.me/?text='));
  const and = await fetch(root + '/i/asha001', { redirect: 'manual', headers: { 'user-agent': 'Mozilla/5.0 (Linux; Android 14)' } });
  assert.equal(and.status, 302); assert.ok(and.headers.get('location').includes('com.frido.care') && and.headers.get('location').includes('ASHA001'));
  const ios = await fetch(root + '/i/ASHA001', { redirect: 'manual', headers: { 'user-agent': 'iPhone' } });
  assert.ok(ios.headers.get('location').includes('apps.apple.com') && ios.headers.get('location').includes('ct=ASHA001'));
  const pc = await fetch(root + '/i/ASHA001', { headers: { 'user-agent': 'Macintosh' } });
  assert.equal(pc.status, 200); assert.ok((await pc.text()).includes('Google Play'));
  assert.equal((await fetch(root + '/i/<script>', { redirect: 'manual' })).status, 302);
  const again = await call(REP, '/rep/invite');
  assert.deepEqual(again.body.opens, { total: 3, android: 1, ios: 1 });
});
