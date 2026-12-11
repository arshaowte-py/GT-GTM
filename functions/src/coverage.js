// Source Lab helpers for the goal bar and the area coverage grid. Pure functions, no I/O.
import { ZONES, AREAS, zoneOfArea } from './sourcelab.js';
import { placeOf, mobilesOf } from './beat.js';
import { segOf, stageOf } from './leadmodel.js';

export const RECENT_DAYS = 30; // a locality scouted this recently is skipped by the planner

const SEG_GROUP = { clinic: ['physio_org', 'physio_network'], corporate: ['corporate'] };

/** Last successful scout per locality, from the shared `runs` log. */
export function scoutedMap(runs) {
  const out = {};
  for (const r of runs) {
    if (!r.ok || !r.area) continue;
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
  for (const r of runs) if (r.ok && r.area) {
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
