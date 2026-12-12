import { test } from 'node:test';
import assert from 'node:assert/strict';
import { weekdayOf, cleanCalendar, areasFor, autoPlanDay } from '../src/autoplan.js';

const C = (id, area, lat, lng, extra = {}) => ({ id, segment: 'physio_org', org_name: area + ' Physio ' + id.slice(-2), address: area + ', Pune', city: 'Pune', lat, lng, phones: [{ number: '+' + id, type: 'mobile' }], status: 'Yet to call', dnc: false, ...extra });
const contacts = [C('919800000001', 'Baner', 18.559, 73.786), C('919800000002', 'Baner', 18.56, 73.787), C('919800000003', 'Kothrud', 18.507, 73.807), C('919800000004', 'Baner', 18.561, 73.785, { dnc: true })];
const DAY = '2026-12-14'; // a Monday

test('weekday of a date', () => {
  assert.deepEqual(['2026-12-14', '2026-12-12', '2026-12-13'].map(weekdayOf), ['mon', 'sat', 'sun']);
});

test('calendar: only known localities, at most 4 a day, empty days dropped', () => {
  assert.deepEqual(cleanCalendar({ mon: ['Baner', 'Mars', 'Baner'], tue: [], sun: ['Aundh', 'Baner', 'Pashan', 'Wakad', 'Kothrud'], foo: ['Baner'] }),
    { mon: ['Baner'], sun: ['Aundh', 'Baner', 'Pashan', 'Wakad'] });
  assert.deepEqual(cleanCalendar(null), {});
});

test('areas for a day: calendar first, an empty day is a day off, else all localities', () => {
  assert.deepEqual(areasFor({ calendar: { mon: ['Baner'] }, localities: ['Kothrud'] }, DAY), { areas: ['Baner'], from: 'calendar' });
  assert.deepEqual(areasFor({ calendar: { tue: ['Baner'] }, localities: ['Kothrud'] }, DAY), { areas: [], from: 'off' });
  assert.deepEqual(areasFor({ calendar: {}, localities: ['Kothrud'] }, DAY), { areas: ['Kothrud'], from: 'localities' });
  assert.deepEqual(areasFor({ localities: [] }, DAY), { areas: [], from: null });
});

test('auto-plan: no clinic goes to two reps; existing plans, days off and admins are skipped', () => {
  const reps = [
    { id: 'a', name: 'Asha', localities: ['Baner'], targets: { visitsPerDay: 1 } },      // size = max(1,5)+3 = 8
    { id: 'b', name: 'Bina', calendar: { mon: ['Baner'] } },
    { id: 'c', name: 'Chirag', calendar: { tue: ['Kothrud'] } },
    { id: 'd', name: 'Dev', localities: ['Kothrud'] },
    { id: 'e', name: 'Esha', localities: [] },
    { id: 'f', name: 'Boss', role: 'Admin', localities: [] },     // admin, no patch: not field
    { id: 'h', name: 'Ira', role: 'admin', localities: ['Kothrud'] }, // admin with a patch: planned like a rep
    { id: 'g', name: 'Gone', active: false, localities: ['Kothrud'] },
  ];
  const plans = [{ repId: 'd', day: DAY, stops: [{ stopId: '919800000003', state: 'open' }] }];
  const out = autoPlanDay({ reps, contacts, visits: [], plans, day: DAY, at: '2026-12-14T01:30:00Z', by: 'Auto-plan' });
  assert.deepEqual(out.results.map((r) => [r.name, r.status]), [['Asha', 'assigned'], ['Bina', 'no_open_clinics'], ['Chirag', 'day_off'], ['Dev', 'started'], ['Esha', 'no_localities'], ['Ira', 'no_open_clinics']]);
  assert.equal(out.plans.length, 1);
  const p = out.plans[0];
  assert.deepEqual(p.stops.map((s) => s.stopId).sort(), ['919800000001', '919800000002']);   // never the DNC one
  assert.ok(p.auto && p.assignedBy === 'Auto-plan' && p.day === DAY && p.stops.every((s) => s.state === 'open' && !s.phones));
});

test('auto-plan: only the reps asked for; a recent visit keeps a clinic off the list', () => {
  const reps = [{ id: 'a', name: 'Asha', localities: ['Baner'] }, { id: 'b', name: 'Bina', localities: ['Kothrud'] }];
  const visits = [{ contactId: '919800000001', stopId: '919800000001', at: '2026-12-10T06:00:00Z', outcome: 'met' }];
  const out = autoPlanDay({ reps, contacts, visits, plans: [], day: DAY, at: 'x', by: 'y', only: ['a'] });
  assert.deepEqual(out.results.map((r) => r.repId), ['a']);
  assert.deepEqual(out.plans[0].stops.map((s) => s.stopId), ['919800000002']);
});
