// App sessions: who has the rep app open, and whether the phone shares location with it.
// The app sends a small heartbeat (open, back on screen, every 5 minutes, location change). A heartbeat never carries
// a position: only the location permission state. Positions are taken only at check-in, as before.
// One record per rep per day: gt_sessions/{repId}_{day}.

import { isField } from './people.js';

export const LOC_STATES = ['on', 'off', 'ask', 'unknown']; // on = shared, off = blocked or switched off, ask = not asked yet
export const ONLINE_MIN = 10, IDLE_MIN = 60;
const PLATFORMS = ['android', 'iphone', 'desktop', 'other'];
const EVENTS = ['open', 'show', 'tick', 'loc'];
const MAX_CHANGES = 40; // location changes kept per day

/** Clean what the app sent. Unknown values fall back; nothing else is kept. */
export function cleanPing(b = {}) {
  const loc = LOC_STATES.includes(b.loc) ? b.loc : 'unknown';
  const platform = PLATFORMS.includes(b.platform) ? b.platform : 'other';
  const ev = EVENTS.includes(b.ev) ? b.ev : 'tick';
  const version = /^[\w.-]{1,20}$/.test(String(b.version || '')) ? String(b.version) : '';
  const standalone = b.standalone === true;
  return { loc, platform, ev, version, standalone };
}

/** Phone type from the user agent, for the admin's App column. */
export function platformOfUa(ua = '') {
  const s = String(ua);
  if (/iPhone|iPad|iPod/i.test(s)) return 'iphone';
  if (/Android/i.test(s)) return 'android';
  if (/Windows|Macintosh|Linux|CrOS/i.test(s)) return 'desktop';
  return 'other';
}

/** Merge one heartbeat into the day's record. `prev` may be null. Pure. */
export function mergeSession(prev, ping, { repId, day, at }) {
  const p = prev || { repId, day, first_at: at, opens: 0, pings: 0, loc_changes: [] };
  const changes = Array.isArray(p.loc_changes) ? p.loc_changes.slice(-MAX_CHANGES + 1) : [];
  const last = changes.at(-1);
  if (!last || last.loc !== ping.loc) changes.push({ at, loc: ping.loc });
  return {
    repId, day,
    first_at: p.first_at || at,
    last_at: at,
    opens: (p.opens || 0) + (ping.ev === 'open' ? 1 : 0),
    pings: (p.pings || 0) + 1,
    loc: ping.loc,
    loc_since: !last || last.loc !== ping.loc ? at : (p.loc_since || at),
    loc_changes: changes,
    platform: ping.platform,
    version: ping.version || p.version || '',
    standalone: !!ping.standalone,
  };
}

/** Online (seen in the last 10 minutes), idle (10-60), offline (longer, or not today). */
export function statusOf(lastAt, nowIso) {
  if (!lastAt) return 'offline';
  const min = (Date.parse(nowIso) - Date.parse(lastAt)) / 60000;
  return min <= ONLINE_MIN ? 'online' : min <= IDLE_MIN ? 'idle' : 'offline';
}

// ---------- the field day: sites covered, time since the last visit, gaps between visits ----------
export const GAP_WARN_MIN = 45; // no check-in for this long while the plan still has open clinics: flagged on Live
const minsBetween = (a, b) => { const m = (Date.parse(b) - Date.parse(a)) / 60000; return Number.isFinite(m) ? Math.max(0, Math.round(m)) : null; };
/**
 * One rep's day from their check-ins and plan. Check-in positions only (taken when a visit is reported), never tracking.
 * fieldStatus: not_started (no plan, no visit) · moving (visited within GAP_WARN_MIN) · gap (longer, plan not finished) · done (no open stops left).
 */
