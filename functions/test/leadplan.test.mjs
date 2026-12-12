import { test } from 'node:test';
import assert from 'node:assert/strict';
import { channelOf, workDaysOf, leadPlan } from '../src/leadplan.js';

const mob = (n) => [{ number: '+9198' + n, type: 'mobile' }];
const c = (id, area, o = {}) => ({ id, segment: 'physio_org', org_name: id, address: `${area}, Pune`, city: 'Pune', area, phones: mob('11111111'), status: 'Yet to call', dnc: false, ...o });

test('channel: field where a rep covers, else opt-in rules; corporate apart; dnc and converted dropped', () => {
  const covered = new Set(['Baner']);
  assert.equal(channelOf(c('a', 'Baner'), covered), 'field');
  assert.equal(channelOf(c('b', 'Kharadi'), covered), 'optin');
  assert.equal(channelOf(c('c', 'Kharadi', { wa_optin: true }), covered), 'whatsapp');
  assert.equal(channelOf(c('d', 'Kharadi', { phones: [] }), covered), 'hold');
  assert.equal(channelOf(c('e', 'Kharadi', { segment: 'corporate' }), covered), 'corporate');
  assert.equal(channelOf(c('f', 'Baner', { dnc: true }), covered), null);
  assert.equal(channelOf(c('g', 'Baner', { status: 'Converted' }), covered), null);
  assert.equal(channelOf(c('h', 'Baner', { segment: 'gym' }), covered), null);
});

test('work days come from the weekly calendar, 6 without one', () => {
  assert.equal(workDaysOf({}), 6);
  assert.equal(workDaysOf({ calendar: { mon: ['Baner'], wed: ['Aundh'], fri: [] } }), 2);
});

test('weekly plan: target = per day x work days, capped by open clinics; short reps get nearby uncovered areas', () => {
  const reps = [
    { id: 'r1', name: 'Asha', role: 'rep', localities: ['Baner'], targets: { visitsPerDay: 2 }, calendar: { mon: ['Baner'], tue: ['Baner'] } },
    { id: 'r2', name: 'Boss', role: 'admin', localities: [] },   // an admin with no patch is not in the field
  ];
  const contacts = [c('a', 'Baner'), c('b', 'Baner'), c('c', 'Baner'), c('d', 'Aundh'), c('e', 'Aundh'), c('f', 'Kharadi', { wa_optin: true }), c('g', 'Kharadi', { segment: 'corporate' })];
  const p = leadPlan({ contacts, reps, visits: [], today: '2026-12-12' });
  assert.equal(p.reps.length, 1);
  const r = p.reps[0];
  assert.equal(r.workDays, 2);
  assert.equal(r.target, 4);
  assert.equal(r.open, 3);
  assert.equal(r.plan, 3);
  assert.equal(r.short, 1);
  assert.deepEqual(r.add.map((x) => x.area), ['Aundh']);
  const ch = Object.fromEntries(p.channels.map((x) => [x.id, x.leads]));
  assert.deepEqual(ch, { field: 3, whatsapp: 1, optin: 2, hold: 0, corporate: 1 });
  assert.equal(p.areas.find((a) => a.area === 'Baner').channel, 'field');
  assert.deepEqual(p.areas.find((a) => a.area === 'Baner').reps, ['Asha']);
  assert.equal(p.remote[0].area, 'Aundh');
  assert.equal(p.remote.find((a) => a.area === 'Kharadi').optedIn, 1);
  assert.equal(JSON.stringify(p).includes('+9198'), false);
});
