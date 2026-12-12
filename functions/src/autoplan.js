// Weekly beat calendar and auto-plan. Pure functions, except runAutoPlan, which reads and writes through the store.
// Calendar: gt_users/{id}.calendar = { mon: ['Baner', 'Aundh'], tue: [...], ... }. Once a rep has a calendar, a
// weekday with nothing on it is a day off. A rep with no calendar falls back to all their localities.
import { buildBeat } from './beat.js';
import { makePlan, takenByOthers, MAX_AREAS } from './dayplan.js';
import { ZONES } from './sourcelab.js';

export const WEEKDAYS = ['mon', 'tue', 'wed', 'thu', 'fri', 'sat', 'sun'];
const ALL_AREAS = Object.values(ZONES.pune).flat();

/** 'mon'..'sun' for a YYYY-MM-DD day. */
export const weekdayOf = (day) => WEEKDAYS[(new Date(String(day) + 'T06:00:00Z').getUTCDay() + 6) % 7];

/** Keep known localities only, at most MAX_AREAS a day; empty days are dropped. */
export function cleanCalendar(cal) {
  const out = {};
  if (!cal || typeof cal !== 'object') return out;
  for (const d of WEEKDAYS) {
    const a = [...new Set((Array.isArray(cal[d]) ? cal[d] : []).map(String))].filter((x) => ALL_AREAS.includes(x)).slice(0, MAX_AREAS);
    if (a.length) out[d] = a;
  }
  return out;
}

const hasCalendar = (rep) => !!rep?.calendar && WEEKDAYS.some((d) => rep.calendar[d]?.length);

/** Localities for this rep on this day: { areas, from: 'calendar' | 'localities' | 'off' | null }. */
export function areasFor(rep, day) {
  if (hasCalendar(rep)) {
    const a = (rep.calendar[weekdayOf(day)] || []).filter((x) => ALL_AREAS.includes(x));
    return a.length ? { areas: a, from: 'calendar' } : { areas: [], from: 'off' };
  }
  const l = (rep?.localities || []).filter((x) => ALL_AREAS.includes(x));
  return l.length ? { areas: l, from: 'localities' } : { areas: [], from: null };
}

const fieldReps = (reps) => reps.filter((r) => r.active !== false && String(r.role || '').toLowerCase() !== 'admin')
  .sort((a, b) => String(a.name || a.id).localeCompare(String(b.name || b.id)));

/**
 * Build a plan for every field rep who has none yet on this day. Reps are planned one after another, so a clinic
 * given to one rep is never given to the next. A rep who started their own day, or already has an assigned plan,
 * is left alone.
 * Returns { results: [{ repId, name, status, areas?, from?, planned? }], plans: [new plans] }.
 * status: assigned | already_assigned | started | day_off | no_localities | no_open_clinics
 */
export function autoPlanDay({ reps, contacts, visits, plans, day, at, by, only = null }) {
  const all = [...plans], made = [], results = [];
  for (const rep of fieldReps(reps)) {
    if (only && !only.includes(rep.id)) continue;
    const name = rep.name || '';
    const row = { repId: rep.id, name };
    const existing = all.find((p) => p.repId === rep.id);
    if (existing) { results.push({ ...row, status: existing.assignedBy ? 'already_assigned' : 'started' }); continue; }
    const { areas, from } = areasFor(rep, day);
    if (from === 'off') { results.push({ ...row, status: 'day_off' }); continue; }
    if (!areas.length) { results.push({ ...row, status: 'no_localities' }); continue; }
    const size = Math.max(rep.targets?.visitsPerDay || 15, 5) + 3;
    const stops = buildBeat(contacts, { localities: areas }, { visits, today: day, start: null, size, areas, exclude: takenByOthers(all, rep.id) });
    if (!stops.length) { results.push({ ...row, status: 'no_open_clinics', areas, from }); continue; }
    const plan = { ...makePlan({ repId: rep.id, repName: name, day, areas, start: null, stops, at, prev: null }), assignedBy: by, assignedAt: at, auto: true };
    all.push(plan); made.push(plan);
    results.push({ ...row, status: 'assigned', areas, from, planned: plan.stops.length });
  }
  return { results, plans: made };
}

/** Load what auto-plan needs, build, and save. Used by the admin button and the morning schedule. */
export async function runAutoPlan(store, { day, at, by, since, only = null }) {
  const [reps, contacts, visits, plans] = await Promise.all([store.reps(), store.contacts(), store.visitsSince(since), store.plansOn(day)]);
  const out = autoPlanDay({ reps, contacts, visits, plans, day, at, by, only });
  for (const p of out.plans) await store.savePlan(p);
  return out;
}
