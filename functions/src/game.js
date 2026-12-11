// Gamification for GT reps: points, daily mission, streak, level, badges. Pure functions over gt_visits rows.
// Points reward what helps acquisition: honest check-ins, real conversations, and above all onboarded partners.
// A flagged (off-site) check-in earns little, so gaming the GPS doesn't pay.

export const POINTS = {
  visit: 10,          // check-in at the clinic (within 200 m)
  flaggedVisit: 2,    // check-in flagged as off-site / no GPS
  met: 5, interested: 15, onboarded: 60, revisit: 5, not_met: 0,
  note: 2,            // a useful note (20+ characters)
  missionDone: 25,    // daily visit target hit
};

export const LEVELS = [
  { name: 'Rookie', min: 0 }, { name: 'Scout', min: 300 }, { name: 'Pro', min: 1000 },
  { name: 'Champion', min: 2500 }, { name: 'Legend', min: 5000 },
];

export const BADGES = {
  first_onboard: { label: 'First partner', hint: 'Onboard your first clinic' },
  hat_trick: { label: 'Hat-trick', hint: '3 onboarded in one day' },
  perfect_day: { label: 'Perfect day', hint: 'Hit the daily target with no flagged check-ins' },
  explorer: { label: 'Explorer', hint: 'Visit clinics in 5 different localities' },
  streak_5: { label: 'On fire', hint: '5 target days in a row' },
  closer: { label: 'Closer', hint: '10 partners onboarded' },
};

export function visitPoints(v) {
  let p = v.flagged ? POINTS.flaggedVisit : POINTS.visit;
  if (!v.flagged) p += POINTS[v.outcome] || 0;
  else if (v.outcome === 'onboarded') p += Math.round(POINTS.onboarded / 2); // still counts, but check it
  if ((v.noteLen || 0) >= 20) p += POINTS.note;
  return p;
}

export const levelOf = (pts) => {
  let i = 0; while (i + 1 < LEVELS.length && pts >= LEVELS[i + 1].min) i++;
  const next = LEVELS[i + 1] || null;
  return { name: LEVELS[i].name, index: i, points: pts, next: next ? { name: next.name, at: next.min, left: next.min - pts } : null };
};

/** Group one rep's visits by day → { day: {visits, onboarded, flagged, points} }. */
function byDay(visits, target) {
  const d = {};
  for (const v of visits) {
    const x = (d[v.day] = d[v.day] || { visits: 0, onboarded: 0, flagged: 0, points: 0 });
    x.visits++; if (v.outcome === 'onboarded') x.onboarded++; if (v.flagged) x.flagged++;
    x.points += visitPoints(v);
  }
  for (const x of Object.values(d)) if (x.visits >= target) x.points += POINTS.missionDone;
  return d;
}

const prevDay = (day) => new Date(Date.parse(day) - 86400000).toISOString().slice(0, 10);
const isSunday = (day) => new Date(Date.parse(day)).getUTCDay() === 0;

/**
 * A rep's game state.
 * visits: this rep's gt_visits (all time, or at least this week + enough for the streak)
 */
export function repGame(visits, { today, week, target = 15 }) {
  const days = byDay(visits, target);
  const total = Object.values(days).reduce((s, x) => s + x.points, 0);
  const weekPts = Object.entries(days).filter(([d]) => d >= week).reduce((s, [, x]) => s + x.points, 0);
  const t = days[today] || { visits: 0, onboarded: 0, flagged: 0, points: 0 };

  // Streak: consecutive target days ending today (or yesterday, if today isn't done yet). Sundays are skipped.
  let streak = 0, d = (t.visits >= target) ? today : prevDay(today);
  for (let guard = 0; guard < 400; guard++) {
    if (isSunday(d)) { d = prevDay(d); continue; }
    if ((days[d]?.visits || 0) >= target) { streak++; d = prevDay(d); } else break;
  }

  const onboardedAll = visits.filter((v) => v.outcome === 'onboarded').length;
  const areas = new Set(visits.filter((v) => !v.flagged && v.area).map((v) => v.area));
  const badges = [];
  if (onboardedAll >= 1) badges.push('first_onboard');
  if (Object.values(days).some((x) => x.onboarded >= 3)) badges.push('hat_trick');
  if (Object.values(days).some((x) => x.visits >= target && x.flagged === 0)) badges.push('perfect_day');
  if (areas.size >= 5) badges.push('explorer');
  if (streak >= 5) badges.push('streak_5');
  if (onboardedAll >= 10) badges.push('closer');

  return {
    points: { total, week: weekPts, today: t.points },
    level: levelOf(total),
    mission: { target, done: t.visits, complete: t.visits >= target, bonus: POINTS.missionDone },
    streak,
    badges: Object.entries(BADGES).map(([id, b]) => ({ id, ...b, earned: badges.includes(id) })),
  };
}

/** Weekly points table for all active reps. */
export function weeklyBoard(visits, reps, { today, week }) {
  return reps.map((r) => {
    const mine = visits.filter((v) => v.repId === r.id);
    const g = repGame(mine, { today, week, target: r.targets?.visitsPerDay || 15 });
    return { id: r.id, name: r.name || '', week: g.points.week, level: g.level.name, streak: g.streak };
  }).sort((a, b) => b.week - a.week || a.name.localeCompare(b.name));
}
