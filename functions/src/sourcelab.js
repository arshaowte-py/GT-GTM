// Source Lab (owner, 12 Dec 2026): quote → run → compare lead sources for one query, cheapest first.
// Results land in the Firestore `leads` database (one contact per phone, duplicates merged) and every run is logged in
// `runs` with source, query, found / new / already-known, units and cost — so "₹ per new contact" can be compared.
// Keys (Apify, SerpAPI) are pasted by an admin into KV `sourcelab:keys` (never sent back to the browser in full).
// Google Places uses the function's own Google login (no key). Free allowances are tracked per month in KV.

import { LEADDB_PROJECT } from './leadmodel.js';
import { distanceM } from './geo.js';

export const USD_INR = 88; // approximate, for display only
const LEADS_DB = `https://firestore.googleapis.com/v1/projects/${LEADDB_PROJECT}/databases/leads/documents`;
const KEYS_KV = 'sourcelab:keys';
export const usageKey = (d = new Date()) => 'sourcelab:usage:' + d.toISOString().slice(0, 7);

export const SEGMENTS = {
  clinic: { name: 'Physio clinics', q: 'physiotherapy clinic', seg: 'physio_org', osm: ['["healthcare"="physiotherapist"]', '["healthcare:speciality"~"physiotherapy"]'] },
  corporate: { name: 'Corporates', q: 'corporate office IT company', seg: 'corporate', osm: ['["office"~"company|it|corporate"]'] },
};
// Google / SerpAPI return at most ~60 places a query, so a city is scouted locality by locality (zone = the Lead DB's Pune zones).
export const ZONES = { pune: {
  West: ['Kothrud', 'Baner', 'Aundh', 'Bavdhan', 'Pashan', 'Warje', 'Karve Nagar', 'Erandwane'],
  North: ['Wakad', 'Hinjewadi', 'Pimple Saudagar', 'Pimpri', 'Chinchwad', 'Vishrantwadi', 'Yerwada', 'Dhanori'],
  East: ['Viman Nagar', 'Kharadi', 'Kalyani Nagar', 'Koregaon Park', 'Wagholi', 'Hadapsar', 'Magarpatta', 'Mundhwa'],
  South: ['Katraj', 'Kondhwa', 'Sinhagad Road', 'Bibwewadi', 'Dhankawadi', 'Undri', 'NIBM'],
  Central: ['Shivajinagar', 'Deccan', 'Camp', 'Sadashiv Peth', 'Swargate', 'Kasba Peth'] } };
export const AREAS = Object.fromEntries(Object.entries(ZONES).map(([c, z]) => [c, Object.values(z).flat()]));
export const zoneOfArea = (city, area) => Object.entries(ZONES[String(city).toLowerCase()] || {}).find(([, a]) => a.includes(area))?.[0] || '';
// GT-GTM: the locality a contact sits in, read from its address (longest name first, so "Pimple Saudagar" beats "Pimpri").
const AREA_MATCH = Object.fromEntries(Object.entries(AREAS).map(([c, a]) => [c, [...a].sort((x, y) => y.length - x.length)
  .map((n) => [n, new RegExp('\\b' + n.toLowerCase().replace(/[.*+?^${}()|[\]\\]/g, '\\$&').replace(/\s+/g, '[\\s-]*') + '\\b')])]));
export function localityOf(address, city = 'pune') {
  const t = String(address || '').toLowerCase();
  for (const [n, re] of AREA_MATCH[String(city).trim().toLowerCase()] || []) if (re.test(t)) return n;
  return '';
}

