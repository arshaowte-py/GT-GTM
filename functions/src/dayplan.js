// The rep's saved plan for one day (gt_beats/{repId}_{day}). Pure functions, no I/O.
// The list is built once when the rep starts the day, so it does not reshuffle, and two reps never get the same clinic.
// Phones are never stored here: they are added from the contact when the list is sent to its own rep.
import { mobilesOf } from './beat.js';
import { isLatLng } from './geo.js';

export const MAX_AREAS = 4;
export const SKIP_REASONS = {
  closed_now: 'Closed right now',
  closed_for_good: 'Shut down or moved',
  not_found: 'Could not find it',
  not_a_clinic: 'Not a physio clinic',
  no_time: 'Ran out of time',
  other: 'Other',
};

export const planId = (repId, day) => `${repId}_${day}`;
const stripStop = ({ phones, score, ...s }) => ({ ...s, state: 'open' });

/** A new plan, or a restart of today's plan in other localities: stops already visited or skipped stay on record. */
export function makePlan({ repId, repName = '', day, areas, start, stops, at, prev = null }) {
  const kept = (prev?.stops || []).filter((s) => s.state !== 'open');
  const from = kept.length;
  return {
    repId, repName, day, areas: [...areas],
    start: isLatLng(start) ? { lat: start.lat, lng: start.lng } : null,
    startedAt: prev?.startedAt || at, updatedAt: at, restarts: prev ? (prev.restarts || 0) + 1 : 0,
    stops: [...kept, ...stops.map((s, i) => ({ ...stripStop(s), seq: from + i + 1 }))],
  };
}

/** Add stops to the end of the plan (Add nearby). */
export function appendStops(plan, stops, at) {
  const from = plan.stops.length;
  return { ...plan, updatedAt: at, stops: [...plan.stops, ...stops.map((s, i) => ({ ...stripStop(s), seq: from + i + 1, added: true }))] };
}

/** Mark one stop visited or skipped. Returns null when the stop is not on the plan. */
export function markStop(plan, stopId, state, extra = {}, at) {
  if (!plan || !plan.stops.some((s) => s.stopId === stopId)) return null;
  return { ...plan, updatedAt: at, stops: plan.stops.map((s) => (s.stopId === stopId ? { ...s, ...extra, state, at } : s)) };
}

export const openStops = (plan) => (plan?.stops || []).filter((s) => s.state === 'open');

/** Stops another rep holds today (open on their plan). They are left out of this rep's list. */
export function takenByOthers(plans, repId) {
  const out = new Set();
  for (const p of plans) if (p.repId !== repId) for (const s of p.stops || []) if (s.state === 'open') out.add(s.stopId);
  return out;
}

/** Everything on this rep's own plan (any state), so a restart or Add nearby never repeats a stop. */
export const ownStops = (plan) => new Set((plan?.stops || []).map((s) => s.stopId));

/** Open stops for the rep's screen, with mobiles taken fresh from the contact (and dropped if it turned DNC). */
export function stopsForRep(plan, contactsById, blockReason) {
  const out = [];
  for (const s of openStops(plan)) {
    const c = contactsById.get(s.contactId);
    if (!c || blockReason(c)) continue;
    out.push({ ...s, phones: mobilesOf(c) });
  }
  return out;
}

/** Counts for the header: planned, visited, skipped, open. */
export function planSummary(plan) {
  const st = plan?.stops || [];
  return {
    areas: plan?.areas || [], startedAt: plan?.startedAt || null, planned: st.length,
    visited: st.filter((s) => s.state === 'visited').length, skipped: st.filter((s) => s.state === 'skipped').length,
    open: st.filter((s) => s.state === 'open').length,
    ...(plan?.assignedBy ? { assigned: true, assignedBy: plan.assignedBy } : {}),
  };
}

/** Check the Start my day request. areas must be in the rep's patch. */
export function validateStart(body, patch) {
  const b = body || {};
  const areas = [...new Set((Array.isArray(b.areas) ? b.areas : []).map(String))];
  if (!areas.length || areas.length > MAX_AREAS) return { ok: false, error: 'areas' };
  if (areas.some((a) => !patch.includes(a))) return { ok: false, error: 'not_your_area' };
  const lat = Number(b.lat), lng = Number(b.lng);
  return { ok: true, value: { areas, start: isLatLng({ lat, lng }) ? { lat, lng } : null } };
}

export function validateSkip(body) {
  const b = body || {};
  if (typeof b.stopId !== 'string' || !b.stopId || b.stopId.length > 200) return { ok: false, error: 'stopId' };
  if (!SKIP_REASONS[b.reason]) return { ok: false, error: 'reason' };
  const note = String(b.note || '').trim().slice(0, 200);
  if (b.reason === 'other' && note.length < 3) return { ok: false, error: 'note' };
  return { ok: true, value: { stopId: b.stopId, reason: b.reason, note } };
}
