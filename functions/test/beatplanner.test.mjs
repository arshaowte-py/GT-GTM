// Admin beat planner and the location fixes it depends on.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { createApp } from '../src/app.js';
import { fixContact } from '../src/store.js';
import { placeOf, nearestArea } from '../src/beat.js';

test('locations saved as text are read as numbers; junk becomes null', () => {
  const c = fixContact({ lat: '18.5591', lng: ' 73.7868 ', branches: [{ lat: '18.6', lng: 'x' }] });
  assert.deepEqual([c.lat, c.lng, c.branches[0].lat, c.branches[0].lng], [18.5591, 73.7868, 18.6, null]);
  assert.deepEqual([fixContact({}).lat, fixContact({ lat: '' }).lat], [null, null]);
});

test('no locality in the address: the nearest Pune locality within 3 km, never outside Pune', () => {
  assert.equal(nearestArea(18.5595, 73.787), 'Baner');
  assert.equal(nearestArea(28.675, 77.19), '');                        // Delhi
  assert.equal(nearestArea(18.70, 73.70), '');                          // inside the box, far from every locality
  assert.equal(placeOf({ city: 'Pune', address: 'Shop 4, Main Road', lat: 18.5595, lng: 73.787 }).area, 'Baner');
  assert.equal(placeOf({ city: 'Delhi', address: 'x', lat: 18.5595, lng: 73.787 }).area, '');
});

const REP = '919000000001', REP2 = '919000000002', ADMIN = '919000000009';
const users = {
  [REP]: { id: REP, role: 'rep', name: 'Asha', localities: ['Kothrud'], targets: { visitsPerDay: 2 } },
  [REP2]: { id: REP2, role: 'rep', name: 'Ravi', localities: ['Baner'], targets: {} },
  [ADMIN]: { id: ADMIN, role: 'admin', name: 'Boss', localities: [], targets: {} },
};
const mk = (id, name, lat, lng, o = {}) => ({ id, segment: 'physio_org', org_name: name, address: 'Main Road, Pune', city: 'Pune', lat, lng, phones: [{ number: '+' + id, type: 'mobile' }], status: 'Yet to call', dnc: false, ...o });
const contacts = [mk('919800000001', 'Baner A', 18.559, 73.786), mk('919800000002', 'Baner B', 18.562, 73.789), mk('919800000003', 'Baner C', 18.556, 73.784),
  mk('919800000004', 'Baner DNC', 18.558, 73.785, { dnc: true }), mk('919800000005', 'Kothrud A', 18.507, 73.807)];
const plans = {}, visits = [];
const store = {
  contacts: async () => contacts, contact: async (id) => contacts.find((c) => c.id === id) || null, dropCache() {},
  visitsSince: async () => visits, visitsByRep: async (r) => visits.filter((v) => v.repId === r), visitsOn: async () => [],
  plan: async (r, d) => plans[`${r}_${d}`] || null, savePlan: async (p) => { plans[`${p.repId}_${p.day}`] = structuredClone(p); },
  plansOn: async (d) => Object.values(plans).filter((p) => p.day === d),
  reps: async () => Object.values(users), saveRep: async () => {}, savePhoto: async () => {},
  saveVisit: async (cid, id, tp, log) => visits.push({ id, ...log }),
};
const requireUser = (req, res, next) => { const u = users[req.get('x-test-user')]; if (!u) return res.status(401).end(); req.user = u; next(); };
let server, base;
before(() => { server = createApp({ store, requireUser, now: () => '2026-12-12T06:00:00.000Z' }).listen(0); base = `http://127.0.0.1:${server.address().port}/api`; });
after(() => server.close());
const call = async (who, path, body) => { const r = await fetch(base + path, { method: body ? 'POST' : 'GET', headers: { 'x-test-user': who, 'content-type': 'application/json' }, body: body ? JSON.stringify(body) : undefined }); return { status: r.status, body: await r.json() }; };

test('admin designs a beat in any locality and assigns it; the rep gets it, can report on it, and cannot rebuild it', async () => {
  assert.equal((await call(REP, '/admin/beat')).status, 403);
  const board = await call(ADMIN, '/admin/beat?day=2026-12-13');
  assert.deepEqual(board.body.reps.map((r) => r.name), ['Asha', 'Ravi']);
  assert.equal((await call(ADMIN, '/admin/beat?day=2026-12-01')).status, 400);              // past
  assert.equal((await call(ADMIN, '/admin/beat?day=2027-02-01')).status, 400);              // too far ahead

  const g = await call(ADMIN, `/admin/beat?rep=${REP}&areas=Baner`);
  assert.deepEqual(g.body.pool.map((s) => s.name).sort(), ['Baner A', 'Baner B', 'Baner C']);   // DNC left out
  assert.ok(!JSON.stringify(g.body).includes('+91980'));                                         // no phone numbers
  assert.equal(g.body.suggest.length, 3);

  const order = ['919800000003', '919800000001'];
  assert.equal((await call(ADMIN, '/admin/beat', { repId: REP, areas: ['Baner'], stopIds: ['919800000005'] })).status, 409);   // not in Baner
  assert.equal((await call(ADMIN, '/admin/beat', { repId: REP, areas: ['Baner'], stopIds: [] })).status, 400);
  const a = await call(ADMIN, '/admin/beat', { repId: REP, areas: ['Baner'], stopIds: order });
  assert.equal(a.status, 200); assert.equal(a.body.plan.assigned, true); assert.ok(a.body.km > 0);
  const saved = plans[`${REP}_2026-12-12`];
  assert.deepEqual(saved.stops.map((s) => [s.stopId, s.seq]), [[order[0], 1], [order[1], 2]]);    // admin's order kept
  assert.equal(saved.assignedBy, 'Boss'); assert.ok(!JSON.stringify(saved).includes('+91980'));

  // Another rep cannot be given the same clinics that day.
  assert.equal((await call(ADMIN, '/admin/beat', { repId: REP2, areas: ['Baner'], stopIds: [order[0]] })).status, 409);

  const t = await call(REP, '/rep/today');
  assert.deepEqual(t.body.stops.map((s) => s.name), ['Baner C', 'Baner A']);
  assert.ok(t.body.stops[0].phones.length === 1);                                             // phones added for the rep
  assert.equal(t.body.plan.assigned, true);
  assert.equal((await call(REP, '/rep/start', { areas: ['Kothrud'] })).status, 409);           // assigned plan is kept
});