// unitsFor(n) = billable units for n places; free = free units per month; usd = $ per unit after the free units.
export const SOURCES = [
  { id: 'osm', tab: 'OpenStreetMap', name: 'OpenStreetMap', segs: ['clinic', 'corporate'], key: null, unit: 'query', free: Infinity, usd: 0,
    unitsFor: () => 1, note: 'Free, no key. Public servers often refuse busy networks; phones are rare in India.' },
  { id: 'gplaces', tab: 'Google Places', name: 'Google Maps (official API)', segs: ['clinic', 'corporate'], key: null, unit: 'request (20 places)', free: 1000, usd: 0.035,
    unitsFor: (n) => Math.ceil(n / 20), note: 'Phone + website. 1,000 requests free a month, then $35 per 1,000.' },
  { id: 'apify', tab: 'Apify Maps', name: 'Google Maps via Apify', segs: ['clinic', 'corporate'], key: 'APIFY_TOKEN', unit: 'place', free: 1250, usd: 0.004,
    unitsFor: (n) => n, note: '$5 free credit a month (≈1,250 places), then $4 per 1,000 (Compass Google Maps Scraper). Against Google\'s terms.' },
  { id: 'serpapi', tab: 'SerpAPI Maps', name: 'SerpAPI (Google Maps results)', segs: ['clinic', 'corporate'], key: 'SERPAPI_KEY', unit: 'search (20 places)', free: 250, usd: 0.025,
    unitsFor: (n) => Math.ceil(n / 20), note: '250 searches free a month, then $25 per 1,000.' },
  // GT-GTM Phase 2: directories through community Apify actors. Each actor has its own input and output, so the
  // actor id and input are editable in Source Lab → Connections, and output fields are read tolerantly.
  // Billed from the same Apify credit as "Google Maps via Apify", so no free allowance is counted here.
  { id: 'justdial', tab: 'Justdial', name: 'Justdial via Apify', segs: ['clinic', 'corporate'], key: 'APIFY_TOKEN', unit: 'listing', free: 0, usd: 0.003,
    unitsFor: (n) => n, note: 'Directory listings with phones. About $2–3 per 1,000 (community actor, check its price on Apify). Against Justdial\'s terms.' },
  { id: 'practo', tab: 'Practo', name: 'Practo via Apify', segs: ['clinic'], key: 'APIFY_TOKEN', unit: 'doctor', free: 0, usd: 0.004,
    unitsFor: (n) => n, note: 'Physiotherapists and their clinics. About $3–5 per 1,000 (community actor). Practo phones are often booking numbers. Against Practo\'s terms.' },
];

// Default actors and inputs for the directory sources. {q} {city} {area} {n} are filled in per run.
export const DIRECTORY_DEFAULTS = {
  justdial: { actor: 'themineworks/justdial-business', input: { searchQuery: '{q}', city: '{city}', maxResults: '{n}' } },
  practo: { actor: 'crawlergang/practo-scraper', input: { city: '{citylc}', specialty: 'physiotherapist', maxItems: '{n}' } },
};
const DIR_Q = { clinic: 'Physiotherapists', corporate: 'IT Companies' };
export const ACTORS_KV = 'sourcelab:actors';
export const ACTOR_RE = /^[A-Za-z0-9_.-]{2,60}[/~][A-Za-z0-9_.-]{2,80}$/;
/** Fill {q} {city} {citylc} {area} {n} into an actor input. Numbers stay numbers. */
export function fillInput(tpl, v) {
  const one = (x) => {
    if (typeof x === 'string') {
      const whole = x.match(/^\{(\w+)\}$/);
      if (whole && whole[1] === 'n') return v.n;
      return x.replace(/\{(\w+)\}/g, (_, k) => (v[k] ?? ''));
    }
    if (Array.isArray(x)) return x.map(one);
    if (x && typeof x === 'object') return Object.fromEntries(Object.entries(x).map(([k, y]) => [k, one(y)]));
    return x;
  };
  return one(tpl);
}
const pick = (...xs) => xs.find((x) => x !== undefined && x !== null && String(x).trim() !== '');
const num = (x) => { const n = typeof x === 'number' ? x : parseFloat(x); return Number.isFinite(n) ? n : undefined; };
/** One row from whatever a directory actor returns. Clinic name is preferred over the doctor's name. */
export function mapDirectoryItem(x, city, src) {
  const clinic = x.clinic && typeof x.clinic === 'object' ? x.clinic : {};
  const phones = Array.isArray(x.phones) ? x.phones : Array.isArray(x.phoneNumbers) ? x.phoneNumbers : [];
  const name = String(pick(x.clinicName, clinic.name, x.practiceName, x.businessName, x.name, x.title, x.doctorName) || '').trim();
  const phone = String(pick(x.phone, x.phoneNumber, x.mobile, x.mobileNumber, x.contactNumber, x.telephone, clinic.phone, phones[0]?.number ?? phones[0]) || '');
  const address = String(pick(x.address, x.fullAddress, x.clinicAddress, clinic.address, [x.locality, x.area].filter(Boolean).join(', ')) || '');
  const lat = num(pick(x.latitude, x.lat, x.location?.lat, x.location?.latitude, x.coordinates?.lat, x.coordinates?.latitude, clinic.latitude));
  const lng = num(pick(x.longitude, x.lng, x.lon, x.location?.lng, x.location?.longitude, x.coordinates?.lng, x.coordinates?.longitude, clinic.longitude));
  const ref = src + ':' + String(pick(x.id, x.listingId, x.profileUrl, x.url, x.listingUrl, name + '|' + address)).slice(0, 200);
  return { org_name: name, phone, website: String(pick(x.website, x.websiteUrl, x.site) || ''), address, city, lat, lng, ref };
}

