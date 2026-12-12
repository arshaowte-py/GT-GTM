// App sessions: who has the rep app open, and whether the phone shares location with it.
// The app sends a small heartbeat (open, back on screen, every 5 minutes, location change). A heartbeat never carries
// a position: only the location permission state. Positions are taken only at check-in, as before.
// One record per rep per day: gt_sessions/{repId}_{day}.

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

/**
 * One row per active field rep for the admin's Live page: status, location state, last seen, day started,
 * visits against target, app. No phone numbers and no positions.
 */
export function liveRows({ reps, sessions, plans, visits, now }) {
  const byRep = new Map(sessions.map((s) => [s.repId, s]));
  const planOf = new Map(plans.map((p) => [p.repId, p]));
  const done = new Map();
  for (const v of visits) done.set(v.repId, (done.get(v.repId) || 0) + 1);
  const field = reps.filter((r) => r.active !== false && String(r.role || '').toLowerCase() !== 'admin');
  const order = { online: 0, idle: 1, offline: 2 };
  const rows = field.map((r) => {
    const s = byRep.get(r.id) || null, p = planOf.get(r.id) || null;
    const status = statusOf(s?.last_at, now);
    return {
      id: r.id, name: r.name || '',
      status, loc: s ? s.loc : null, locSince: s?.loc_since || null, offCount: s ? s.loc_changes.filter((c) => c.loc === 'off').length : 0,
      firstAt: s?.first_at || null, lastAt: s?.last_at || null, opens: s?.opens || 0,
      started: !!p, startedAt: p?.startedAt || null, areas: p?.areas || [],
      visits: done.get(r.id) || 0, target: r.targets?.visitsPerDay || 15,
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
    },
  };
}
