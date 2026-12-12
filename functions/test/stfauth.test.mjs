import { test } from 'node:test';
import assert from 'node:assert/strict';
import { handle, sign } from '../src/stf-core/otp-core.mjs';
import { makeStfVerifier, isStfToken, STF_PORTAL_ID } from '../src/stfsession.js';
import { makeRequireUser } from '../src/auth.js';

const SECRET = 'x'.repeat(40);
const mem = () => { const m = new Map(); return { get: async (k) => (m.has(k) ? structuredClone(m.get(k)) : null), set: async (k, v) => { m.set(k, structuredClone(v)); }, del: async (k) => { m.delete(k); }, m }; };
const cfg = { portalId: STF_PORTAL_ID, portalName: 'Frido Care Field Admin', portalUrl: 'https://fridocare-gt.web.app', sessionSecret: SECRET,
  seedUsers: [{ email: 'arsh.a@myfrido.com', role: 'super_admin' }] };
const sent = [];
const testMailer = { mode: 'test', send: async (m) => { sent.push(m); } };
const call = (storage, action, body, headers = {}) => handle({ method: body ? 'POST' : 'GET', action, query: {}, body, headers }, { storage, mailer: testMailer, config: cfg });
const run = (mw, auth) => new Promise((ok) => {
  const req = { get: (h) => (h === 'authorization' ? auth : undefined) }, res = { status(c) { this.c = c; return this; }, json(b) { ok({ status: this.c, body: b }); } };
  mw(req, res, () => ok({ status: 200, user: req.user }));
});

test('STF tokens are told apart from Firebase ID tokens', () => {
  assert.ok(isStfToken(sign({ a: 1 }, SECRET))); assert.ok(!isStfToken('a.b.c')); assert.ok(!isStfToken(''));
});

test('email sign-in end to end: code → session → admin on gtApi; removal cuts access at once', async () => {
  const storage = mem();
  // Only @myfrido.com; a listed super admin gets a code (test mailer shows it), a stranger becomes an access request.
  assert.equal(JSON.parse((await call(storage, 'request-code', { email: 'someone@gmail.com' })).body).error, 'domain');
  const r = JSON.parse((await call(storage, 'request-code', { email: 'arsh.a@myfrido.com' })).body);
  assert.equal(r.status, 'code_sent'); assert.match(r.testCode, /^\d{6}$/);
  const pend = JSON.parse((await call(storage, 'request-code', { email: 'new.person@myfrido.com' })).body);
  assert.equal(pend.status, 'pending'); assert.ok(sent.some((m) => m.to[0] === 'arsh.a@myfrido.com' && /Access request/.test(m.subject)));
  const bad = JSON.parse((await call(storage, 'verify-code', { email: 'arsh.a@myfrido.com', code: '000000' === r.testCode ? '111111' : '000000' })).body);
  assert.equal(bad.error, 'wrong');
  const ok = JSON.parse((await call(storage, 'verify-code', { email: 'arsh.a@myfrido.com', code: r.testCode })).body);
  assert.ok(ok.token && isStfToken(ok.token)); assert.equal(ok.user.role, 'super_admin');

  const mw = makeRequireUser({ verify: async () => { throw new Error('not a firebase token'); }, lookup: async () => null, stf: makeStfVerifier({ storage, secret: () => SECRET }) });
  const a = await run(mw, 'Bearer ' + ok.token);
  assert.equal(a.status, 200); assert.deepEqual([a.user.role, a.user.email, a.user.stfRole, a.user.id], ['admin', 'arsh.a@myfrido.com', 'super_admin', 'mail:arsh.a@myfrido.com']);
  // Another portal's session, or a tampered one, is refused.
  assert.equal((await run(mw, 'Bearer ' + sign({ typ: 'session', email: 'arsh.a@myfrido.com', portal: 'other', exp: Date.now() + 1e6 }, SECRET))).status, 401);
  assert.equal((await run(mw, 'Bearer ' + ok.token.slice(0, -2) + 'xx')).status, 401);
  // Approve the newcomer from the panel API, then remove them: their session stops working at once.
  assert.equal((await call(storage, 'admin', { op: 'decide', email: 'new.person@myfrido.com', d: 'approve' }, { authorization: 'Bearer ' + ok.token })).status, 200);
  const nt = sign({ typ: 'session', email: 'new.person@myfrido.com', portal: STF_PORTAL_ID, exp: Date.now() + 1e6 }, SECRET);
  assert.equal((await run(mw, 'Bearer ' + nt)).status, 200);
  assert.equal((await call(storage, 'admin', { op: 'remove', email: 'new.person@myfrido.com' }, { authorization: 'Bearer ' + ok.token })).status, 200);
  assert.equal((await run(mw, 'Bearer ' + nt)).status, 401);
  // No session secret configured → email sessions are refused, never accepted.
  const off = makeRequireUser({ verify: async () => null, lookup: async () => null, stf: makeStfVerifier({ storage, secret: () => '' }) });
  assert.equal((await run(off, 'Bearer ' + ok.token)).status, 401);
});

test('phone sign-in still works as before', async () => {
  const mw = makeRequireUser({ verify: async () => ({ phone_number: '+919000000001', uid: 'u1' }), lookup: async () => ({ role: 'Admin', name: 'Boss' }), stf: async () => null });
  const a = await run(mw, 'Bearer h.p.s');
  assert.deepEqual([a.status, a.user.role, a.user.id], [200, 'admin', '919000000001']);
});
