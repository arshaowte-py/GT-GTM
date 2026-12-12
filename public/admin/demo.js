// Sample numbers for ?demo=1. Every figure and name here is made up; nothing is sent anywhere.
const LL = {"Kothrud": [18.5074, 73.8077], "Baner": [18.559, 73.7868], "Aundh": [18.558, 73.8075], "Bavdhan": [18.512, 73.778], "Pashan": [18.541, 73.793], "Warje": [18.48, 73.8], "Karve Nagar": [18.49, 73.82], "Erandwane": [18.508, 73.834], "Wakad": [18.599, 73.762], "Hinjewadi": [18.591, 73.739], "Pimple Saudagar": [18.598, 73.798], "Pimpri": [18.628, 73.8], "Chinchwad": [18.645, 73.785], "Vishrantwadi": [18.578, 73.878], "Yerwada": [18.553, 73.88], "Dhanori": [18.595, 73.898], "Viman Nagar": [18.568, 73.914], "Kharadi": [18.551, 73.941], "Kalyani Nagar": [18.548, 73.902], "Koregaon Park": [18.536, 73.894], "Wagholi": [18.58, 73.983], "Hadapsar": [18.509, 73.926], "Magarpatta": [18.515, 73.927], "Mundhwa": [18.532, 73.93], "Katraj": [18.453, 73.858], "Kondhwa": [18.469, 73.89], "Sinhagad Road": [18.478, 73.82], "Bibwewadi": [18.475, 73.864], "Dhankawadi": [18.464, 73.853], "Undri": [18.456, 73.912], "NIBM": [18.472, 73.903], "Shivajinagar": [18.531, 73.847], "Deccan": [18.517, 73.841], "Camp": [18.512, 73.879], "Sadashiv Peth": [18.511, 73.85], "Swargate": [18.501, 73.863], "Kasba Peth": [18.52, 73.857]};
const ZONES = {"West": ["Kothrud", "Baner", "Aundh", "Bavdhan", "Pashan", "Warje", "Karve Nagar", "Erandwane"], "North": ["Wakad", "Hinjewadi", "Pimple Saudagar", "Pimpri", "Chinchwad", "Vishrantwadi", "Yerwada", "Dhanori"], "East": ["Viman Nagar", "Kharadi", "Kalyani Nagar", "Koregaon Park", "Wagholi", "Hadapsar", "Magarpatta", "Mundhwa"], "South": ["Katraj", "Kondhwa", "Sinhagad Road", "Bibwewadi", "Dhankawadi", "Undri", "NIBM"], "Central": ["Shivajinagar", "Deccan", "Camp", "Sadashiv Peth", "Swargate", "Kasba Peth"]};
const zoneOf = (a) => Object.keys(ZONES).find((z) => ZONES[z].includes(a));
let seed = 7; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
const areas = Object.entries(LL).map(([area, [lat, lng]]) => { const contacts = Math.round(20 + rnd() * rnd() * 260), mobile = Math.round(contacts * (0.8 + rnd() * 0.15)), visited = Math.round(contacts * rnd() * 0.25); return { area, zone: zoneOf(area), lat, lng, contacts, mobile, uncalled: Math.round(mobile * (0.4 + rnd() * 0.5)), visited, converted: Math.round(visited * rnd() * 0.3), bySegment: {} }; });
const points = areas.flatMap((a) => Array.from({ length: Math.round(a.contacts / 12) }, () => [a.lat + (rnd() - 0.5) * 0.02, a.lng + (rnd() - 0.5) * 0.02, 'physio_org', 0, 1]));
const sum = (k) => areas.reduce((s, a) => s + a[k], 0);
const keys = { APIFY_TOKEN: '••••9f2c', SERPAPI_KEY: null, DATABAR_API_KEY: null };
const reps = [['Asha Demo', '••••••0821', ['Baner', 'Aundh', 'Pashan'], 'FC-ASHA01'], ['Ravi Demo', '••••••0412', ['Kothrud', 'Warje'], 'FC-RAVI02'], ['Meera Demo', '••••••0077', ['Wakad', 'Hinjewadi'], ''], ['Imran Demo', '••••••0931', ['Kharadi', 'Viman Nagar'], 'FC-IMRAN04']];
const now = Date.now();
export async function demoApi(path, body) {
  await new Promise((r) => setTimeout(r, 250));
  if (path === '/admin/map') { const c = sum('contacts'); return { city: 'Pune', totals: { contacts: c + 640, placed: c, exact: points.length, mobile: sum('mobile') + 560, dnc: 12, visited: sum('visited'), byStage: [Math.round(c * 0.82) + 640, Math.round(c * 0.09), Math.round(c * 0.06), Math.round(c * 0.02), sum('converted')], bySegment: {} }, areas, points, other: [{ name: 'Pune (no locality)', n: 310 }, { name: 'Mumbai', n: 142 }, { name: 'Bengaluru', n: 96 }, { name: 'No city', n: 92 }] }; }
  if (path === '/lab') return { sources: [
    { id: 'gplaces', name: 'Google Maps (official API)', key: null, unit: 'requests', free: 1000, note: 'Phone and website. 1,000 requests free a month, then $35 per 1,000.' },
    { id: 'apify', name: 'Google Maps via Apify', key: 'APIFY_TOKEN', unit: 'places', free: 1250, note: 'About 1,250 places free a month, then $4 per 1,000. Against Google\'s terms.' },
    { id: 'serpapi', name: 'SerpAPI (Google Maps results)', key: 'SERPAPI_KEY', unit: 'searches', free: 250, note: '250 searches free a month, then $25 per 1,000.' },
    { id: 'osm', name: 'OpenStreetMap', key: null, unit: 'query', free: null, note: 'Free, no key. Public servers often refuse busy networks.' },
    { id: 'justdial', name: 'Justdial via Apify', key: 'APIFY_TOKEN', unit: 'listing', free: 0, note: 'Directory listings with phones. About $2–3 per 1,000 (community actor). Against Justdial\'s terms.' },
    { id: 'practo', name: 'Practo via Apify', key: 'APIFY_TOKEN', unit: 'doctor', free: 0, note: 'Physiotherapists and their clinics. About $3–5 per 1,000 (community actor). Against Practo\'s terms.' }],
    keys, usage: { gplaces: 86, apify: 120 }, zones: { pune: ZONES },
    actors: { justdial: { actor: 'themineworks/justdial-business', input: { searchQuery: '{q}', city: '{city}', maxResults: '{n}' }, custom: false }, practo: { actor: 'crawlergang/practo-scraper', input: { city: '{citylc}', specialty: 'physiotherapist', maxItems: '{n}' }, custom: false } } };
  if (path === '/lab/enrich' && !body) return { clinics: 1840, noMobile: 412, website: 138, findsite: 221, enriched: 96 };
  if (path === '/lab/enrich') return body.kind === 'website' ? { checked: 20, reached: 18, gotMobile: 7, gotEmail: 9, pages: 31 } : { checked: 10, searches: 10, sites: 6 };
  if (path === '/lab/autoscout') { const pick = ZONES.West.slice(0, 5); return { plan: { goal: 100, seg: 'clinic', city: 'Pune', zone: 'West', rate: 0.06, need: 1667, have: 612, gap: 1055, pick, requests: 15, quoteNote: 'Google Maps: about 15 requests (≈225 places)', usdIfPaid: 0.53, warn: '' },
    capInr: body.capInr, inr: body.capInr >= 200 ? 168 : 0, steps: pick.slice(0, body.capInr >= 200 ? 5 : 3).map((area, i) => ({ area, source: i < 3 ? 'gplaces' : 'justdial', name: i < 3 ? 'Google Maps (official API)' : 'Justdial via Apify', units: i < 3 ? 3 : 60, inr: i < 3 ? 0 : 84, paid: i >= 3 })),
    skipped: body.capInr >= 200 ? [] : pick.slice(3).map((area) => ({ area, why: 'over_cap', inr: 84 })) }; }
  if (path === '/lab/actor') return { actors: { justdial: { actor: body.actor || 'themineworks/justdial-business', input: body.input || {}, custom: !body.reset }, practo: { actor: 'crawlergang/practo-scraper', input: {}, custom: false } } };
  if (path === '/lab/databar') return { ok: false, error: 'no_key' };
  if (path === '/lab/key') { keys[body.name] = '••••' + String(body.value).slice(-4); return { keys }; }
  if (path === '/lab/areas') return { areas: areas.map((a, i) => ({ area: a.area, zone: a.zone, contacts: a.contacts, uncalledMobiles: a.uncalled, lastScouted: i % 4 === 0 ? 'x' : null, ageDays: i % 4 === 0 ? 3 + i : null, recent: i % 4 === 0 })).sort((x, y) => Object.keys(ZONES).indexOf(x.zone) - Object.keys(ZONES).indexOf(y.zone)) };
  if (path === '/lab/runs') return { runs: [{ at: '2026-12-12T01:10', name: 'Google Maps (official API)', city: 'Pune', area: 'Baner', ok: true, found: 58, mobile: 51, new: 22, inr: 0 }, { at: '2026-12-11T22:40', name: 'Google Maps (official API)', city: 'Pune', area: '', ok: true, found: 94, mobile: 90, new: 14, inr: 0 }, { at: '2026-12-11T21:05', name: 'OpenStreetMap', city: 'Pune', area: '', ok: false, error: 'OpenStreetMap servers refused the query.' }] };
  if (path === '/lab/plan') { const west = ZONES.West; const pick = west.filter((_, i) => i % 4 !== 1).slice(0, 6); return { plan: { goal: 100, seg: 'clinic', city: 'Pune', zone: 'West', rate: 0.06, need: 1667, have: 612, gap: 1055, pick, requests: pick.length * 3, quoteNote: `Google Maps: about ${pick.length * 3} requests (≈${pick.length * 45} places)`, usdIfPaid: 0.63, warn: 'This area holds roughly 360 places in total, short of the 1,055 still needed. Widen the area or lift the conversion rates.' } }; }
  if (path === '/lab/run') return { results: [{ ok: true, found: 52 + Math.round(rnd() * 8), new: 18 + Math.round(rnd() * 20), mobile: 45 }] };
  if (path === '/admin/reps') return { zones: { pune: ZONES }, reps: reps.map(([name, phone, localities, code], i) => ({ id: 'r' + i, name, phone, role: 'rep', calendar: i === 0 ? { mon: ['Baner'], wed: ['Aundh', 'Pashan'], fri: ['Baner', 'Aundh'] } : {}, active: true, code, zones: [], localities, targets: { visitsPerDay: 15, onboardPerWeek: 5 } })) };
  if (path === '/admin/overview') return { week: '2026-12-07', leaderboard: reps.map(([name, phone, loc], i) => ({ name, phone, today: [6, 9, 3, 5][i], week: [41, 52, 18, 33][i], onboardedWeek: [3, 4, 1, 2][i], interestedWeek: [9, 11, 4, 6][i], flaggedWeek: [0, 1, 4, 0][i], targets: { visitsPerDay: 15, onboardPerWeek: 5 }, lastAt: new Date(now - (i + 1) * 9e5).toISOString(), lastArea: loc[0] })), live: [['Ravi Demo', 'Sample Clinic A', 'Kothrud', 'interested', false, 40], ['Asha Demo', 'Sample Physio B', 'Baner', 'met', false, 25], ['Meera Demo', 'Sample Rehab C', 'Wakad', 'not_met', true, 640]].map(([rep, name, area, outcome, flagged, distanceM], i) => ({ at: new Date(now - (i + 1) * 6e5).toISOString(), rep, name, area, outcome, flagged, distanceM })) };
  if (path === '/admin/invites') return { summary: { sent: 3, anyOpen: 2, play: 2, ios: 0, brochure: 1 }, invites: [['Asha Demo', 'Dr. Sample A', 'solo', 1, 0, 1], ['Ravi Demo', 'Sample Clinic B', 'clinic', 2, 0, 0], ['Asha Demo', 'Dr. Sample C', 'solo', 0, 0, 0]].map(([rep, name, audience, play, ios, brochure], i) => ({ at: new Date(now - (i + 1) * 36e5).toISOString(), rep, name, audience, clicks: { play, ios, brochure } })) };
  if (path.startsWith('/admin/plans')) return { day: 'demo', plans: [
    { rep: 'Asha Demo', areas: ['Baner', 'Aundh'], startedAt: new Date(now - 5 * 36e5).toISOString(), restarts: 0, planned: 18, visited: 9, skipped: 2, open: 7, skips: [{ name: 'Sample Physio N', area: 'Baner', reason: 'Closed right now', note: '', at: new Date(now - 3 * 36e5).toISOString() }, { name: 'Sample Clinic O', area: 'Aundh', reason: 'Shut down or moved', note: 'Board says moved to Wakad', at: new Date(now - 2 * 36e5).toISOString() }] },
    { rep: 'Ravi Demo', areas: ['Kothrud'], startedAt: new Date(now - 6 * 36e5).toISOString(), restarts: 1, planned: 21, visited: 12, skipped: 1, open: 8, skips: [{ name: 'Sample Rehab P', area: 'Kothrud', reason: 'Not a physio clinic', note: '', at: new Date(now - 4 * 36e5).toISOString() }] },
    { rep: 'Meera Demo', areas: ['Wakad', 'Hinjewadi'], startedAt: new Date(now - 3 * 36e5).toISOString(), restarts: 0, planned: 18, visited: 3, skipped: 0, open: 15, skips: [] }] };
  if (path.startsWith('/admin/visits')) {
    const V = [['Ravi Demo', 'Sample Clinic A', 'Kothrud', 'interested', false, 40, false, 'Met Dr. Sample, liked the referral idea. Wants pricing on a call this week.', ['Brochure shared', 'Wants a call back']],
      ['Asha Demo', 'Sample Physio B', 'Baner', 'onboarded', false, 25, false, 'Owner signed up on the spot with my code. Two physios on staff.', ['Brochure shared', 'Onboarding code shared', 'Met the owner']],
      ['Meera Demo', 'Sample Rehab C', 'Wakad', 'not_met', true, 640, false, 'Receptionist said doctor comes after 5 pm.', []],
      ['Asha Demo', 'Sample Spine D', 'Aundh', 'met', false, 60, true, 'Spoke to the junior physio, owner away. Left the brochure.', ['Brochure shared']],
      ['Ravi Demo', 'Sample Care E', 'Kothrud', 'revisit', false, 30, false, 'Busy with patients, come back Monday morning.', ['Uses another brand']]];
    const visits = V.map(([rep, name, area, outcome, flagged, distanceM, photoStale, summary, tags], i) => ({ id: 'demo-v' + i, at: new Date(now - (i + 1) * 25e5).toISOString(), rep, name, area, outcome, flagged, flagReason: flagged ? 'too_far' : null, distanceM, accuracy: 15 + i * 4, photo: true, photoStale, summary, tags, maps: 'https://www.google.com/maps?q=18.5' + i + ',73.8' + i, review: flagged || photoStale }));
    return { day: 'demo', summary: {}, visits };
  }
  if (path.startsWith('/admin/beat') && !body) {
    const q = new URLSearchParams(path.split('?')[1] || ''), day = q.get('day') || new Date(Date.now() + 198e5).toISOString().slice(0, 10);
    const board = reps.map(([name, phone, localities], i) => ({ id: 'r' + i, name, localities, calendar: { from: 'calendar', areas: localities.slice(0, 2) }, target: 15, plan: i === 1 ? { planned: 14, visited: 5, skipped: 1, open: 8, assigned: true } : null }));
    const rep = board.find((r) => r.id === q.get('rep'));
    if (!rep) return { day, reps: board };
    const areas = q.get('areas') ? q.get('areas').split(',') : rep.localities;
    const pool = areas.flatMap((a) => { const [la, ln] = LL[a] || [18.52, 73.85]; return Array.from({ length: 9 }, (_, k) => ({ stopId: a + k, name: `Sample Physio ${a} ${k + 1}`, area: a, zone: zoneOf(a), lat: la + (rnd() - .5) * .022, lng: ln + (rnd() - .5) * .022, mobile: rnd() > .1, revisitDue: rnd() > .85, lastVisit: null, score: 50 })); });
    return { day, reps: board, rep, areas, pool, suggest: pool.slice(0, 12).map((s) => s.stopId), plan: null };
  }
  if (path === '/admin/beat') return { ok: true, plan: { planned: body.stopIds.length, visited: 0, skipped: 0, open: body.stopIds.length, assigned: true }, km: 6.2 };
  if (path === '/admin/autoplan') return { enabled: !!body?.enabled, lastRun: null };
  if (path === '/admin/beat/auto') return { day: body.day, assigned: 3, results: reps.map(([name], i) => ({ name, status: i === 1 ? 'already_assigned' : 'assigned', planned: i === 1 ? undefined : 18 })) };
  if (path.startsWith('/admin/funnel')) {
    const byDay = Array.from({ length: 14 }, (_, i) => { const sent = Math.round(3 + rnd() * 9), opened = Math.round(sent * (0.4 + rnd() * 0.4)); return { day: new Date(now + 198e5 - (13 - i) * 864e5).toISOString().slice(0, 10), sent, opened, brochure: Math.round(opened * 0.6), store: Math.round(opened * 0.5) }; });
    const t = byDay.reduce((a, d) => ({ sent: a.sent + d.sent, opened: a.opened + d.opened, brochure: a.brochure + d.brochure, store: a.store + d.store }), { sent: 0, opened: 0, brochure: 0, store: 0 });
    const rate = (x) => Math.round(100 * x / t.sent);
    return { from: byDay[0].day, to: byDay[13].day, installsLoaded: false, totals: { ...t, fromVisit: Math.round(t.sent * 0.7), installs: 0, signups: 0, openRate: rate(t.opened), storeRate: rate(t.store), medianHoursToOpen: 1.4 }, byDay,
      byRep: reps.map(([name], i) => { const sent = [38, 44, 12, 21][i], opened = Math.round(sent * [0.6, 0.55, 0.3, 0.5][i]); return { name, sent, fromVisit: Math.round(sent * 0.8), opened, brochure: Math.round(opened * 0.6), store: Math.round(opened * 0.5), installs: 0, signups: 0, openRate: Math.round(100 * opened / sent), storeRate: Math.round(50 * opened / sent), medianHoursToOpen: [0.8, 1.6, 6.2, 2.1][i] }; }) };
  }
  if (path === '/admin/installs') return { saved: body.rows.length, bad: [], unknownCodes: [] };
  if (path === '/admin/import/fieldassist') return { found: 111, add: 108, update: 3, skipped: { inactive: 104, notField: 0, badPhone: 0, duplicate: 0 }, applied: !!body.apply,
    byRegion: [['Maharashtra', 29], ['Uttar Pradesh', 10], ['West Bengal', 8], ['Delhi', 7], ['Karnataka', 7]].map(([region, n]) => ({ region, n })), sample: [] };
  if (path === '/admin/leadplan') {
    const lp = reps.map(([name, phone, loc], i) => ({ name, phone, perDay: 15, workDays: [3, 6, 6, 5][i], target: 15 * [3, 6, 6, 5][i], open: [118, 64, 31, 92][i], fresh: [80, 40, 22, 60][i], revisits: [6, 9, 2, 4][i],
      plan: Math.min(15 * [3, 6, 6, 5][i], [118, 64, 31, 92][i]), short: Math.max(0, 15 * [3, 6, 6, 5][i] - [118, 64, 31, 92][i]), areas: loc.map((a, j) => ({ area: a, open: 30 - j * 7 })),
      add: [0, 26, 59, 0][i] ? [{ area: ['', 'Karve Nagar', 'Pimple Saudagar', ''][i], leads: [0, 41, 37, 0][i] }, { area: ['', 'Erandwane', 'Chinchwad', ''][i], leads: [0, 22, 30, 0][i] }] : [] }));
    const covered = new Set(reps.flatMap((r) => r[2]));
    const ar = areas.map((a) => ({ area: a.area, zone: a.zone, leads: a.uncalled, mobile: Math.round(a.uncalled * 0.9), optedIn: 0, needsOptIn: Math.round(a.uncalled * 0.9), reps: reps.filter((r) => r[2].includes(a.area)).map((r) => r[0]), channel: covered.has(a.area) ? 'field' : 'remote' }));
    const remote = ar.filter((a) => a.channel === 'remote').sort((a, b) => b.leads - a.leads);
    const f = ar.filter((a) => a.channel === 'field').reduce((n, a) => n + a.leads, 0), o = remote.reduce((n, a) => n + a.leads, 0);
    return { today: 'demo', week: '2026-12-07', channels: [['field', 'Field visit', 'GT field team', f], ['whatsapp', 'WhatsApp campaign', 'Growth team', 0], ['optin', 'Needs opt-in first', 'Growth team', Math.round(o * 0.9)], ['hold', 'Hold: no mobile', 'Source Lab (enrich)', Math.round(o * 0.1)], ['corporate', 'Corporate sales', 'EWA corporate team', 214]].map(([id, label, team, leads]) => ({ id, label, team, leads })),
      reps: lp, areas: ar.sort((a, b) => (a.channel === b.channel ? b.leads - a.leads : a.channel === 'field' ? -1 : 1)), remote, outsidePune: 310, totals: { reps: 4, weekTarget: lp.reduce((n, r) => n + r.plan, 0), coveredAreas: covered.size, remoteAreas: remote.length } };
  }
  if (path === '/admin/live') {
    const m = (min) => new Date(now - min * 6e4).toISOString();
    const rows = [
      { name: 'Asha Demo', phone: '••••••0821', status: 'online', loc: 'on', locSince: m(190), offCount: 0, firstAt: m(200), lastAt: m(2), opens: 3, started: true, startedAt: m(185), areas: ['Baner', 'Aundh'], visits: 6, target: 15, platform: 'android', version: '2.1', installed: true },
      { name: 'Ravi Demo', phone: '••••••0412', status: 'online', loc: 'off', locSince: m(24), offCount: 2, firstAt: m(170), lastAt: m(4), opens: 2, started: true, startedAt: m(160), areas: ['Kothrud'], visits: 9, target: 15, platform: 'android', version: '2.1', installed: false },
      { name: 'Imran Demo', phone: '••••••0931', status: 'idle', loc: 'on', locSince: m(120), offCount: 0, firstAt: m(130), lastAt: m(38), opens: 1, started: true, startedAt: m(118), areas: ['Kharadi', 'Viman Nagar'], visits: 5, target: 15, platform: 'iphone', version: '2.1', installed: true },
      { name: 'Meera Demo', phone: '••••••0077', status: 'offline', loc: null, locSince: null, offCount: 0, firstAt: null, lastAt: null, opens: 0, started: false, startedAt: null, areas: [], visits: 0, target: 15, platform: null, version: null, installed: false },
    ];
    // Field day for each sample rep: made-up clinics around their localities.
    const tl = (n, area, ll, startMin, gaps, outs) => { let t = startMin; return Array.from({ length: n }, (_, k) => { if (k) t -= gaps[k % gaps.length]; return { at: m(t), name: `Sample ${area} Physio ${k + 1}`, area, outcome: outs[k % outs.length], flagged: k === 2 && area === 'Kharadi', lat: ll[0] + (k - n / 2) * 0.004, lng: ll[1] + ((k % 3) - 1) * 0.004, gapMin: k ? gaps[k % gaps.length] : null }; }); };
    const day = [
      { tl: tl(6, 'Baner', [18.559, 73.786], 170, [24, 31, 18, 27], ['met', 'interested', 'met', 'onboarded']), planned: 18, skipped: 1, since: 9, fs: 'moving' },
      { tl: tl(9, 'Kothrud', [18.507, 73.807], 150, [14, 19, 16], ['met', 'interested', 'revisit']), planned: 12, skipped: 2, since: 6, fs: 'moving' },
      { tl: tl(5, 'Kharadi', [18.551, 73.941], 160, [21, 26], ['met', 'not_met', 'interested']), planned: 15, skipped: 0, since: 78, fs: 'gap' },
      { tl: [], planned: 0, skipped: 0, since: null, fs: 'not_started' },
    ];
    rows.forEach((r, i) => { const d = day[i], tl2 = [...d.tl].sort((a, b) => a.at.localeCompare(b.at)), gaps = tl2.slice(1).map((x, k) => Math.round((Date.parse(x.at) - Date.parse(tl2[k].at)) / 6e4)), last = tl2.at(-1);
      Object.assign(r, { planned: d.planned, skipped: d.skipped, open: Math.max(0, d.planned - tl2.length - d.skipped), covered: tl2.length, firstVisitAt: tl2[0]?.at || null, lastVisitAt: last?.at || null,
        sinceMin: last ? Math.round((now - Date.parse(last.at)) / 6e4) : null, sinceFrom: last ? 'visit' : null, lastClinic: last?.name || '', lastArea: last?.area || '',
        avgGapMin: gaps.length ? Math.round(gaps.reduce((a, b) => a + b, 0) / gaps.length) : null, maxGapMin: gaps.length ? Math.max(...gaps) : null,
        onboarded: tl2.filter((x) => x.outcome === 'onboarded').length, interested: tl2.filter((x) => x.outcome === 'interested').length, offsite: tl2.filter((x) => x.flagged).length,
        fieldStatus: d.fs, timeline: tl2.map((x, k) => ({ ...x, gapMin: k ? gaps[k - 1] : null })) });
      if (d.fs === 'gap') r.sinceMin = Math.max(r.sinceMin, 78); });
    return { day: 'demo', at: m(0), totals: { reps: 4, online: 2, opened: 3, locOff: 1, started: 3, visits: 20, planned: 45, onboarded: 1, offsite: 1, gap: 1, done: 0 }, rows };
  }
  if (path === '/admin/codes') return { set: body.codes.length, unknownPhone: [], invalidCode: [], duplicate: [] };
  return { ok: true };
}

// A drawn stand-in for a proof photo (no real photo in demo mode).
export function demoPhoto(id) {
  const c = document.createElement('canvas'); c.width = 640; c.height = 480; const x = c.getContext('2d');
  const hue = (Number(String(id).replace(/\D/g, '')) * 47) % 360;
  x.fillStyle = `hsl(${hue} 25% 62%)`; x.fillRect(0, 0, 640, 480);
  x.fillStyle = '#f3f0e6'; x.fillRect(120, 90, 400, 120); x.fillStyle = '#131313'; x.font = '600 28px Outfit, sans-serif'; x.fillText('SAMPLE CLINIC', 200, 160);
  x.fillStyle = 'rgba(19,19,19,.62)'; x.fillRect(0, 390, 640, 90); x.fillStyle = '#FFD100'; x.fillRect(0, 390, 6, 90);
  x.fillStyle = '#fff'; x.font = '500 18px Outfit, sans-serif'; x.fillText('Sample clinic  •  demo photo', 22, 420); x.fillText('18.55, 73.80  (±15 m)', 22, 452);
  return c.toDataURL('image/jpeg', 0.8);
}
