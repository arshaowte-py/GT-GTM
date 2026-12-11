import test from 'node:test';
import assert from 'node:assert/strict';
import { quote, normPhone, planWrites, docIdOf } from '../src/sourcelab.js';

test('quote: free allowance first, then paid units', () => {
  const q = quote({ seg: 'clinic', city: 'Pune', n: 500 }, { gplaces: 990 });
  const g = q.find((x) => x.id === 'gplaces');
  assert.equal(g.units, 25); assert.equal(g.freeLeft, 10); assert.equal(g.usd, 0.53);
  assert.equal(q.find((x) => x.id === 'osm').inr, 0);
  assert.equal(q.find((x) => x.id === 'serpapi').needsKey, 'SERPAPI_KEY');
});

test('phones normalise to one id; landlines are flagged', () => {
  assert.deepEqual(normPhone('+91 98220 12345'), { id: '919822012345', number: '+919822012345', type: 'mobile' });
  assert.equal(normPhone('020 2553 1234').type, 'landline');
  assert.equal(normPhone('12345'), null);
});

test('a run merges into the DB: known phones only gain a source, repeats in one run count once', () => {
  const rows = [
    { org_name: 'A Physio', phone: '9822012345', address: 'Baner', city: 'Pune', ref: 'g:1' },
    { org_name: 'A Physio dup', phone: '+91 98220 12345', address: 'Baner', city: 'Pune', ref: 'g:2' },
    { org_name: 'B Clinic', phone: '9890000000', address: 'Aundh', city: 'Pune', ref: 'g:3' },
    { org_name: 'No phone', phone: '', address: 'Wakad', city: 'Pune', ref: 'g:4' },
  ];
  const existing = new Set(['919890000000']);
  const { writes, stats } = planWrites(rows, existing, { seg: 'clinic', tab: 'Google Places', runId: 'r1', now: '2026-12-12' });
  assert.deepEqual([stats.found, stats.unique, stats.new, stats.known, stats.withPhone, stats.mobile], [4, 3, 2, 1, 2, 2]);
  assert.ok(writes.some((w) => w.transform && w.transform.document.endsWith('/919890000000')));
  assert.ok(writes.filter((w) => w.update).every((w) => w.currentDocument.exists === false));
  assert.ok(docIdOf(rows[3]).startsWith('nophone:'));
});

// ---------- GT-GTM additions ----------
import { localityOf, KEY_NAMES, planGoal, parseGoal, zoneOfArea } from '../src/sourcelab.js';

test('localityOf reads the locality from an address, longest name first', () => {
  assert.equal(localityOf('Shop 3, Pimple Saudagar, Pune 411027'), 'Pimple Saudagar');
  assert.equal(localityOf('12 Karve-Nagar Road, Pune'), 'Karve Nagar');
  assert.equal(localityOf('MG Road, Bengaluru', 'Bengaluru'), '');
  assert.equal(zoneOfArea('Pune', 'Baner'), 'West');
});

test('new contacts carry area and zone; a chain with one phone keeps far-apart places as branches', () => {
  const rows = [
    { org_name: 'Chain Baner', phone: '9811111111', address: 'Baner, Pune', city: 'Pune', lat: 18.559, lng: 73.786, ref: 'g:1' },
    { org_name: 'Chain Kothrud', phone: '9811111111', address: 'Kothrud, Pune', city: 'Pune', lat: 18.507, lng: 73.807, ref: 'g:2' },
    { org_name: 'Chain Baner again', phone: '9811111111', address: 'Baner, Pune', city: 'Pune', lat: 18.5591, lng: 73.7861, ref: 'g:3' },
  ];
  const { writes, stats } = planWrites(rows, new Set(), { seg: 'clinic', tab: 'Google Places', runId: 'r2', now: '2026-12-12' });
  assert.equal(writes.length, 1); assert.equal(stats.new, 1); assert.equal(stats.branches, 1);
  const f = writes[0].update.fields;
  assert.equal(f.area.stringValue, 'Baner'); assert.equal(f.zone.stringValue, 'West'); assert.equal(f.dnc.booleanValue, false);
  assert.equal(f.branches.arrayValue.values.length, 2);
});

test('Databar has a key slot', () => { assert.ok(KEY_NAMES.includes('DATABAR_API_KEY')); });

test('goal planner: 100 onboarded needs ~1,667 contacts, minus what the DB has', () => {
  const g = parseGoal('Onboard 100 physio clinics in Pune West this week');
  assert.deepEqual([g.goal, g.seg, g.city, g.zone], [100, 'clinic', 'Pune', 'West']);
  const p = planGoal(g, { have: 200, scouted: { Kothrud: '2026-12-10' } });
  assert.equal(p.need, 1667); assert.equal(p.gap, 1467);
  assert.ok(!p.pick.includes('Kothrud')); assert.ok(p.warn);
});
