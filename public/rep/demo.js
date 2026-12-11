// Demo data for ?demo=1. Every clinic, person and number here is made up. Nothing is sent anywhere.
const PTS = { met: 5, interested: 15, onboarded: 60, revisit: 5, not_met: 0 };
const names = [
  ['Sample Physio Clinic A', 'Baner', 18.5596, 73.7869], ['Sample Spine Care B', 'Baner', 18.5631, 73.7832], ['Sample Rehab Centre C', 'Baner', 18.5672, 73.7795],
  ['Sample Physio D', 'Aundh', 18.5602, 73.8075], ['Sample Sports Physio E', 'Aundh', 18.5571, 73.8102], ['Sample Clinic F', 'Aundh', 18.5549, 73.8131],
  ['Sample Wellness G', 'Pashan', 18.5414, 73.7925], ['Sample Ortho Physio H', 'Pashan', 18.5377, 73.7961], ['Sample Clinic I', 'Bavdhan', 18.5196, 73.7771],
];
const st = {
  target: 8, streak: 3, total: 412, today: 62, onboardedWeek: 2,
  stops: names.map(([name, area, lat, lng], i) => ({ stopId: 'demo' + i, contactId: 'demo' + i, seq: i + 1, name, area, zone: 'West', address: `Demo address, ${area}, Pune`, lat, lng, phones: ['+910000000000'], lastVisit: i === 2 ? { outcome: 'interested' } : null, revisitDue: i === 2, directions: `https://www.google.com/maps/dir/?api=1&destination=${lat},${lng}` })),
  done: [
    { stopId: 'x1', name: 'Sample Clinic J', outcome: 'met', flagged: false, points: 15 },
    { stopId: 'x2', name: 'Sample Physio K', outcome: 'interested', flagged: false, points: 27 },
    { stopId: 'x3', name: 'Sample Rehab L', outcome: 'not_met', flagged: true, points: 2 },
    { stopId: 'x4', name: 'Sample Care M', outcome: 'met', flagged: false, points: 17 },
  ],
  badges: { first_onboard: true },
};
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
  if (path === '/me') return { name: 'Asha Demo', role: 'rep', localities: ['Baner', 'Aundh', 'Pashan'], zones: [] };
  if (path.startsWith('/rep/today')) return { day: 'demo', stops: st.stops.map((s, i) => ({ ...s, seq: i + 1 })), done: st.done, game: game(), week: { onboarded: st.onboardedWeek }, targets: { visitsPerDay: st.target, onboardPerWeek: 5 }, patch: { localities: ['Baner', 'Aundh', 'Pashan'], zones: [] } };
  if (path === '/rep/ranks') return { week: 'demo', board: [['Ravi Demo', 388, 'Scout', 4], ['Asha Demo', st.total - 150, game().level.name, st.streak], ['Meera Demo', 214, 'Rookie', 1], ['Imran Demo', 180, 'Rookie', 0], ['Sneha Demo', 96, 'Rookie', 0]].sort((a, b) => b[1] - a[1]).map(([name, points, level, streak], i) => ({ rank: i + 1, name, points, level, streak, me: name === 'Asha Demo' })) };
  if (path === '/rep/invite') { const code = 'ASHA821', link = 'https://fridogt.web.app/i/' + code, message = `Hello Doctor, here is the Frido Care app for physiotherapists:\n${link}\n\nUse my code ${code} when you sign up.`; return { code, link, message, whatsapp: 'https://wa.me/?text=' + encodeURIComponent(message), opens: { total: 14, android: 11, ios: 3 } }; }
  if (path === '/rep/visit') {
    const s = st.stops.find((x) => x.stopId === body.stopId);
    const was = game();
    const far = !body.fix;
    let earned = far ? 2 : 10 + PTS[body.outcome]; if ((body.note || '').trim().length >= 20) earned += 2;
    st.stops = st.stops.filter((x) => x !== s);
    st.done = [...st.done, { stopId: s.stopId, name: s.name, outcome: body.outcome, flagged: far, points: earned }];
    if (body.outcome === 'onboarded') { st.onboardedWeek++; }
    const justDone = st.done.length === st.target; if (justDone) { earned += 25; st.streak++; }
    st.total += earned; st.today += earned;
    const g = game();
    return { ok: true, flagged: far, earned, missionJustDone: justDone, newBadges: [], levelUp: g.level.index > was.level.index ? g.level.name : null, game: g };
  }
  return {};
}
