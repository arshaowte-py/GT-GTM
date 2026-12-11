// Demo data for ?demo=1. Every clinic, person and number here is made up. Nothing is sent anywhere.
const PTS = { met: 5, interested: 15, onboarded: 60, revisit: 5, not_met: 0 };
const AREAS = [['Baner', 'West', 1.2], ['Aundh', 'West', 2.4], ['Pashan', 'West', 2.9], ['Bavdhan', 'West', 5.1]];
const names = [
  ['Sample Physio Clinic A', 'Baner', 18.5596, 73.7869], ['Sample Spine Care B', 'Baner', 18.5631, 73.7832], ['Sample Rehab Centre C', 'Baner', 18.5672, 73.7795],
  ['Sample Physio D', 'Aundh', 18.5602, 73.8075], ['Sample Sports Physio E', 'Aundh', 18.5571, 73.8102], ['Sample Clinic F', 'Aundh', 18.5549, 73.8131],
  ['Sample Wellness G', 'Pashan', 18.5414, 73.7925], ['Sample Ortho Physio H', 'Pashan', 18.5377, 73.7961], ['Sample Clinic I', 'Bavdhan', 18.5196, 73.7771],
];
const st = {
  target: 8, streak: 3, total: 412, today: 62, onboardedWeek: 2,
  plan: null, skipped: [], areas: [],
  all: names.map(([name, area, lat, lng], i) => ({ stopId: 'demo' + i, contactId: 'demo' + i, seq: i + 1, name, area, zone: 'West', address: `Demo address, ${area}, Pune`, lat, lng, phones: ['+910000000000'], lastVisit: i === 2 ? { outcome: 'interested' } : null, revisitDue: i === 2, directions: `https://www.google.com/maps/dir/?api=1&destination=${lat},${lng}` })),
  done: [
    { stopId: 'x1', name: 'Sample Clinic J', outcome: 'met', flagged: false, points: 15 },
    { stopId: 'x2', name: 'Sample Physio K', outcome: 'interested', flagged: false, points: 27 },
    { stopId: 'x3', name: 'Sample Rehab L', outcome: 'not_met', flagged: true, points: 2 },
    { stopId: 'x4', name: 'Sample Care M', outcome: 'met', flagged: false, points: 17 },
  ],
  badges: { first_onboard: true },
};
const SKIP = { closed_now: 1, closed_for_good: 1, not_found: 1, not_a_clinic: 1, no_time: 1, other: 1 };
const openStops = () => st.all.filter((s) => s.state === 'open');
function suggest() {
  const taken = new Set(st.all.filter((s) => s.state).map((s) => s.stopId));
  return AREAS.map(([area, zone, km]) => {
    const here = st.all.filter((s) => s.area === area && !taken.has(s.stopId));
    return { area, zone, open: here.length, due: here.filter((s) => s.revisitDue).length, fresh: here.filter((s) => !s.lastVisit).length, km };
  }).sort((a, b) => (b.open > 0) - (a.open > 0) || (b.due * 3 + b.open - b.km * 0.8) - (a.due * 3 + a.open - a.km * 0.8));
}
function planSum() {
  const p = st.all.filter((s) => s.state);
  return st.plan ? { areas: st.areas, startedAt: st.plan, planned: p.length, visited: p.filter((s) => s.state === 'visited').length, skipped: p.filter((s) => s.state === 'skipped').length, open: openStops().length } : null;
}
function today() {
  return { day: 'demo', plan: planSum(), stops: openStops().map((s, i) => ({ ...s, seq: i + 1 })), suggest: suggest(), skipped: st.skipped, done: st.done, game: game(), week: { onboarded: st.onboardedWeek }, targets: { visitsPerDay: st.target, onboardPerWeek: 5 }, patch: { localities: AREAS.map((a) => a[0]), zones: [] } };
}
const err = (code, status = 400) => { const e = new Error(code); e.status = status; throw e; };
const LEVELS = [['Rookie', 0], ['Scout', 300], ['Pro', 1000], ['Champion', 2500], ['Legend', 5000]];
const BADGES = [['first_onboard', 'First partner', 'Onboard your first clinic'], ['hat_trick', 'Hat-trick', '3 onboarded in one day'], ['perfect_day', 'Perfect day', 'Hit the daily target with no flagged check-ins'], ['explorer', 'Explorer', 'Visit clinics in 5 different localities'], ['streak_5', 'On fire', '5 target days in a row'], ['closer', 'Closer', '10 partners onboarded']];
function game() {
  let i = 0; while (i + 1 < LEVELS.length && st.total >= LEVELS[i + 1][1]) i++;
  const next = LEVELS[i + 1];
  return {
    points: { total: st.total, week: st.total - 150, today: st.today },
    level: { name: LEVELS[i][0], index: i, points: st.total, next: next ? { name: next[0], at: next[1], left: next[1] - st.total } : null },
    mission: { target: st.target, done: st.done.length, complete: st.done.length >= st.target, bonus: 25 },
    streak: st.streak,
    badges: BADGES.map(([id, label, hint]) => ({ id, label, hint, earned: !!st.badges[id] })),
  };
}
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
export async function demoApi(path, body) {
  await wait(350);
  if (path === '/me') return { name: 'Asha Demo', role: 'rep', localities: AREAS.map((a) => a[0]), zones: [] };
  if (path.startsWith('/rep/today')) return today();
  if (path === '/rep/start') {
    if (!body.areas?.length) err('invalid_areas');
    for (const s of st.all) if (s.state === 'open') s.state = null;
    st.areas = body.areas; st.plan = st.plan || new Date().toISOString();
    st.all.filter((s) => !s.state && body.areas.includes(s.area)).slice(0, st.target + 3).forEach((s) => { s.state = 'open'; });
    return today();
  }
  if (path === '/rep/more') { const add = st.all.filter((s) => !s.state).slice(0, 5); add.forEach((s) => { s.state = 'open'; s.added = true; }); return { added: add.length, ...today() }; }
  if (path === '/rep/skip') {
    const s = st.all.find((x) => x.stopId === body.stopId && x.state === 'open'); if (!s) err('not_on_plan', 404); if (!SKIP[body.reason]) err('invalid_reason');
    s.state = 'skipped'; st.skipped.push({ stopId: s.stopId, name: s.name, area: s.area, reason: body.reason }); return { ok: true, plan: planSum() };
  }
  if (path === '/rep/ranks') return { week: 'demo', board: [['Ravi Demo', 388, 'Scout', 4], ['Asha Demo', st.total - 150, game().level.name, st.streak], ['Meera Demo', 214, 'Rookie', 1], ['Imran Demo', 180, 'Rookie', 0], ['Sneha Demo', 96, 'Rookie', 0]].sort((a, b) => b[1] - a[1]).map(([name, points, level, streak], i) => ({ rank: i + 1, name, points, level, streak, me: name === 'Asha Demo' })) };
  if (path === '/rep/invite') { const code = 'ASHA821', link = 'https://fridocare-gt.web.app/i/' + code, message = `Hello Doctor, here is the Frido Care app for physiotherapists:\n${link}\n\nOnboarding code: ${code}`; return { code, link, message, whatsapp: 'https://wa.me/?text=' + encodeURIComponent(message), opens: { total: 14, android: 11, ios: 3 } }; }
  if (path === '/rep/invites' && !body) return { invites: [{ id: 'a', name: 'Dr. Sample A', audience: 'solo', at: new Date(Date.now() - 36e5).toISOString(), clicks: { play: 1, ios: 0, brochure: 1 } }, { id: 'b', name: 'Sample Clinic B', audience: 'clinic', at: new Date(Date.now() - 9e7).toISOString(), clicks: { play: 0, ios: 0, brochure: 0 } }] };
  if (path === '/rep/invites') return { id: 'demo1234', whatsapp: 'https://wa.me/?text=' + encodeURIComponent('Demo invite') };
  if (path === '/rep/visit') {
    if (!body.photo?.data?.startsWith('data:image/jpeg')) err('invalid_photo');
    if ((body.note || '').trim().length < 10) err('invalid_summary');
    const s = st.all.find((x) => x.stopId === body.stopId);
    const was = game();
    const far = !body.fix;
    let earned = far ? 2 : 10 + PTS[body.outcome]; if ((body.note || '').trim().length >= 20) earned += 2;
    s.state = 'visited';
    st.done = [...st.done, { stopId: s.stopId, name: s.name, outcome: body.outcome, flagged: far, points: earned }];
    if (body.outcome === 'onboarded') { st.onboardedWeek++; }
    const justDone = st.done.length === st.target; if (justDone) { earned += 25; st.streak++; }
    st.total += earned; st.today += earned;
    const g = game();
    return { ok: true, flagged: far, earned, missionJustDone: justDone, newBadges: [], levelUp: g.level.index > was.level.index ? g.level.name : null, game: g };
  }
  return {};
}
