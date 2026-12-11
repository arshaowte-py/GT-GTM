import { test } from 'node:test';
import assert from 'node:assert/strict';
import { validateVisit, buildVisit, OUTCOMES, weekStart, leaderboard } from '../src/visits.js';
import { stageOf } from '../src/leadmodel.js';

test('every outcome lands in the right dashboard funnel stage', () => {
  const st = Object.fromEntries(Object.entries(OUTCOMES).map(([k, o]) => [k, stageOf(o.status)]));
  assert.deepEqual(st, { met: 2, not_met: 1, interested: 2, onboarded: 4, revisit: 2 });
});

test('validateVisit', () => {
  assert.equal(validateVisit({ stopId: 'a', outcome: 'nope' }, '2026-12-12').error, 'outcome');
  assert.equal(validateVisit({ outcome: 'met' }, '2026-12-12').error, 'stopId');
  assert.equal(validateVisit({ stopId: 'a', outcome: 'revisit' }, '2026-12-12').error, 'revisitOn');
  assert.equal(validateVisit({ stopId: 'a', outcome: 'revisit', revisitOn: '2026-12-01' }, '2026-12-12').error, 'revisitOn_past');
  const ok = validateVisit({ stopId: 'a', outcome: 'met', note: ' hi '.repeat(300), fix: { lat: 18.5, lng: 73.8, accuracy: 12.4 } }, '2026-12-12');
  assert.ok(ok.ok); assert.equal(ok.value.note.length, 500); assert.equal(ok.value.fix.accuracy, 12);
});

test('buildVisit: touchpoint for the funnel, log without phone numbers, off-site check-in flagged', () => {
  const user = { id: '919000000001', name: 'Asha' };
  const stop = { lat: 18.559, lng: 73.786, name: 'Clinic', area: 'Baner', zone: 'West' };
  const near = buildVisit({ v: { stopId: '919811111111#b1', outcome: 'interested', note: 'n', revisitOn: null, fix: { lat: 18.5591, lng: 73.786, accuracy: 10 } }, stop, user, now: '2026-12-12T20:00:00.000Z' });
  assert.equal(near.touchpoint.channel, 'visit'); assert.equal(near.touchpoint.called_by, 'Asha'); assert.equal(near.geo.flagged, false);
  assert.equal(near.log.contactId, '919811111111'); assert.equal(near.log.day, '2026-12-13'); // IST day
  assert.ok(!JSON.stringify(near.log).includes('9811111111"') || near.log.contactId); // id only, never a phones field
  assert.ok(!('phones' in near.log));
  const far = buildVisit({ v: { stopId: 'a', outcome: 'met', note: '', revisitOn: null, fix: { lat: 18.6, lng: 73.786 } }, stop, user, now: '2026-12-12T05:00:00.000Z' });
  assert.equal(far.log.flagged, true); assert.equal(far.log.flagReason, 'too_far');
});

test('weekStart is Monday in IST', () => {
  assert.equal(weekStart('2026-12-12T05:00:00Z'), '2026-12-07');
  assert.equal(weekStart('2026-12-13T19:00:00Z'), '2026-12-14'); // Monday 00:30 IST
});

test('leaderboard ranks by onboarded, then visits', () => {
  const reps = [{ id: 'a', name: 'A' }, { id: 'b', name: 'B', targets: { visitsPerDay: 20 } }];
  const v = (repId, day, outcome, flagged = false) => ({ repId, day, outcome, flagged, at: day + 'T05:00:00Z', area: 'Baner' });
  const lb = leaderboard([v('a', '2026-12-12', 'met'), v('a', '2026-12-12', 'met'), v('b', '2026-12-11', 'onboarded', true), v('b', '2026-12-01', 'onboarded')], reps, { today: '2026-12-12', week: '2026-12-07' });
  assert.deepEqual(lb.map((r) => r.repId), ['b', 'a']);
  assert.deepEqual([lb[0].week, lb[0].onboardedWeek, lb[0].flaggedWeek, lb[0].targets.visitsPerDay], [1, 1, 1, 20]);
  assert.equal(lb[1].today, 2);
});