// ---------- quote ----------
export function quote({ seg, city, n }, usage = {}) {
  return SOURCES.filter((s) => s.segs.includes(seg)).map((s) => {
    const units = s.unitsFor(n), used = usage[s.id] || 0, freeLeft = s.free === Infinity ? Infinity : Math.max(0, s.free - used);
    const paidUnits = Math.max(0, units - (freeLeft === Infinity ? units : freeLeft));
    const usd = paidUnits * s.usd;
    return { id: s.id, name: s.name, unit: s.unit, units, freeLeft: freeLeft === Infinity ? null : freeLeft, usd: Math.round(usd * 100) / 100, inr: Math.round(usd * USD_INR), note: s.note, needsKey: s.key };
  });
}

// ---------- helpers ----------
export function normPhone(p) {
  let d = String(p || '').replace(/\D/g, '');
  if (d.startsWith('0091')) d = d.slice(4); if (d.length === 12 && d.startsWith('91')) d = d.slice(2); if (d.length === 11 && d.startsWith('0')) d = d.slice(1);
  return d.length === 10 ? { id: '91' + d, number: '+91' + d, type: /^[6-9]/.test(d) ? 'mobile' : 'landline' } : null;
}
const hash = (s) => { let h = 2166136261; for (const c of s) { h ^= c.charCodeAt(0); h = Math.imul(h, 16777619); } return (h >>> 0).toString(36); };
export const docIdOf = (r) => normPhone(r.phone)?.id || 'nophone:' + hash((r.org_name + '|' + r.address).toLowerCase());
async function gtoken() {
  if (typeof process !== 'undefined' && process.env.LEADDB_TOKEN) return process.env.LEADDB_TOKEN; // local test runs only
  const r = await fetch('http://metadata.google.internal/computeMetadata/v1/instance/service-accounts/default/token', { headers: { 'Metadata-Flavor': 'Google' } });
  if (!r.ok) throw new Error('No Google Cloud token'); return (await r.json()).access_token;
}
const placesFor = (city, seg, area) => { const q = SEGMENTS[seg].q; if (area) return [`${q} in ${area}, ${city}`]; const a = AREAS[String(city).trim().toLowerCase()]; return a ? a.map((x) => `${q} in ${x}, ${city}`) : [`${q} in ${city}`]; };

