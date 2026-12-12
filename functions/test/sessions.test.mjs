import { test } from 'node:test';
import assert from 'node:assert/strict';
import { cleanPing, platformOfUa, mergeSession, statusOf, liveRows } from '../src/sessions.js';
import { createApp } from '../src/app.js';

test('cleanPing keeps only known values and never a position', () => {
  const p = cleanPing({ loc: 'on', platform: 'android', ev: 'open', version: '2.0.1', lat: 18.5, lng: 73.8, standalone: true });
  assert.deepEqual(p, { loc: 'on', platform: 'android', ev: 'open', version: '2.0.1', standalone: true });
  assert.deepEqual(cleanPing({ loc: 'maybe', platform: 'nokia', ev: 'x', version: 'a b <c>' }), { loc: 'unknown', platform: 'other', ev: 'tick', version: '', standalone: false });
});

test('platform from the user agent', () => {
  assert.equal(platformOfUa('Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X)'), 'iphone');
  assert.equal(platformOfUa('Mozilla/5.0 (Linux; Android 14; Pixel 8)'), 'android');
  assert.equal(platformOfUa('Mozilla/5.0 (Macintosh; Intel Mac OS X 14_0)'), 'desktop');
  assert.equal(platformOfUa(''), 'other');
});

test('mergeSession counts opens and logs location changes only when they change', () => {
  const k = { repId: 'r1', day: '2026-12-12' };
  let s = mergeSession(null, cleanPing({ loc: 'on', ev: 'open' }), { ...k, at: '2026-12-12T03:30:00Z' });
  s = mergeSession(s, cleanPing({ loc: 'on', ev: 'tick' }), { ...k, at: '2026-12-12T03:35:00Z' });
  s = mergeSession(s, cleanPing({ loc: 'off', ev: 'loc' }), { ...k, at: '2026-12-12T03:36:00Z' });
  s = mergeSession(s, cleanPing({ loc: 'off', ev: 'tick' }), { ...k, at: '2026-12-12T03:41:00Z' });
  assert.equal(s.first_at, '2026-12-12T03:30:00Z');
  assert.equal(s.last_at, '2026-12-12T03:41:00Z');
  assert.equal(s.opens, 1);
  assert.equal(s.pings, 4);
  assert.equal(s.loc, 'off');
  assert.equal(s.loc_since, '2026-12-12T03:36:00Z');
  assert.deepEqual(s.loc_changes.map((c) => c.loc), ['on', 'off']);
});

test('the change log is capped', () => {
  let s = null;
  for (let i = 0; i < 100; i++) s = mergeSession(s, cleanPing({ loc: i % 2 ? 'on' : 'off' }), { repId: 'r', day: 'd', at: `2026-12-12T03:${String(i % 60).padStart(2, '0')}:00Z` });
  assert.equal(s.loc_changes.length, 40);
});

test('status: online within 10 minutes, idle within the hour, else offline', () => {
  const now = '2026-12-12T06:00:00Z';
  assert.equal(statusOf('2026-12-12T05:55:00Z', now), 'online');
  assert.equal(statusOf('2026-12-12T05:30:00Z', now), 'idle');
  assert.equal(statusOf('2026-12-12T04:00:00Z', now), 'offline');
  assert.equal(statusOf(null, now), 'offline');
});

test('liveRows: field reps only, online first, totals', () => {
  const reps = [{ id: 'a', name: 'Asha', targets: { visitsPerDay: 10 } }, { id: 'b', name: 'Ravi' }, { id: 'c', name: 'Boss', role: 'Admin' }, { id: 'd', name: 'Gone', active: false }];
  const sessions = [{ repId: 'b', last_at: '2026-12-12T05:58:00Z', first_at: '2026-12-12T03:00:00Z', loc: 'off', loc_since: '2026-12-12T05:00:00Z', loc_changes: [{ loc: 'on' }, { loc: 'off' }], opens: 2, platform: 'android', version: '2' },
    { repId: 'a', last_at: '2026-12-12T05:20:00Z', first_at: '2026-12-12T03:00:00Z', loc: 'on', loc_changes: [{ loc: 'on' }], opens: 1 }];
  const out = liveRows({ reps, sessions, plans: [{ repId: 'a', startedAt: '2026-12-12T03:10:00Z', areas: ['Baner'] }], visits: [{ repId: 'a' }, { repId: 'a' }], now: '2026-12-12T06:00:00Z' });
  assert.deepEqual(out.rows.map((r) => r.name), ['Ravi', 'Asha']);
  assert.equal(out.rows[0].status, 'online');
  assert.equal(out.rows[0].offCount, 1);
  assert.equal(out.rows[1].status, 'idle');
  assert.equal(out.rows[1].visits, 2);
  assert.equal(out.rows[1].target, 10);
  assert.deepEqual(out.totals, { reps: 2, online: 1, opened: 2, locOff: 1, started: 1, visits: 2 });
});

test('API: a rep pings, an admin sees the Live row; reps cannot read Live', async () => {
  const users = { '919000000001': { id: '919000000001', role: 'rep', name: 'Asha', targets: {} }, '919000000009': { id: '919000000009', role: 'admin', name: 'Boss' } };
  const sessions = {};
  const store = {
    reps: async () => Object.values(users), plansOn: async () => [], visitsOn: async () => [],
    ping: async (repId, day, p, at) => (sessions[`${repId}_${day}`] = mergeSession(sessions[`${repId}_${day}`], p, { repId, day, at })),
    sessionsOn: async (day) => Object.values(sessions).filter((s) => s.day === day),
  };
  const requireUser = (req, res, next) => { const u = users[req.get('x-test-user')]; if (!u) return res.status(401).json({}); req.user = u; next(); };
  const server = createApp({ store, requireUser, now: () => '2026-12-12T06:00:00.000Z' }).listen(0);
  const base = `http://127.0.0.1:${server.address().port}/api`;
  const call = async (who, path, body, ua = 'Mozilla/5.0 (Linux; Android 14)') => { const r = await fetch(base + path, { method: body ? 'POST' : 'GET', headers: { 'x-test-user': who, 'content-type': 'application/json', 'user-agent': ua }, body: body ? JSON.stringify(body) : undefined }); return { status: r.status, body: await r.json() }; };
  try {
    const p = await call('919000000001', '/rep/ping', { loc: 'off', ev: 'open', lat: 1, lng: 2 });
    assert.equal(p.status, 200);
    assert.equal(p.body.loc, 'off');
    const s = Object.values(sessions)[0];
    assert.equal(s.platform, 'android');
    assert.equal(s.lat, undefined);
    assert.equal((await call('919000000001', '/admin/live')).status, 403);
    const l = await call('919000000009', '/admin/live');
    assert.equal(l.status, 200);
    assert.equal(l.body.rows.length, 1);
    assert.equal(l.body.rows[0].status, 'online');
    assert.equal(l.body.rows[0].loc, 'off');
    assert.match(l.body.rows[0].phone, /0001$/);
    assert.equal(l.body.rows[0].id, undefined);
    assert.equal(l.body.totals.locOff, 1);
  } finally { server.close(); }
});
