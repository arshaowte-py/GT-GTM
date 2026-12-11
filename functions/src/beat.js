// The rep's day: which clinics and physios to visit, in what order. Pure functions, no I/O.
import { isLatLng, routeOrder, directionsUrl, distanceM } from './geo.js';
import { localityOf, zoneOfArea, ZONES } from './sourcelab.js';
import { AREA_LL } from './geoareas.js';
import { segOf, stageOf } from './leadmodel.js';

export const BEAT_SIZE = 18;            // 15-20 a day
export const REVISIT_GAP_DAYS = 14;     // a visited clinic stays off the list this long, unless a revisit is due
export const FIELD_SEGMENTS = ['physio_org', 'physio_network', 'doctor'];

const ZONE_NAMES = ['North', 'West', 'East', 'South', 'Central'];
const day = (iso) => String(iso || '').slice(0, 10);
const daysBetween = (a, b) => Math.floor((Date.parse(day(b)) - Date.parse(day(a))) / 86400000);

/** Locality and zone of a contact: stored fields first, else read from the address. */
const PUNE_BOX = { s: 18.38, n: 18.75, w: 73.65, e: 74.05 };
const NEAR_M = 3000;
export function nearestArea(lat, lng) {
  if (!(lat >= PUNE_BOX.s && lat <= PUNE_BOX.n && lng >= PUNE_BOX.w && lng <= PUNE_BOX.e)) return '';
  let best = '', bd = Infinity;
  for (const [a, [la, ln]] of Object.entries(AREA_LL)) { const d = distanceM({ lat, lng }, { lat: la, lng: ln }); if (d < bd) { bd = d; best = a; } }
  return bd <= NEAR_M ? best : '';
}
export function placeOf(c) {
  const city = String(c.city || '').trim() || 'Pune';
  const area = c.area || localityOf(c.address, city) || (/^pune$/i.test(city) && Number.isFinite(c.lat) && Number.isFinite(c.lng) ? nearestArea(c.lat, c.lng) : '');
  const z = String(c.zone || '').replace(/\s*pune$/i, '').trim().toLowerCase();
  const stored = ZONE_NAMES.find((n) => n.toLowerCase() === z) || '';
  return { city, area, zone: stored || (area ? zoneOfArea(city, area) : '') };
}

export const mobilesOf = (c) => (Array.isArray(c.phones) ? c.phones : []).filter((p) => p && p.type === 'mobile').map((p) => p.number);

/** Is this contact in the rep's patch? Localities win; zones are the fallback. */
export function inPatch(c, user) {
  const { area, zone } = placeOf(c);
  if (user.localities?.length) return !!area && user.localities.includes(area);
  if (user.zones?.length) return !!zone && user.zones.includes(zone);
  return false;
}

/** Contacts that must never reach a rep, with the reason. Null = fine. */
export function blockReason(c) {
  if (c.dnc) return 'dnc';
  if (!FIELD_SEGMENTS.includes(segOf(c.segment))) return 'segment';
  if (stageOf(c.status) >= 4) return 'converted';
  return null;
}

/** Localities in the rep's patch: their own list, else every locality of their zones. */
export function patchAreas(user) {
  if (user.localities?.length) return [...user.localities];
  return (user.zones || []).flatMap((z) => ZONES.pune[z] || []);
}

/**
 * Every stop the rep could visit today, scored. No size cap, no order.
 * areas: only these localities (default: the whole patch). exclude: stopIds to leave out (another rep's list, done today).
 */