// ---------- fetchers: each returns { rows: [{org_name, phone, website, address, city, lat, lng, ref}], units } ----------
async function fromOsm({ seg, city, n }) {
  const sel = SEGMENTS[seg].osm.map((f) => `nwr${f}(area.a);`).join('');
  const q = `[out:json][timeout:40];area["name"="${city.replace(/"/g, '')}"]["boundary"="administrative"]->.a;(${sel});out center ${Math.min(n, 1000)};`;
  // Public Overpass servers refuse or ban busy networks (seen 12 Dec 2026): try each, and report a refusal as a failure, never as "0 found".
  let j = null, why = '';
  for (const host of ['https://overpass-api.de/api/interpreter', 'https://overpass.kumi.systems/api/interpreter', 'https://overpass.private.coffee/api/interpreter']) {
    try {
      const r = await fetch(host, { method: 'POST', body: 'data=' + encodeURIComponent(q), headers: { 'content-type': 'application/x-www-form-urlencoded' } });
      const t = await r.text(); let x = null; try { x = JSON.parse(t); } catch { why = `${new URL(host).host} sent a non-JSON reply (HTTP ${r.status})`; continue; }
      if (!r.ok || x.error || /runtime error|rate_limited|timed out/i.test(x.remark || '')) { why = `${new URL(host).host}: ${String(x.error || x.remark || r.status).slice(0, 120)}`; continue; }
      j = x; break;
    } catch (e) { why = String(e.message || e).slice(0, 120); }
  }
  if (!j) throw new Error('OpenStreetMap servers refused the query. ' + why);
  const rows = (j.elements || []).map((e) => { const t = e.tags || {}; return { org_name: t.name || '', phone: t.phone || t['contact:phone'] || '', website: t.website || t['contact:website'] || '',
    address: [t['addr:housenumber'], t['addr:street'], t['addr:suburb']].filter(Boolean).join(', '), city, lat: e.lat ?? e.center?.lat, lng: e.lon ?? e.center?.lon, ref: `osm:${e.type}/${e.id}` }; }).filter((x) => x.org_name);
  return { rows: rows.slice(0, n), units: 1 };
}
async function fromGplaces({ seg, city, n, area }) {
  const token = await gtoken(); const rows = []; let units = 0;
  for (const text of placesFor(city, seg, area)) {
    let pageToken = '';
    for (let p = 0; p < 3 && rows.length < n; p++) {
      const r = await fetch('https://places.googleapis.com/v1/places:searchText', { method: 'POST', headers: { Authorization: `Bearer ${token}`, 'X-Goog-User-Project': LEADDB_PROJECT, 'content-type': 'application/json',
        'X-Goog-FieldMask': 'places.id,places.displayName,places.formattedAddress,places.nationalPhoneNumber,places.internationalPhoneNumber,places.websiteUri,places.location,nextPageToken' },
        body: JSON.stringify({ textQuery: text, pageSize: 20, regionCode: 'IN', ...(pageToken && { pageToken }) }) });
      const j = await r.json(); units++;
      if (!r.ok) throw new Error('Google Places ' + r.status + ': ' + (j.error?.message || '').slice(0, 160));
      for (const x of j.places || []) rows.push({ org_name: x.displayName?.text || '', phone: x.internationalPhoneNumber || x.nationalPhoneNumber || '', website: x.websiteUri || '', address: x.formattedAddress || '', city, lat: x.location?.latitude, lng: x.location?.longitude, ref: 'gplaces:' + x.id });
      pageToken = j.nextPageToken; if (!pageToken) break;
    }
    if (rows.length >= n) break;
  }
  return { rows: rows.slice(0, n), units };
}
async function fromApify({ seg, city, n, area }, keys) {
  const u = `https://api.apify.com/v2/acts/compass~crawler-google-places/run-sync-get-dataset-items?token=${encodeURIComponent(keys.APIFY_TOKEN)}&timeout=45&memory=1024`;
  const r = await fetch(u, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ searchStringsArray: [SEGMENTS[seg].q], locationQuery: `${area ? area + ', ' : ''}${city}, India`, maxCrawledPlacesPerSearch: Math.min(n, 120), language: 'en', skipClosedPlaces: true }) });
  if (!r.ok) throw new Error('Apify ' + r.status + ': ' + (await r.text()).slice(0, 160));
  const items = await r.json();
  const rows = items.map((x) => ({ org_name: x.title || '', phone: x.phone || x.phoneUnformatted || '', website: x.website || '', address: x.address || '', city, lat: x.location?.lat, lng: x.location?.lng, ref: 'apify:' + (x.placeId || x.cid || x.url) }));
  return { rows: rows.slice(0, n), units: rows.length };
}
async function fromSerpapi({ seg, city, n, area }, keys) {
  const rows = []; let units = 0;
  for (const text of placesFor(city, seg, area)) {
    for (let start = 0; start < 60 && rows.length < n; start += 20) {
      const r = await fetch(`https://serpapi.com/search.json?engine=google_maps&type=search&hl=en&gl=in&q=${encodeURIComponent(text)}&start=${start}&api_key=${encodeURIComponent(keys.SERPAPI_KEY)}`);
      const j = await r.json(); units++;
      if (!r.ok || j.error) throw new Error('SerpAPI: ' + String(j.error || r.status).slice(0, 160));
      const lr = j.local_results || []; for (const x of lr) rows.push({ org_name: x.title || '', phone: x.phone || '', website: x.website || '', address: x.address || '', city, lat: x.gps_coordinates?.latitude, lng: x.gps_coordinates?.longitude, ref: 'serpapi:' + (x.place_id || x.data_id) });
      if (lr.length < 20) break;
    }
    if (rows.length >= n) break;
  }
  return { rows: rows.slice(0, n), units };
}
async function fromDirectory(src, { seg, city, n, area }, keys, actors = {}) {
  const cfg = { ...DIRECTORY_DEFAULTS[src], ...(actors[src] || {}) };
  const input = fillInput(cfg.input, { q: DIR_Q[seg] + (area ? ' in ' + area : ''), city, citylc: String(city).toLowerCase(), area, n: Math.min(n, 120) });
  const u = `https://api.apify.com/v2/acts/${cfg.actor.replace('/', '~')}/run-sync-get-dataset-items?token=${encodeURIComponent(keys.APIFY_TOKEN)}&timeout=45&memory=1024`;
  const r = await fetch(u, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(input) });
  if (!r.ok) throw new Error(`${src} (${cfg.actor}) ${r.status}: ` + (await r.text()).slice(0, 160));
  const items = await r.json();
  if (!Array.isArray(items)) throw new Error(`${src}: the actor did not return a list`);
  const rows = items.map((x) => mapDirectoryItem(x, city, src)).filter((x) => x.org_name);
  if (area) for (const x of rows) if (!localityOf(x.address, city)) x.address = x.address ? `${x.address}, ${area}` : area;
  return { rows: rows.slice(0, n), units: items.length };
}
const FETCH = { osm: fromOsm, gplaces: fromGplaces, apify: fromApify, serpapi: fromSerpapi,
  justdial: (a, k, act) => fromDirectory('justdial', a, k, act), practo: (a, k, act) => fromDirectory('practo', a, k, act) };

