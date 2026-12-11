import { test } from 'node:test';
import assert from 'node:assert/strict';
import { makeRequireUser, requireAdmin } from '../src/auth.js';

function run(mw, headers = {}) {
  return new Promise((resolve) => {
    const req = { get: (h) => headers[h.toLowerCase()] };
    const res = { status(c) { this.c = c; return this; }, json(b) { resolve({ status: this.c, body: b, req }); } };
    mw(req, res, () => resolve({ status: 200, req }));
  });
}
const users = { '919876543210': { role: 'rep', name: 'R', localities: ['Kothrud'] },
                '919999999999': { role: 'rep', active: false } };
const mw = makeRequireUser({
  verify: async (t) => { if (t === 'bad') throw new Error('x'); return { uid: 'u', phone_number: t }; },
  lookup: async (id) => users[id] || null,
});

test('no token → 401', async () => {
  assert.equal((await run(mw)).status, 401);
});
test('bad token → 401', async () => {
  assert.equal((await run(mw, { authorization: 'Bearer bad' })).status, 401);
});
test('unregistered or inactive phone → 403', async () => {
  assert.equal((await run(mw, { authorization: 'Bearer +918888888888' })).status, 403);
  assert.equal((await run(mw, { authorization: 'Bearer +919999999999' })).status, 403);
});
test('registered rep passes with role and localities', async () => {
  const r = await run(mw, { authorization: 'Bearer +919876543210' });
  assert.equal(r.status, 200);
  assert.equal(r.req.user.role, 'rep');
  assert.deepEqual(r.req.user.localities, ['Kothrud']);
});
test('requireAdmin blocks reps', async () => {
  const r = await run(requireAdmin, {});
  assert.equal(r.status, 403);
});
