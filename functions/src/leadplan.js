// Lead plans: which acquisition channel works each sourced lead, and a weekly plan per field rep.
// Pure: contacts, reps and visits in, a plan out. Never returns phone numbers.
//
// Channel rule, per open lead (not do-not-contact, not converted):
//   corporate segment                          -> Corporate sales (EWA team)
//   physio/doctor in a locality a rep covers   -> Field visit (GT field team)
//   physio/doctor where no rep works:
//     WhatsApp opt-in recorded (wa_optin)      -> WhatsApp campaign, can message now
//     a mobile, no opt-in                      -> needs opt-in first (call, or an opt-in message); no blasts
//     no mobile                                -> hold until enriched
import { placeOf, mobilesOf, patchAreas, candidates, FIELD_SEGMENTS } from './beat.js';
import { segOf, stageOf } from './leadmodel.js';
import { ZONES } from './sourcelab.js';
import { cleanCalendar, WEEKDAYS } from './autoplan.js';

export const CHANNELS = {
  field: { label: 'Field visit', team: 'GT field team' },
  whatsapp: { label: 'WhatsApp campaign', team: 'Growth team' },
  optin: { label: 'Needs opt-in first', team: 'Growth team' },
  hold: { label: 'Hold: no mobile', team: 'Source Lab (enrich)' },
  corporate: { label: 'Corporate sales', team: 'EWA corporate team' },
};
const DEFAULT_DAYS = 6;
const isRep = (r) => r.active !== false && String(r.role || '').toLowerCase() !== 'admin';

/** Which channel works this lead, given the localities field reps cover. Null = not a lead to work. */
export function channelOf(c, covered) {
  if (c.dnc || stageOf(c.status) >= 4) return null;
  const seg = segOf(c.segment);
  if (seg === 'corporate') return 'corporate';
  if (!FIELD_SEGMENTS.includes(seg)) return null;
  const { area } = placeOf(c);
  if (area && covered.has(area)) return 'field';
  if (c.wa_optin === true) return 'whatsapp';
  return mobilesOf(c).length ? 'optin' : 'hold';
}

/** Working days in the rep's weekly calendar (days with at least one locality); 6 when no calendar is set. */
export function workDaysOf(rep) {
  const cal = cleanCalendar(rep.calendar || {});
  const n = WEEKDAYS.filter((d) => (cal[d] || []).length).length;
  return n || DEFAULT_DAYS;
}

/**
 * The plan for one week.
 * reps: gt_users; contacts: Lead DB; visits: last 60 days; today: YYYY-MM-DD.
 */
export function leadPlan({ contacts, reps, visits = [], today }) {
  const field = reps.filter(isRep);
  const coverBy = new Map(); // area -> rep names
  for (const r of field) for (const a of patchAreas(r)) { if (!coverBy.has(a)) coverBy.set(a, []); coverBy.get(a).push(r.name || 'Rep'); }
  const covered = new Set(coverBy.keys());

  const channels = Object.fromEntries(Object.keys(CHANNELS).map((k) => [k, 0]));
  const areas = new Map(); // Pune localities only
  const allAreas = Object.entries(ZONES.pune).flatMap(([zone, list]) => list.map((area) => [area, zone]));
  for (const [area, zone] of allAreas) areas.set(area, { area, zone, leads: 0, mobile: 0, optedIn: 0, reps: coverBy.get(area) || [], channel: covered.has(area) ? 'field' : 'remote' });
  let other = 0;
  for (const c of contacts) {
    const ch = channelOf(c, covered);
    if (!ch) continue;
    channels[ch]++;
    if (ch === 'corporate') continue;
    const { area } = placeOf(c);
    const a = areas.get(area);
    if (!a) { other++; continue; }
    a.leads++;
    if (mobilesOf(c).length) a.mobile++;
    if (c.wa_optin === true) a.optedIn++;
  }

  // One row per field rep: how many open clinics their patch holds this week, and the target that fits.
  const repRows = field.map((r) => {
    const perDay = r.targets?.visitsPerDay || 15, workDays = workDaysOf(r), target = perDay * workDays;
    const pool = candidates(contacts, r, { visits, today });
    const byArea = {};
    for (const s of pool) { const x = (byArea[s.area] = byArea[s.area] || { area: s.area, open: 0, fresh: 0, revisits: 0 }); x.open++; if (!s.lastVisit) x.fresh++; if (s.revisitDue) x.revisits++; }
    const list = Object.values(byArea).sort((a, b) => b.revisits * 3 + b.open - (a.revisits * 3 + a.open));
    const open = pool.length, plan = Math.min(target, open);
    // Short of a full week: suggest the busiest localities in the rep's zones that no rep covers yet.
    const zones = new Set(patchAreas(r).map((a) => areas.get(a)?.zone).filter(Boolean));
    const add = open < target ? [...areas.values()].filter((a) => a.channel === 'remote' && zones.has(a.zone) && a.leads > 0)
      .sort((a, b) => b.leads - a.leads).slice(0, 3).map((a) => ({ area: a.area, leads: a.leads })) : [];
    return { id: r.id, name: r.name || '', perDay, workDays, target, open, fresh: pool.filter((s) => !s.lastVisit).length, revisits: pool.filter((s) => s.revisitDue).length,
      plan, short: Math.max(0, target - open), areas: list.slice(0, 8), add };
  }).sort((a, b) => a.name.localeCompare(b.name));

  const areaRows = [...areas.values()].map((a) => ({ ...a, needsOptIn: Math.max(0, a.mobile - a.optedIn) }));
  const remote = areaRows.filter((a) => a.channel === 'remote' && a.leads > 0).sort((a, b) => b.leads - a.leads);
  return {
    today,
    channels: Object.entries(CHANNELS).map(([id, c]) => ({ id, ...c, leads: channels[id] })),
    reps: repRows,
    areas: areaRows.filter((a) => a.leads > 0 || a.reps.length).sort((a, b) => (a.channel === b.channel ? b.leads - a.leads : a.channel === 'field' ? -1 : 1)),
    remote,
    outsidePune: other,
    totals: { reps: repRows.length, weekTarget: repRows.reduce((n, r) => n + r.plan, 0), coveredAreas: covered.size, remoteAreas: remote.length },
  };
}