// ---------- Firestore (leads database) ----------
const fv = (v) => v === null || v === undefined ? { nullValue: null } : typeof v === 'boolean' ? { booleanValue: v } : typeof v === 'number' ? { doubleValue: v }
  : Array.isArray(v) ? { arrayValue: { values: v.map(fv) } } : typeof v === 'object' ? { mapValue: { fields: Object.fromEntries(Object.entries(v).map(([k, x]) => [k, fv(x)])) } } : { stringValue: String(v) };
async function fsExisting(token, ids) {
  const out = new Set();
  for (let i = 0; i < ids.length; i += 100) {
    const r = await fetch(`${LEADS_DB}:batchGet`, { method: 'POST', headers: { Authorization: `Bearer ${token}`, 'content-type': 'application/json' }, body: JSON.stringify({ documents: ids.slice(i, i + 100).map((id) => `projects/${LEADDB_PROJECT}/databases/leads/documents/contacts/${id}`) }) });
    const j = await r.json(); if (!r.ok) throw new Error('Firestore read ' + r.status);
    for (const x of j) if (x.found) out.add(x.found.name.split('/').pop());
  }
  return out;
}
async function fsCommit(token, writes) {
  for (let i = 0; i < writes.length; i += 400) {
    const r = await fetch(`${LEADS_DB}:commit`, { method: 'POST', headers: { Authorization: `Bearer ${token}`, 'content-type': 'application/json' }, body: JSON.stringify({ writes: writes.slice(i, i + 400) }) });
    if (!r.ok) throw new Error('Firestore write ' + r.status + ': ' + (await r.text()).slice(0, 200));
  }
}

