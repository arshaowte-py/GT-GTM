// Source Lab helpers for the goal bar and the area coverage grid. Pure functions, no I/O.
import { ZONES, AREAS, zoneOfArea } from './sourcelab.js';
import { placeOf, mobilesOf } from './beat.js';
import { segOf, stageOf } from './leadmodel.js';
import { AREA_LL } from './geoareas.js';

export const RECENT_DAYS = 30; // a locality scouted this recently is skipped by the planner

const SEG_GROUP = { clinic: ['physio_org', 'physio_network'], corporate: ['corporate'] };

/** Last successful scout per locality, from the shared `runs` log. */
export function scoutedMap(runs) {
  const out = {};
  for (const r of runs) {
    if (!r.ok || !r.area || r.enrich) continue; // enrichment runs don't scout a locality
    if (!out[r.area] || String(r.at) > out[r.area]) out[r.area] = String(r.at);
  }
  return out;
}

/** Uncalled, contactable mobiles already in the DB for a goal ("have" in the plan). */
export function haveFor(goal, contacts) {
  const segs = SEG_GROUP[goal.seg] || [];
  let n = 0;
  for (const c of contacts) {
    if (c.dnc || !segs.includes(segOf(c.segment)) || stageOf(c.status) !== 0 || !mobilesOf(c).length) continue;
    const p = placeOf(c);
    if (p.city.toLowerCase() !== String(goal.city).toLowerCase()) continue;
    if (goal.area && p.area !== goal.area) continue;
    if (!goal.area && goal.zone && p.zone !== goal.zone) continue;
    n++;
  }
  return n;
}

/** One row per locality: zone, last scouted, contacts, uncalled mobiles, whether the planner will skip it. */
export function areaCoverage(runs, contacts, { city = 'Pune', now = new Date().toISOString() } = {}) {
  const scouted = scoutedMap(runs);
  const runsBy = {};
  for (const r of runs) if (r.ok && r.area && !r.enrich) {
    const a = (runsBy[r.area] = runsBy[r.area] || { runs: 0, found: 0, new: 0 });
    a.runs++; a.found += Number(r.found) || 0; a.new += Number(r.new) || 0;
  }
  const counts = {};
  for (const c of contacts) {
    const p = placeOf(c);
    if (!p.area || p.city.toLowerCase() !== city.toLowerCase()) continue;
    const k = (counts[p.area] = counts[p.area] || { contacts: 0, clinics: 0, uncalledMobiles: 0, dnc: 0 });
    k.contacts++;
    if (SEG_GROUP.clinic.includes(segOf(c.segment)) || segOf(c.segment) === 'doctor') k.clinics++;
    if (c.dnc) k.dnc++;
    else if (stageOf(c.status) === 0 && mobilesOf(c).length) k.uncalledMobiles++;
  }
  const areas = AREAS[city.toLowerCase()] || [];
  return areas.map((area) => {
    const last = scouted[area] || null;
    const ageDays = last ? Math.floor((Date.parse(now) - Date.parse(last)) / 86400000) : null;
    return {
      area, zone: zoneOfArea(city, area), lastScouted: last, ageDays,
      recent: ageDays !== null && ageDays < RECENT_DAYS,
      ...(runsBy[area] || { runs: 0, found: 0, new: 0 }),
      ...(counts[area] || { contacts: 0, clinics: 0, uncalledMobiles: 0, dnc: 0 }),
    };
  }).sort((a, b) => Object.keys(ZONES[city.toLowerCase()] || {}).indexOf(a.zone) - Object.keys(ZONES[city.toLowerCase()] || {}).indexOf(b.zone));
}

/** Planner input: only localities NOT scouted recently count as "unscouted". */
export function scoutedForPlanner(runs, now = new Date().toISOString()) {
  const out = {};
  for (const [a, at] of Object.entries(scoutedMap(runs))) {
    if ((Date.parse(now) - Date.parse(at)) / 86400000 < RECENT_DAYS) out[a] = at;
  }
  return out;
}

/**
 * Lead map for admins, with no names or phone numbers.
 * areas: one bubble per locality (counts by segment and funnel stage, visited count).
 * points: contacts that have an exact location (rounded to ~10 m): [lat, lng, segment, stage, hasMobile].
 * other: contacts that can't be placed (other cities, or no locality), counted by city.
 */
export function leadMap(contacts, visits = [], { city = 'Pune' } = {}) {
  const visited = new Set(visits.map((v) => v.contactId));
  const areas = {}, points = [], other = {}; const totals = { contacts: 0, placed: 0, exact: 0, mobile: 0, dnc: 0, visited: 0, byStage: [0, 0, 0, 0, 0], bySegment: {} };
  for (const c of contacts) {
    const p = placeOf(c), seg = segOf(c.segment), st = stageOf(c.status), mob = mobilesOf(c).length ? 1 : 0;
    totals.contacts++; totals.byStage[st]++; totals.bySegment[seg] = (totals.bySegment[seg] || 0) + 1; if (mob) totals.mobile++; if (c.dnc) totals.dnc++; if (visited.has(c.id)) totals.visited++;
    const inCity = p.city.toLowerCase() === city.toLowerCase();
    const exact = Number.isFinite(c.lat) && Number.isFinite(c.lng);
    if (inCity && exact) { points.push([Math.round(c.lat * 1e4) / 1e4, Math.round(c.lng * 1e4) / 1e4, seg, st, mob]); totals.exact++; }
    if (inCity && p.area && AREA_LL[p.area]) {
      const a = (areas[p.area] = areas[p.area] || { area: p.area, zone: zoneOfArea(city, p.area), lat: AREA_LL[p.area][0], lng: AREA_LL[p.area][1], contacts: 0, mobile: 0, uncalled: 0, visited: 0, converted: 0, bySegment: {} });
      a.contacts++; a.bySegment[seg] = (a.bySegment[seg] || 0) + 1; if (mob) a.mobile++; if (st === 0 && mob && !c.dnc) a.uncalled++; if (st === 4) a.converted++; if (visited.has(c.id)) a.visited++;
      totals.placed++;
    } else if (!(inCity && exact)) { const k = inCity ? `${city} (no locality)` : (p.city || 'No city'); other[k] = (other[k] || 0) + 1; }
  }
  return { city, totals, areas: Object.values(areas).sort((a, b) => b.contacts - a.contacts), points,
    other: Object.entries(other).map(([name, n]) => ({ name, n })).sort((a, b) => b.n - a.n).slice(0, 20) };
}
