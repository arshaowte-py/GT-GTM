import { test } from 'node:test';
import assert from 'node:assert/strict';
import { fillInput, mapDirectoryItem, scoutSteps, saveActor, actorsNow, DIRECTORY_DEFAULTS, quote } from '../src/sourcelab.js';
import { extractContacts, contactLinks, enrichTargets, enrichStats, runWebsiteEnrich, runFindSites, databarCheck, isDirectory } from '../src/enrich.js';
import { scoutedMap } from '../src/coverage.js';

const kv = () => { const m = new Map(); return { get: async (k, t) => (m.has(k) ? (t === 'json' ? JSON.parse(m.get(k)) : m.get(k)) : null), put: async (k, v) => { m.set(k, v); }, delete: async (k) => { m.delete(k); }, m }; };

test('directory actors: inputs are filled, numbers stay numbers; any common output shape maps to a row', () => {
  assert.deepEqual(fillInput(DIRECTORY_DEFAULTS.justdial.input, { q: 'Physiotherapists in Baner', city: 'Pune', n: 60 }), { searchQuery: 'Physiotherapists in Baner', city: 'Pune', maxResults: 60 });
  assert.deepEqual(fillInput({ a: ['{city}'], b: { c: 'x {area}' } }, { city: 'Pune', area: 'Aundh' }), { a: ['Pune'], b: { c: 'x Aundh' } });
  const jd = mapDirectoryItem({ name: 'Relief Physio', phone: '+91 98220 12345', address: 'Baner Road', latitude: '18.55', longitude: '73.78', url: 'https://jd/1' }, 'Pune', 'justdial');
  assert.deepEqual([jd.org_name, jd.phone, jd.lat, jd.lng, jd.ref], ['Relief Physio', '+91 98220 12345', 18.55, 73.78, 'justdial:https://jd/1']);
  const pr = mapDirectoryItem({ doctorName: 'Dr. A', clinic: { name: 'Spine Clinic', address: 'Aundh', phone: '9890000000' }, profileUrl: 'p/1' }, 'Pune', 'practo');
  assert.deepEqual([pr.org_name, pr.phone, pr.address], ['Spine Clinic', '9890000000', 'Aundh']);
  assert.equal(mapDirectoryItem({ phones: [{ number: '9811111111' }], title: 'T' }, 'Pune', 'x').phone, '9811111111');
  assert.equal(quote({ seg: 'clinic', city: 'Pune', n: 100 }).find((x) => x.id === 'practo').inr, 35); // no free allowance counted
  assert.equal(quote({ seg: 'corporate', city: 'Pune', n: 10 }).some((x) => x.id === 'practo'), false);
});

test('actor settings: validated, saved, and reset to the default', async () => {
  const env = { DASH_KV: kv() };
  await assert.rejects(saveActor(env, 'justdial', { actor: 'not an actor', input: {} }), /invalid_actor/);
  await assert.rejects(saveActor(env, 'nope', { actor: 'a/b', input: {} }), /unknown_source/);
  await assert.rejects(saveActor(env, 'justdial', { actor: 'me/jd-scraper', input: [] }), /invalid_input/);
  await saveActor(env, 'justdial', { actor: 'me/jd-scraper', input: { q: '{q}' } });
  let a = await actorsNow(env); assert.deepEqual([a.justdial.actor, a.justdial.custom, a.practo.custom], ['me/jd-scraper', true, false]);
  await saveActor(env, 'justdial', { reset: true }); a = await actorsNow(env); assert.equal(a.justdial.actor, DIRECTORY_DEFAULTS.justdial.actor);
});

test('auto-scout: free allowance first, then paid only within the cap; sources without a key are skipped', () => {
  const plan = { seg: 'clinic', pick: ['Baner', 'Aundh', 'Pashan'] };
  let r = scoutSteps(plan, { usage: {}, keys: {} });
  assert.deepEqual(r.steps.map((s) => [s.area, s.source, s.inr]), [['Baner', 'gplaces', 0], ['Aundh', 'gplaces', 0], ['Pashan', 'gplaces', 0]]);
  // Google Places allowance used up: SerpAPI (free) next, then paid Places only within the cap.
  r = scoutSteps(plan, { usage: { gplaces: 1000, serpapi: 247 }, keys: { SERPAPI_KEY: '••••' }, capInr: 10 });
  assert.equal(r.steps[0].source, 'serpapi'); assert.equal(r.steps[0].inr, 0);       // 3 searches, 3 free left
  assert.ok(r.steps.slice(1).every((s) => s.paid)); assert.ok(r.inr <= 10);
  assert.ok(r.skipped.every((x) => x.why === 'over_cap'));
  assert.deepEqual(scoutSteps(plan, { usage: { gplaces: 1000 }, keys: {}, capInr: 0 }).steps, []);
});

test('website text: mobiles, landlines, WhatsApp and emails come out normalised; junk is dropped', () => {
  const html = `<a href="tel:+91-98220-12345">Call</a> <a href="https://wa.me/919890011223">WhatsApp</a>
    <p>Reception: 020 2553 1234, mobile 98500 00011</p><a href="mailto:Info@ReliefPhysio.in">mail</a> logo@2x.png someone@example.com
    <script>var x = "9999999999";</script><a href="/contact-us">Contact</a><a href="https://other.com/contact">x</a>`;
  const x = extractContacts(html);
  assert.deepEqual(x.mobiles.sort(), ['+919822012345', '+919850000011', '+919890011223']);
  assert.deepEqual(x.landlines, ['+912025531234']); assert.deepEqual(x.whatsapp, ['+919890011223']); assert.deepEqual(x.emails, ['info@reliefphysio.in']);
  assert.deepEqual(contactLinks(html, 'https://reliefphysio.in/'), ['https://reliefphysio.in/contact-us']);
  assert.ok(isDirectory('https://www.justdial.com/Pune/x')); assert.ok(!isDirectory('https://reliefphysio.in'));
});