// Merge rows into `leads`: new phone → new contact; known phone → only add this source. Same phone twice in one run counts once.
// GT-GTM: a chain (ReLiva, QI Spine…) shares one phone across many clinics. Places with the same phone but more than
// BRANCH_M apart are kept as `branches` on that contact, so a rep can visit each one. The phone id scheme is unchanged.
export const BRANCH_M = 300;
const branchOf = (r) => ({ name: r.org_name || '', address: r.address || '', lat: r.lat ?? null, lng: r.lng ?? null, ref: r.ref || '' });
export function planWrites(rows, existing, { seg, tab, runId, now }) {
  const byId = new Map(), extra = new Map();
  for (const r of rows) {
    const id = docIdOf(r);
    if (!byId.has(id)) { byId.set(id, r); continue; }
    const first = byId.get(id), seen = [first, ...(extra.get(id) || [])];
    const far = Number.isFinite(r.lat) && seen.every((x) => !Number.isFinite(x.lat) || distanceM({ lat: x.lat, lng: x.lng }, { lat: r.lat, lng: r.lng }) > BRANCH_M);
    if (far) extra.set(id, [...(extra.get(id) || []), r]);
  }
  const writes = [], stats = { found: rows.length, unique: byId.size, withPhone: 0, mobile: 0, new: 0, known: 0, newMobile: 0, branches: 0 };
  for (const [id, r] of byId) {
    const ph = normPhone(r.phone); if (ph) stats.withPhone++; if (ph?.type === 'mobile') stats.mobile++;
    const name = `projects/${LEADDB_PROJECT}/databases/leads/documents/contacts/${id}`, src = `${tab}#run:${runId}`;
    if (existing.has(id)) {
      stats.known++;
      const br = ph ? [r, ...(extra.get(id) || [])].map(branchOf) : [];
      stats.branches += extra.get(id)?.length || 0;
      writes.push({ transform: { document: name, fieldTransforms: [{ fieldPath: 'sources', appendMissingElements: { values: [{ stringValue: src }] } },
        ...(extra.get(id)?.length ? [{ fieldPath: 'branches', appendMissingElements: { values: br.map(fv) } }] : []),
        { fieldPath: 'updated_at', setToServerValue: 'REQUEST_TIME' }] } });
    } else {
      stats.new++; if (ph?.type === 'mobile') stats.newMobile++;
      const area = localityOf(r.address, r.city) || r.area || '', zone = area ? zoneOfArea(r.city, area) : '';
      const br = extra.get(id) || []; stats.branches += br.length;
      const doc = { segment: SEGMENTS[seg].seg, org_name: r.org_name, address: r.address, city: r.city, area, zone, web: r.website || '', lat: r.lat ?? null, lng: r.lng ?? null,
        ...(br.length ? { branches: [r, ...br].map(branchOf) } : {}),
        phones: ph ? [{ number: ph.number, type: ph.type, verified: false }] : [], sources: [src], refs: [r.ref], dnc: false, status: 'Yet to call', imported_from: 'Source Lab', imported_at: now };
      writes.push({ update: { name, fields: fv(doc).mapValue.fields }, currentDocument: { exists: false } });
    }
  }
  return { writes, stats };
}

export async function runSources(env, { seg, city, n, sources, area = '' }, by) {
  if (!SEGMENTS[seg]) throw new Error('Unknown segment'); city = String(city || '').trim(); n = Math.max(1, Math.min(Number(n) || 50, 300));
  if (!city) throw new Error('Add a city');
  const keys = (await env.DASH_KV.get(KEYS_KV, 'json')) || {};
  const actors = (await env.DASH_KV.get(ACTORS_KV, 'json')) || {};
  const usage = (await env.DASH_KV.get(usageKey(), 'json')) || {};
  const token = await gtoken(); const now = new Date().toISOString(); const results = [];
  for (const id of sources) {
    const s = SOURCES.find((x) => x.id === id); if (!s || !s.segs.includes(seg)) continue;
    const runId = now.replace(/\D/g, '').slice(0, 14) + '-' + id, t0 = Date.now();
    area = String(area || '').trim();
    const log = { runId, at: now, by, seg, city, area, zone: area ? zoneOfArea(city, area) : '', n, source: id, name: s.name };
    try {
      if (s.key && !keys[s.key]) throw new Error(`Add the ${s.key} key in Source keys first`);
      const q = quote({ seg, city, n }, usage).find((x) => x.id === id);
      const { rows: raw, units } = await FETCH[id]({ seg, city, n, area }, keys, actors);
      const rows = raw.map((r) => ({ ...r, area: area || '' }));
      const ids = [...new Set(rows.map(docIdOf))];
      const existing = await fsExisting(token, ids);
      const { writes, stats } = planWrites(rows, existing, { seg, tab: s.tab, runId, now });
      await fsCommit(token, writes);
      const free = s.free === Infinity ? Infinity : Math.max(0, s.free - (usage[id] || 0));
      const usd = Math.max(0, units - (free === Infinity ? units : free)) * s.usd;
      usage[id] = (usage[id] || 0) + units;
      Object.assign(log, stats, { units, usd: Math.round(usd * 100) / 100, inr: Math.round(usd * USD_INR), quotedInr: q?.inr ?? null, ms: Date.now() - t0, ok: true });
    } catch (e) { Object.assign(log, { ok: false, error: String(e.message || e).slice(0, 240), ms: Date.now() - t0 }); }
    await fsCommit(token, [{ update: { name: `projects/${LEADDB_PROJECT}/databases/leads/documents/runs/${runId}`, fields: fv(log).mapValue.fields } }]);
    results.push(log);
  }
  await env.DASH_KV.put(usageKey(), JSON.stringify(usage));
  await env.DASH_KV.delete('leaddb:snap:meta'); // the Lead DB pages rebuild on the next load
  return { results, usage };
}

