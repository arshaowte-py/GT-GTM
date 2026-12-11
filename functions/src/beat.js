// The rep's day: which clinics and physios to visit, in what order. Pure functions, no I/O.
import { isLatLng, routeOrder, directionsUrl, distanceM } from './geo.js';
import { localityOf, zoneOfArea } from './sourcelab.js';
import { segOf, stageOf } from './leadmodel.js';

export const BEAT_SIZE = 18;            // 15-20 a day
export const REVISIT_GAP_DAYS = 14;     // a visited clinic stays off the list this long, unless a revisit is due
export const FIELD_SEGMENTS = ['physio_org', 'physio_network', 'doctor'];

const ZONE_NAMES = ['North', 'West', 'East', 'South', 'Central'];
const day = (iso) => String(iso || '').slice(0, 10);
const daysBetween = (a, b) => Math.floor((Date.parse(day(b)) - Date.parse(day(a))) / 86400000);

/** Locality and zone of a contact: stored fields first, else read from the address. */
export function placeOf(c) {
  const city = String(c.city || '').trim() || 'Pune';
  const area = c.area || localityOf(c.address, city);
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

/**
 * Build today's list.
 * contacts: [{id, ...contact}]   visits: [{contactId, stopId, at, outcome, revisitOn}] (recent, all reps)
 * Returns stops in route order, each with what the rep needs (phones only for these stops).
 */
export function buildBeat(contacts, user, { visits = [], today, start = null, size = BEAT_SIZE } = {}) {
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
    const branches = Array.isArray(c.branches) && c.branches.length ? c.branches : [null];
    branches.forEach((b, i) => {
      const stopId = b ? `${c.id}#b${i}` : c.id;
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
  cands.sort((a, b) => b.score - a.score || a.name.localeCompare(b.name));
  const picked = cands.slice(0, size);
  const ordered = routeOrder(picked, start);
  let prev = isLatLng(start) ? start : null, km = 0;
  return ordered.map((s, i) => {
    if (prev && isLatLng(s)) km += distanceM(prev, s) / 1000;
    if (isLatLng(s)) prev = s;
    return { ...s, seq: i + 1, directions: directionsUrl(s), kmFromStart: Math.round(km * 10) / 10 };
  });
}
