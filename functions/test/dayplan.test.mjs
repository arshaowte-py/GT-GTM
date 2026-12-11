import { test } from 'node:test';
import assert from 'node:assert/strict';
import { makePlan, appendStops, markStop, takenByOthers, ownStops, stopsForRep, planSummary, validateStart, validateSkip } from '../src/dayplan.js';
import { buildBeat, suggestAreas, nearbyStops, patchAreas, blockReason } from '../src/beat.js';

const mob = (n) => [{ number: '+91' + n, type: 'mobile' }];
const C = (id, area, lat, lng, o = {}) => ({ id, segment: 'physio_org', org_name: 'Clinic ' + id, address: `${area}, Pune`, city: 'Pune', lat, lng, phones: mob('98000000' + id.slice(-2)), status: 'Yet to call', dnc: false, ...o });
const contacts = [
  C('9100000001', 'Baner', 18.559, 73.786), C('9100000002', 'Baner', 18.561, 73.784), C('9100000003', 'Baner', 18.565, 73.780),
  C('9100000004', 'Aundh', 18.558, 73.808), C('9100000005', 'Aundh', 18.556, 73.810),
  C('9100000006', 'Kothrud', 18.507, 73.807),
];
const rep = { id: '919000000001', localities: ['Baner', 'Aundh'], zones: [] };
const today = '2026-12-12', at = '2026-12-12T04:00:00.000Z';

test('patch: own localities, else every locality of the zones', () => {
  assert.deepEqual(patchAreas(rep), ['Baner', 'Aundh']);
  assert.ok(patchAreas({ zones: ['West'] }).includes('Kothrud'));
  assert.deepEqual(patchAreas({}), []);
});

test('suggestAreas: one row per patch locality, most open stops and nearest first; due revisits weigh more', () => {
  const s = suggestAreas(contacts, rep, { today, pos: { lat: 18.559, lng: 73.786 } });
  assert.deepEqual(s.map((r) => [r.area, r.open]), [['Baner', 3], ['Aundh', 2]]);
  assert.ok(s[0].km < 0.5 && s[1].km > 1);
  const visits = [{ stopId: '9100000004', contactId: '9100000004', at: '2026-12-01T05:00:00Z', outcome: 'revisit', revisitOn: '2026-12-12' },
    { stopId: '9100000005', contactId: '9100000005', at: '2026-12-01T05:00:00Z', outcome: 'revisit', revisitOn: '2026-12-11' }];
  const s2 = suggestAreas(contacts, rep, { today, visits, pos: { lat: 18.559, lng: 73.786 } });
  assert.deepEqual(s2.map((r) => [r.area, r.due]), [['Aundh', 2], ['Baner', 0]]);
});

test('buildBeat with areas and exclude: only the chosen localities, never another rep\'s stop', () => {
  const b = buildBeat(contacts, rep, { today, areas: ['Baner'], exclude: new Set(['9100000002']), start: { lat: 18.559, lng: 73.786 } });
  assert.deepEqual(b.map((s) => s.contactId), ['9100000001', '9100000003']);
});

test('plan: saved without phones, restart keeps visited and skipped stops, phones added fresh for the rep', () => {
  const stops = buildBeat(contacts, rep, { today, areas: ['Baner'] });
  let p = makePlan({ repId: rep.id, day: today, areas: ['Baner'], start: { lat: 18.55, lng: 73.78 }, stops, at });
  assert.ok(!JSON.stringify(p).includes('+91'));
  assert.ok(p.stops.every((s) => s.state === 'open' && !('score' in s)));
  p = markStop(p, '9100000001', 'visited', { outcome: 'met' }, at);
  p = markStop(p, '9100000002', 'skipped', { skipReason: 'closed_now' }, at);
  assert.equal(markStop(p, 'nope', 'visited', {}, at), null);
  assert.deepEqual(planSummary(p), { areas: ['Baner'], startedAt: at, planned: 3, visited: 1, skipped: 1, open: 1 });
  const more = buildBeat(contacts, rep, { today, areas: ['Aundh'] });
  const p2 = makePlan({ repId: rep.id, day: today, areas: ['Aundh'], start: null, stops: more, at: '2026-12-12T08:00:00.000Z', prev: p });
  assert.deepEqual(p2.stops.map((s) => [s.contactId, s.state, s.seq]), [['9100000001', 'visited', 1], ['9100000002', 'skipped', 2], ['9100000004', 'open', 3], ['9100000005', 'open', 4]]);
  assert.equal(p2.startedAt, at); assert.equal(p2.restarts, 1);
  const byId = new Map(contacts.map((c) => [c.id, c]));
  byId.set('9100000005', { ...byId.get('9100000005'), dnc: true });
  const forRep = stopsForRep(p2, byId, blockReason);
  assert.deepEqual(forRep.map((s) => [s.contactId, s.phones[0]]), [['9100000004', '+919800000004']]);
});

test('two reps never hold the same open stop; own stops are not repeated', () => {
  const mine = makePlan({ repId: 'A', day: today, areas: ['Baner'], stops: [{ stopId: 'x', contactId: 'x' }, { stopId: 'y', contactId: 'y' }], at });
  const theirs = markStop(makePlan({ repId: 'B', day: today, areas: ['Baner'], stops: [{ stopId: 'z', contactId: 'z' }, { stopId: 'w', contactId: 'w' }], at }), 'w', 'visited', {}, at);
  assert.deepEqual([...takenByOthers([mine, theirs], 'A')], ['z']);
  assert.deepEqual([...ownStops(mine)], ['x', 'y']);
});

test('add nearby: closest located stops to where the rep stands, appended to the plan', () => {
  const near = nearbyStops(contacts, rep, { today, pos: { lat: 18.557, lng: 73.809 }, n: 2 });
  assert.deepEqual(near.map((s) => s.contactId), ['9100000004', '9100000005']);
  const p = appendStops(makePlan({ repId: 'A', day: today, areas: ['Aundh'], stops: [{ stopId: 'x', contactId: 'x' }], at }), near, at);
  assert.deepEqual(p.stops.map((s) => [s.seq, !!s.added]), [[1, false], [2, true], [3, true]]);
  assert.deepEqual(nearbyStops(contacts, rep, { today, pos: null }), []);
});

test('validate start and skip', () => {
  assert.equal(validateStart({ areas: ['Kothrud'] }, ['Baner']).error, 'not_your_area');
  assert.equal(validateStart({ areas: ['a', 'b', 'c', 'd', 'e'] }, ['a', 'b', 'c', 'd', 'e']).error, 'areas');
  assert.deepEqual(validateStart({ areas: ['Baner', 'Baner'], lat: 18.5, lng: 73.8 }, ['Baner']).value, { areas: ['Baner'], start: { lat: 18.5, lng: 73.8 } });
  assert.equal(validateStart({ areas: ['Baner'] }, ['Baner']).value.start, null);
  assert.equal(validateSkip({ stopId: 'a', reason: 'nope' }).error, 'reason');
  assert.equal(validateSkip({ stopId: 'a', reason: 'other' }).error, 'note');
  assert.ok(validateSkip({ stopId: 'a', reason: 'closed_now' }).ok);
});