// Goal planner (owner, 12 Dec 2026): "onboard N <segment> in <city / zone / locality>" → contacts needed, what the DB already has, localities to scout, cost.
export const DEFAULT_RATES = { reach: 0.6, interest: 0.25, onboard: 0.4 }; // starting guesses; replaced by real call outcomes later
export function parseGoal(text) {
  const t = String(text || '').toLowerCase();
  const n = Number((t.match(/\d+/) || [])[0] || 50);
  const seg = /corporate|compan|office|hr\b|ewa/.test(t) ? 'corporate' : 'clinic';
  // A named locality settles the city ("in Baner" is Pune).
  const city = Object.keys(ZONES).find((c) => t.includes(c)) || Object.entries(ZONES).find(([, z]) => Object.values(z).flat().some((a) => t.includes(a.toLowerCase())))?.[0] || (t.match(/in ([a-z ]+?)(?: this| today| by|$)/) || [])[1]?.trim() || 'pune';
  const z = ZONES[city] || {};
  const zone = Object.keys(z).find((k) => new RegExp('\\b' + k.toLowerCase() + '\\b').test(t)) || '';
  const area = Object.values(z).flat().find((a) => t.includes(a.toLowerCase())) || '';
  return { goal: n, seg, city: city.replace(/\b\w/g, (c) => c.toUpperCase()), zone, area };
}
export function planGoal(g, { have = 0, rates = DEFAULT_RATES, scouted = {} } = {}) {
  const rate = rates.reach * rates.interest * rates.onboard;
  const need = Math.ceil(g.goal / rate), gap = Math.max(0, need - have);
  const z = ZONES[g.city.toLowerCase()] || {};
  const pool = g.area ? [g.area] : g.zone ? (z[g.zone] || []) : Object.values(z).flat();
  const areas = pool.map((a) => ({ area: a, zone: zoneOfArea(g.city, a), last: scouted[a] || null })).sort((a, b) => String(a.last || '').localeCompare(String(b.last || '')));
  const fresh = areas.filter((a) => !a.last), pick = (fresh.length ? fresh : areas).slice(0, Math.max(1, Math.ceil(gap / 45)));
  const requests = pick.length * 3, s = SOURCES.find((x) => x.id === 'gplaces');
  const capacity = pool.length * 45; // rough: ~45 new places per locality from Google
  const warn = gap > capacity ? `This area holds roughly ${capacity} places in total, short of the ${gap} still needed. Widen the area or lift the conversion rates.` : '';
  return { ...g, rate, need, have, gap, capacity, warn, areas, pick: pick.map((a) => a.area), requests, quoteNote: `Google Maps: about ${requests} requests (≈${pick.length * 45} places)`, usdIfPaid: Math.round(requests * s.usd * 100) / 100 };
}

export async function listRuns() {
  const token = await gtoken();
  const r = await fetch(`${LEADS_DB}:runQuery`, { method: 'POST', headers: { Authorization: `Bearer ${token}`, 'content-type': 'application/json' },
    body: JSON.stringify({ structuredQuery: { from: [{ collectionId: 'runs' }], orderBy: [{ field: { fieldPath: 'at' }, direction: 'DESCENDING' }], limit: 100 } }) });
  const j = await r.json(); if (!r.ok) throw new Error('Firestore runs ' + r.status);
  const plain = (v) => 'stringValue' in v ? v.stringValue : 'doubleValue' in v ? v.doubleValue : 'integerValue' in v ? Number(v.integerValue) : 'booleanValue' in v ? v.booleanValue : null;
  return j.filter((x) => x.document).map((x) => Object.fromEntries(Object.entries(x.document.fields || {}).map(([k, v]) => [k, plain(v)])));
}

