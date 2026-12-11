import { test } from 'node:test';
import assert from 'node:assert/strict';
import { visitPoints, levelOf, repGame, weeklyBoard, POINTS } from '../src/game.js';

const v = (day, outcome = 'met', o = {}) => ({ repId: 'a', day, outcome, flagged: false, area: 'Baner', noteLen: 0, ...o });

test('points: honest visits pay, flagged ones barely do', () => {
  assert.equal(visitPoints(v('d', 'met')), 15);
  assert.equal(visitPoints(v('d', 'interested', { noteLen: 25 })), 27);
  assert.equal(visitPoints(v('d', 'onboarded')), 70);
  assert.equal(visitPoints(v('d', 'not_met')), 10);
  assert.equal(visitPoints(v('d', 'interested', { flagged: true })), 2);
  assert.equal(visitPoints(v('d', 'onboarded', { flagged: true })), 32);
});

test('levels', () => {
  assert.equal(levelOf(0).name, 'Rookie'); assert.equal(levelOf(299).next.left, 1);
  assert.equal(levelOf(300).name, 'Scout'); assert.equal(levelOf(9999).next, null);
});

test('mission bonus, streak (Sundays skipped) and badges', () => {
  // target 2 a day. Sat 12 Dec, Fri 11, Thu 10 done; Sunday 13 has nothing; Mon 14 done.
  const days = ['2026-12-10', '2026-12-11', '2026-12-12', '2026-12-14'];
  const visits = days.flatMap((d) => [v(d), v(d, 'onboarded', { area: d })]);
  const g = repGame(visits, { today: '2026-12-14', week: '2026-12-14', target: 2 });
  assert.equal(g.streak, 4);
  assert.equal(g.points.today, 15 + 70 + POINTS.missionDone);
  assert.equal(g.points.total, 4 * (15 + 70 + POINTS.missionDone));
  assert.ok(g.mission.complete);
  const earned = g.badges.filter((b) => b.earned).map((b) => b.id);
  assert.deepEqual(earned, ['first_onboard', 'perfect_day', 'explorer']);
});

test('streak holds until today is finished, and breaks on a missed day', () => {
  const g = repGame([v('2026-12-11'), v('2026-12-10')], { today: '2026-12-12', week: '2026-12-07', target: 1 });
  assert.equal(g.streak, 2);
  assert.equal(repGame([v('2026-12-09')], { today: '2026-12-12', week: '2026-12-07', target: 1 }).streak, 0);
});

test('weekly board sorts by this week\'s points', () => {
  const b = weeklyBoard([v('2026-12-12'), { ...v('2026-12-12', 'onboarded'), repId: 'b' }], [{ id: 'a', name: 'A' }, { id: 'b', name: 'B' }], { today: '2026-12-12', week: '2026-12-07' });
  assert.deepEqual(b.map((r) => r.id), ['b', 'a']);
});
