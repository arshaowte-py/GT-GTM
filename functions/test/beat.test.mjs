import { test } from 'node:test';
import assert from 'node:assert/strict';
import { buildBeat, inPatch, blockReason, placeOf } from '../src/beat.js';

const mob = (n) => [{ number: '+91' + n, type: 'mobile' }];
const C = (id, o = {}) => ({ id, segment: 'physio_org', org_name: 'Clinic ' + id, address: 'Baner, Pune', city: 'Pune', lat: 18.559, lng: 73.786, phones: mob('9800000000'), status: 'Yet to call', dnc: false, ...o });
const rep = { id: '919000000001', localities: ['Baner'], zones: [] };

test('placeOf: stored zone wins, else read from the address', () => {
  assert.deepEqual(placeOf({ city: 'Pune', address: 'x, Kothrud', zone: 'West Pune' }), { city: 'Pune', area: 'Kothrud', zone: 'West' });
  assert.equal(placeOf({ city: 'Pune', address: 'Wakad' }).zone, 'North');
});

test('patch: localities win, zones are the fallback, no patch means nothing', () => {
  assert.ok(inPatch(C('a'), rep));
  assert.ok(!inPatch(C('a', { address: 'Kothrud' }), rep));
  assert.ok(inPatch(C('a', { address: 'Kothrud' }), { zones: ['West'] }));
  assert.ok(!inPatch(C('a'), {}));
});

test('do-not-contact, corporates and converted partners never reach a rep', () => {
  assert.equal(blockReason(C('a', { dnc: true })), 'dnc');
  assert.equal(blockReason(C('a', { segment: 'corporate' })), 'segment');
  assert.equal(blockReason(C('a', { status: 'Onboarded' })), 'converted');
  const beat = buildBeat([C('a', { dnc: true }), C('b')], rep, { today: '2026-12-12' });
  assert.deepEqual(beat.map((s) => s.contactId), ['b']);
});

test('recently visited clinics drop off; due revisits come back first; onboarded never return', () => {
  const visits = [
    { contactId: 'a', stopId: 'a', at: '2026-12-10T05:00:00Z', outcome: 'met' },
    { contactId: 'b', stopId: 'b', at: '2026-12-10T05:00:00Z', outcome: 'revisit', revisitOn: '2026-12-12' },
    { contactId: 'c', stopId: 'c', at: '2026-11-01T05:00:00Z', outcome: 'onboarded' },
  ];
  const beat = buildBeat([C('a'), C('b'), C('c'), C('d')], rep, { visits, today: '2026-12-12' });
  assert.deepEqual(beat.map((s) => s.contactId).sort(), ['b', 'd']);
  assert.ok(beat.find((s) => s.contactId === 'b').revisitDue);
});

test('size cap, sequence numbers, directions, and only mobiles are passed on', () => {
  const many = Array.from({ length: 30 }, (_, i) => C('c' + i, { lat: 18.55 + i * 0.001, phones: [...mob('98000000' + String(i).padStart(2, '0')), { number: '+912025551234', type: 'landline' }] }));
  const beat = buildBeat(many, rep, { today: '2026-12-12', start: { lat: 18.55, lng: 73.786 } });
  assert.equal(beat.length, 18);
  assert.deepEqual(beat.map((s) => s.seq), Array.from({ length: 18 }, (_, i) => i + 1));
  assert.ok(beat.every((s) => s.phones.length === 1 && s.directions));
  assert.ok(beat[0].kmFromStart <= beat[17].kmFromStart);
});

test('a chain becomes one stop per branch', () => {
  const chain = C('919811111111', { branches: [{ name: 'Chain Baner', address: 'Baner', lat: 18.559, lng: 73.786 }, { name: 'Chain Baner 2', address: 'Baner', lat: 18.565, lng: 73.78 }] });
  const beat = buildBeat([chain], rep, { today: '2026-12-12' });
  assert.deepEqual(beat.map((s) => s.stopId).sort(), ['919811111111#b0', '919811111111#b1']);
});