export function visitStats(visits, plan, now) {
  const v = [...visits].sort((a, b) => String(a.at).localeCompare(String(b.at)));
  const timeline = v.map((x, i) => ({ at: x.at || null, name: x.name || '', area: x.area || '', outcome: x.outcome || '', flagged: !!x.flagged,
    lat: Number.isFinite(x.lat) ? x.lat : null, lng: Number.isFinite(x.lng) ? x.lng : null, gapMin: i ? minsBetween(v[i - 1].at, x.at) : null }));
  const gaps = timeline.slice(1).map((t) => t.gapMin).filter((g) => g !== null);
  const st = plan?.stops || [];
  const planned = st.length, open = st.filter((x) => x.state === 'open').length, skipped = st.filter((x) => x.state === 'skipped').length;
  const last = v.at(-1);
  const since = last ? minsBetween(last.at, now) : plan?.startedAt ? minsBetween(plan.startedAt, now) : null;
  const fieldStatus = !plan && !v.length ? 'not_started' : planned && !open ? 'done' : since !== null && since > GAP_WARN_MIN ? 'gap' : 'moving';
  const n = (o) => v.filter((x) => x.outcome === o).length;
  return {
    planned, open, skipped, covered: v.length, firstVisitAt: v[0]?.at || null, lastVisitAt: last?.at || null,
    sinceMin: since, sinceFrom: last ? 'visit' : plan ? 'start' : null, lastClinic: last?.name || '', lastArea: last?.area || '',
    avgGapMin: gaps.length ? Math.round(gaps.reduce((a, b) => a + b, 0) / gaps.length) : null, maxGapMin: gaps.length ? Math.max(...gaps) : null,
    onboarded: n('onboarded'), interested: n('interested'), offsite: v.filter((x) => x.flagged).length, fieldStatus, timeline,
  };
}

/**
 * One row per active field rep for the admin's Live page: status, location state, last seen, day started,
 * visits against target, app. No phone numbers and no positions.
 */
export function liveRows({ reps, sessions, plans, visits, now }) {
  const byRep = new Map(sessions.map((s) => [s.repId, s]));
  const planOf = new Map(plans.map((p) => [p.repId, p]));
  const byRepVisits = new Map();
  for (const v of visits) byRepVisits.set(v.repId, [...(byRepVisits.get(v.repId) || []), v]);
  const field = reps.filter(isField);
  const order = { online: 0, idle: 1, offline: 2 };
  const rows = field.map((r) => {
    const s = byRep.get(r.id) || null, p = planOf.get(r.id) || null;
    const status = statusOf(s?.last_at, now);
    return {
      id: r.id, name: r.name || '',
      status, loc: s ? s.loc : null, locSince: s?.loc_since || null, offCount: s ? s.loc_changes.filter((c) => c.loc === 'off').length : 0,
      firstAt: s?.first_at || null, lastAt: s?.last_at || null, opens: s?.opens || 0,
      started: !!p, startedAt: p?.startedAt || null, areas: p?.areas || [],
      visits: (byRepVisits.get(r.id) || []).length, target: r.targets?.visitsPerDay || 15,
      ...visitStats(byRepVisits.get(r.id) || [], p, now),
      platform: s?.platform || null, version: s?.version || null, installed: !!s?.standalone,
    };
  }).sort((a, b) => order[a.status] - order[b.status] || String(b.lastAt || '').localeCompare(String(a.lastAt || '')) || a.name.localeCompare(b.name));
  const count = (f) => rows.filter(f).length;
  return {
    rows,
    totals: {
      reps: rows.length,
      online: count((r) => r.status === 'online'),
      opened: count((r) => !!r.firstAt),
      locOff: count((r) => r.status !== 'offline' && r.loc === 'off'),
      started: count((r) => r.started),
      visits: rows.reduce((n, r) => n + r.visits, 0),
      planned: rows.reduce((n, r) => n + r.planned, 0),
      onboarded: rows.reduce((n, r) => n + r.onboarded, 0),
      offsite: rows.reduce((n, r) => n + r.offsite, 0),
      gap: count((r) => r.fieldStatus === 'gap'),
      done: count((r) => r.fieldStatus === 'done'),
    },
  };
}