const NOW = '2026-12-12T08:00:00.000Z';
const clinics = [
  { id: 'nophone:a', segment: 'physio_org', org_name: 'A', address: 'Baner, Pune', city: 'Pune', web: 'reliefphysio.in', phones: [] },
  { id: 'nophone:b', segment: 'physio_org', org_name: 'B', address: 'Baner, Pune', city: 'Pune', web: 'https://justdial.com/b', phones: [] },
  { id: 'nophone:c', segment: 'physio_org', org_name: 'C', address: 'Aundh, Pune', city: 'Pune', web: '', phones: [] },
  { id: '912025531234', segment: 'physio_org', org_name: 'D', address: 'Baner, Pune', city: 'Pune', web: 'd.in', phones: [{ number: '+912025531234', type: 'landline' }], enriched_at: '2026-12-01T00:00:00Z' },
  { id: '919811111111', segment: 'physio_org', org_name: 'E', address: 'Baner, Pune', city: 'Pune', web: 'e.in', phones: [{ number: '+919811111111', type: 'mobile' }] },
  { id: 'nophone:f', segment: 'physio_org', org_name: 'F', address: 'Baner, Pune', city: 'Pune', web: 'f.in', phones: [], dnc: true },
  { id: 'nophone:g', segment: 'corporate', org_name: 'G', address: 'Baner, Pune', city: 'Pune', web: 'g.in', phones: [] },
];

test('targets: clinics without a mobile; directories, DNC, corporates and recent checks are left out', () => {
  assert.deepEqual(enrichTargets(clinics, { kind: 'website', now: NOW }).map((c) => c.id), ['nophone:a']);
  assert.deepEqual(enrichTargets(clinics, { kind: 'findsite', now: NOW }).map((c) => c.id), ['nophone:c']);
  assert.deepEqual(enrichTargets(clinics, { kind: 'findsite', area: 'Baner', now: NOW }), []);
  assert.deepEqual(enrichStats(clinics, NOW), { clinics: 5, noMobile: 4, website: 1, findsite: 1, enriched: 1 });
});

const mockStore = () => { const w = [], runs = []; return { w, runs, contacts: async () => clinics, enrichContact: async (id, p) => { w.push({ id, ...p }); }, saveRun: async (r) => { runs.push(r); }, dropCache() {} }; };
const resp = (body, type = 'text/html', ok = true) => ({ ok, status: ok ? 200 : 404, headers: { get: () => type }, text: async () => body, json: async () => JSON.parse(body) });

test('website run: home page first, then the contact page; results written unverified with the source; logged as enrichment', async () => {
  const st = mockStore(), seen = [];
  const fetchFn = async (u) => { seen.push(u); return u.endsWith('/contact') ? resp('<p>Call 98220 12345 or hello@reliefphysio.in</p>') : resp('<a href="/contact">Contact us</a>'); };
  const r = await runWebsiteEnrich(st, { now: NOW, fetchFn, by: 'Boss' });
  assert.deepEqual(seen, ['https://reliefphysio.in', 'https://reliefphysio.in/contact']);
  assert.deepEqual(r, { checked: 1, reached: 1, gotMobile: 1, gotEmail: 1, pages: 2 });
  assert.deepEqual([st.w[0].id, st.w[0].mobiles, st.w[0].emails, st.w[0].source, st.w[0].field], ['nophone:a', ['+919822012345'], ['hello@reliefphysio.in'], 'website', 'enriched_at']);
  assert.ok(st.runs[0].enrich && st.runs[0].source === 'website' && st.runs[0].inr === 0);
  assert.deepEqual(scoutedMap([{ ok: true, area: 'Baner', at: NOW, enrich: true }]), {});   // enrichment never marks a locality scouted
});

test('find websites: directory results are skipped, the clinic\'s own site is kept, searches are counted', async () => {
  const st = mockStore(), env = { DASH_KV: kv() };
  const fetchFn = async () => resp(JSON.stringify({ organic_results: [{ link: 'https://www.justdial.com/x' }, { link: 'https://cclinic.in/about?x=1' }] }), 'application/json');
  await assert.rejects(runFindSites(st, env, { now: NOW, fetchFn, key: '' }), /SERPAPI_KEY/);
  const r = await runFindSites(st, env, { now: NOW, fetchFn, key: 'k', usageKey: 'u' });
  assert.deepEqual(r, { checked: 1, searches: 1, sites: 1 });
  assert.deepEqual([st.w[0].id, st.w[0].web, st.w[0].field], ['nophone:c', 'https://cclinic.in', 'site_searched_at']);
  assert.equal((await env.DASH_KV.get('u', 'json')).serpapi, 1);
});

test('Databar: key check shows the balance; a refused key says so', async () => {
  assert.deepEqual(await databarCheck(''), { ok: false, error: 'no_key' });
  assert.deepEqual(await databarCheck('k', async () => resp(JSON.stringify({ first_name: 'Abdal', balance: 120 }), 'application/json')), { ok: true, name: 'Abdal', balance: 120 });
  assert.deepEqual(await databarCheck('k', async () => ({ ok: false, status: 401, json: async () => ({}) })), { ok: false, error: 'key_refused' });
});
