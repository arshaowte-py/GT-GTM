import { test } from 'node:test';
import assert from 'node:assert/strict';
import { scoutedMap, haveFor, areaCoverage, scoutedForPlanner, leadMap } from '../src/coverage.js';

const runs = [
  { ok: true, area: 'Baner', at: '2026-12-10T05:00:00Z', found: 50, new: 20 },
  { ok: true, area: 'Baner', at: '2026-12-01T05:00:00Z', found: 40, new: 30 },
  { ok: false, area: 'Aundh', at: '2026-12-11T05:00:00Z' },
  { ok: true, area: 'Wakad', at: '2026-10-01T05:00:00Z', found: 10, new: 10 },
];
const c = (o) => ({ segment: 'physio_org', city: 'Pune', address: 'Baner', phones: [{ number: '+919800000000', type: 'mobile' }], status: 'Yet to call', ...o });

test('failed runs never count as scouted; old scouts are not "recent"', () => {
  assert.deepEqual(Object.keys(scoutedMap(runs)).sort(), ['Baner', 'Wakad']);
  assert.deepEqual(Object.keys(scoutedForPlanner(runs, '2026-12-12T00:00:00Z')), ['Baner']);
});

test('haveFor counts uncalled, contactable mobiles in the goal area only', () => {
  const contacts = [c({}), c({ dnc: true }), c({ status: 'Rejected' }), c({ phones: [] }), c({ address: 'Wakad' }), c({ segment: 'corporate' })];
  assert.equal(haveFor({ seg: 'clinic', city: 'Pune', zone: 'West', area: '' }, contacts), 1);
  assert.equal(haveFor({ seg: 'clinic', city: 'Pune', zone: '', area: '' }, contacts), 2);
});

test('area grid: one row per locality with counts and the skip flag', () => {
  const grid = areaCoverage(runs, [c({}), c({ dnc: true })], { now: '2026-12-12T00:00:00Z' });
  assert.equal(grid.length, 37);
  const baner = grid.find((a) => a.area === 'Baner');
  assert.deepEqual([baner.zone, baner.recent, baner.runs, baner.new, baner.contacts, baner.uncalledMobiles, baner.dnc], ['West', true, 2, 50, 2, 1, 1]);
  assert.equal(grid.find((a) => a.area === 'Wakad').recent, false);
  assert.equal(grid.find((a) => a.area === 'Aundh').lastScouted, null);
});

test('lead map: locality bubbles and exact points, with no names or phones', () => {
  const contacts = [
    { id: '919800000001', ...c({ org_name: 'Secret Clinic', lat: 18.55912345, lng: 73.78687654 }) },
    { id: '919800000002', ...c({ org_name: 'Other', status: 'Onboarded', dnc: true }) },
    { id: 'x3', ...c({ address: 'somewhere', phones: [] }) },
    { id: 'x4', ...c({ city: 'Mumbai', address: 'Andheri' }) },
  ];
  const m = leadMap(contacts, [{ contactId: '919800000001' }]);
  assert.deepEqual([m.totals.contacts, m.totals.placed, m.totals.exact, m.totals.visited, m.totals.dnc], [4, 2, 1, 1, 1]);
  const baner = m.areas.find((a) => a.area === 'Baner');
  assert.deepEqual([baner.contacts, baner.uncalled, baner.converted, baner.visited, baner.zone], [2, 1, 1, 1, 'West']);
  assert.deepEqual(m.points, [[18.5591, 73.7869, 'physio_org', 0, 1]]);
  assert.deepEqual(m.other.map((o) => o.name).sort(), ['Mumbai', 'Pune (no locality)']);
  const text = JSON.stringify(m); assert.ok(!text.includes('Secret') && !text.includes('9800000001'));
});