export function candidates(contacts, user, { visits = [], today, areas = null, exclude = null } = {}) {
  today = day(today || new Date().toISOString());
  const last = new Map();
  for (const v of visits) {
    const k = v.stopId || v.contactId;
    if (!last.has(k) || String(v.at) > String(last.get(k).at)) last.set(k, v);
  }
  const cands = [];
  for (const c of contacts) {
    if (blockReason(c) || !inPatch(c, user)) continue;
    const place = placeOf(c);
    if (areas && !areas.includes(place.area)) continue;
    const branches = Array.isArray(c.branches) && c.branches.length ? c.branches : [null];
    branches.forEach((b, i) => {
      const stopId = b ? `${c.id}#b${i}` : c.id;
      if (exclude?.has(stopId)) return;
      const v = last.get(stopId) || (b ? null : last.get(c.id));
      if (v?.outcome === 'onboarded') return;
      const due = v?.revisitOn && day(v.revisitOn) <= today;
      if (v && !due && daysBetween(v.at, today) < REVISIT_GAP_DAYS) return;
      const lat = b?.lat ?? c.lat, lng = b?.lng ?? c.lng;
      const mob = mobilesOf(c);
      let score = 0;
      if (due) score += 100;
      if (!v) score += 50;
      if (mob.length) score += 20;
      if (isLatLng({ lat, lng })) score += 15;
      if (segOf(c.segment) === 'physio_org' || segOf(c.segment) === 'physio_network') score += 10;
      if (stageOf(c.status) === 2 || stageOf(c.status) === 3) score += 8; // warm from calls
      cands.push({
        stopId, contactId: c.id, name: (b?.name || c.org_name || c.name || '').trim() || 'Unnamed clinic',
        address: b?.address || c.address || '', area: place.area, zone: place.zone,
        lat: Number.isFinite(lat) ? lat : null, lng: Number.isFinite(lng) ? lng : null,
        phones: mob, segment: segOf(c.segment),
        lastVisit: v ? { at: v.at, outcome: v.outcome } : null, revisitDue: !!due, score,
      });
    });
  }
  return cands;
}

/** Number stops in route order from a start point, with directions and running distance. */
export function sequence(stops, start, from = 0) {
  const ordered = routeOrder(stops, start);
  let prev = isLatLng(start) ? start : null, km = 0;
  return ordered.map((s, i) => {
    if (prev && isLatLng(s)) km += distanceM(prev, s) / 1000;
    if (isLatLng(s)) prev = s;
    return { ...s, seq: from + i + 1, directions: directionsUrl(s), kmFromStart: Math.round(km * 10) / 10 };
  });
}

/**
 * Build today's list: the best-scored stops, in route order from where the rep is.
 * contacts: [{id, ...contact}]   visits: [{contactId, stopId, at, outcome, revisitOn}] (recent, all reps)
 * Returns stops in route order, each with what the rep needs (phones only for these stops).
 */
export function buildBeat(contacts, user, { visits = [], today, start = null, size = BEAT_SIZE, areas = null, exclude = null } = {}) {
  const cands = candidates(contacts, user, { visits, today, areas, exclude });
  cands.sort((a, b) => b.score - a.score || a.name.localeCompare(b.name));
  return sequence(cands.slice(0, size), start);
}

/** "Add nearby": the n closest open stops to where the rep stands now (unlocated ones are left out). */
export function nearbyStops(contacts, user, { visits = [], today, pos, n = 5, areas = null, exclude = null } = {}) {
  if (!isLatLng(pos)) return [];
  return candidates(contacts, user, { visits, today, areas, exclude })
    .filter((s) => isLatLng(s))
    .map((s) => ({ s, d: distanceM(pos, s) }))
    .sort((a, b) => a.d - b.d || b.s.score - a.s.score)
    .slice(0, n).map((x) => x.s);
}

/**
 * Which localities to cover today. One row per locality in the patch: open stops, revisits due, never visited,
 * and how far it is from the rep. Sorted best first: due revisits weigh most, then open stops, minus distance.
 */
export function suggestAreas(contacts, user, { visits = [], today, pos = null, exclude = null } = {}) {
  const rows = new Map(patchAreas(user).map((a) => [a, { area: a, zone: zoneOfArea('Pune', a), open: 0, due: 0, fresh: 0, km: null }]));
  for (const s of candidates(contacts, user, { visits, today, exclude })) {
    const r = rows.get(s.area); if (!r) continue;
    r.open++; if (s.revisitDue) r.due++; if (!s.lastVisit) r.fresh++;
  }
  for (const r of rows.values()) {
    const ll = AREA_LL[r.area];
    if (ll && isLatLng(pos)) r.km = Math.round(distanceM(pos, { lat: ll[0], lng: ll[1] }) / 100) / 10;
    r.rank = r.due * 3 + Math.min(r.open, BEAT_SIZE) - (r.km ?? 0) * 0.8;
  }
  return [...rows.values()].sort((a, b) => (b.open > 0) - (a.open > 0) || b.rank - a.rank || a.area.localeCompare(b.area))
    .map(({ rank, ...r }) => r);
}