// GT-GTM: Databar REST key slot (used for corporate enrichment once on the paid plan).
export const KEY_NAMES = ['APIFY_TOKEN', 'SERPAPI_KEY', 'DATABAR_API_KEY'];
export async function keyStatus(env) {
  const keys = (await env.DASH_KV.get(KEYS_KV, 'json')) || {};
  return Object.fromEntries(KEY_NAMES.map((k) => [k, keys[k] ? '••••' + String(keys[k]).slice(-4) : null]));
}
export async function saveKey(env, name, value) {
  if (!KEY_NAMES.includes(name)) throw new Error('Unknown key');
  const keys = (await env.DASH_KV.get(KEYS_KV, 'json')) || {};
  if (value) keys[name] = String(value).trim(); else delete keys[name];
  await env.DASH_KV.put(KEYS_KV, JSON.stringify(keys));
}
export async function usageNow(env) { return (await env.DASH_KV.get(usageKey(), 'json')) || {}; }

// ---------- GT-GTM Phase 2: directory actors, auto-scout ----------
export async function actorsNow(env) {
  const a = (await env.DASH_KV.get(ACTORS_KV, 'json')) || {};
  return Object.fromEntries(Object.keys(DIRECTORY_DEFAULTS).map((k) => [k, { ...DIRECTORY_DEFAULTS[k], ...(a[k] || {}), custom: !!a[k] }]));
}
/** Change the actor or its input for a directory source. reset=true goes back to the default. */
export async function saveActor(env, source, { actor, input, reset } = {}) {
  if (!DIRECTORY_DEFAULTS[source]) throw new Error('unknown_source');
  const a = (await env.DASH_KV.get(ACTORS_KV, 'json')) || {};
  if (reset) delete a[source];
  else {
    if (!ACTOR_RE.test(String(actor || ''))) throw new Error('invalid_actor');
    if (!input || typeof input !== 'object' || Array.isArray(input) || JSON.stringify(input).length > 2000) throw new Error('invalid_input');
    a[source] = { actor: String(actor), input };
  }
  await env.DASH_KV.put(ACTORS_KV, JSON.stringify(a));
}

export const PLACES_PER_AREA = 60;
/**
 * Auto-scout: for each locality the goal planner picked, the cheapest source that can run now.
 * Free allowance is spent first (Google Places, then SerpAPI); paid runs only fit inside capInr.
 * Returns { steps: [{ area, source, name, units, inr, paid }], skipped: [{ area, why }], inr }.
 */
export function scoutSteps(plan, { usage = {}, keys = {}, capInr = 0, n = PLACES_PER_AREA, order = ['gplaces', 'serpapi', 'apify', 'justdial'] } = {}) {
  const left = { ...usage }, steps = [], skipped = []; let spent = 0;
  for (const area of plan.pick || []) {
    let best = null;
    for (const id of order) {
      const s = SOURCES.find((x) => x.id === id);
      if (!s || !s.segs.includes(plan.seg) || (s.key && !keys[s.key])) continue;
      const units = s.unitsFor(n), free = s.free === Infinity ? Infinity : Math.max(0, s.free - (left[id] || 0));
      const usd = Math.max(0, units - (free === Infinity ? units : free)) * s.usd, inr = Math.round(usd * USD_INR);
      if (!best || inr < best.inr) best = { area, source: id, name: s.name, units, inr, paid: inr > 0 };
      if (inr === 0) break;
    }
    if (!best) { skipped.push({ area, why: 'no_source' }); continue; }
    if (best.paid && spent + best.inr > capInr) { skipped.push({ area, why: 'over_cap', inr: best.inr }); continue; }
    spent += best.inr; left[best.source] = (left[best.source] || 0) + best.units; steps.push(best);
  }
  return { steps, skipped, inr: spent };
}
/** Server-side only: the stored keys in full (never sent to a browser). */
export async function rawKeys(env) { return (await env.DASH_KV.get(KEYS_KV, 'json')) || {}; }
