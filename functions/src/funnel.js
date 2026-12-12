// Invite funnel: sent → opened anything → brochure opened → store tapped, then installs and sign-ups reported
// by the Frido Care backend per onboarding code and day. Pure functions, no I/O. Counts only, never numbers.
const DAY_RE = /^\d{4}-\d{2}-\d{2}$/;
const n0 = (v) => Number(v) || 0;
export const clicksOf = (i) => ({ play: n0(i.clicks?.play), ios: n0(i.clicks?.ios), brochure: n0(i.clicks?.brochure) });

const blank = () => ({ sent: 0, opened: 0, brochure: 0, store: 0, fromVisit: 0, installs: 0, signups: 0, hoursToOpen: [] });
function add(row, i) {
  const c = clicksOf(i);
  row.sent++;
  if (c.play || c.ios || c.brochure) row.opened++;
  if (c.brochure) row.brochure++;
  if (c.play || c.ios) row.store++;
  if (i.stopId) row.fromVisit++;
  const firsts = Object.values(i.first || {}).filter(Boolean).sort();
  if (firsts.length && i.at) row.hoursToOpen.push((Date.parse(firsts[0]) - Date.parse(i.at)) / 36e5);
}
function finish(row) {
  const h = row.hoursToOpen.filter((x) => Number.isFinite(x) && x >= 0).sort((a, b) => a - b);
  const { hoursToOpen, ...r } = row;
  return { ...r, medianHoursToOpen: h.length ? Math.round(10 * h[Math.floor((h.length - 1) / 2)]) / 10 : null,
    openRate: r.sent ? Math.round(100 * r.opened / r.sent) : 0, storeRate: r.sent ? Math.round(100 * r.store / r.sent) : 0 };
}

/**
 * invites: [{ repId, repName, code, at, day, clicks, first, stopId }]
 * installs: [{ code, day, installs, signups }]   reps: [{ id, name, code }]
 */
export function inviteFunnel(invites, installs, reps, { from, to }) {
  const inRange = (d) => d >= from && d <= to;
  const total = blank(), byRep = new Map(), byDay = new Map();
  const repOfCode = new Map(reps.filter((r) => r.code).map((r) => [r.code, r]));
  const repRow = (id, name) => { if (!byRep.has(id)) byRep.set(id, { repId: id, name: name || '', ...blank() }); return byRep.get(id); };
  const dayRow = (d) => { if (!byDay.has(d)) byDay.set(d, { day: d, ...blank() }); return byDay.get(d); };
  for (const i of invites) {
    const d = i.day || String(i.at || '').slice(0, 10);
    if (!inRange(d)) continue;
    add(total, i); add(repRow(i.repId, i.repName), i); add(dayRow(d), i);
  }
  for (const x of installs) {
    if (!inRange(x.day)) continue;
    const rep = repOfCode.get(x.code);
    for (const row of [total, dayRow(x.day), ...(rep ? [repRow(rep.id, rep.name)] : [])]) { row.installs += n0(x.installs); row.signups += n0(x.signups); }
  }
  return {
    from, to, totals: finish(total),
    byRep: [...byRep.values()].map(finish).sort((a, b) => b.sent - a.sent || a.name.localeCompare(b.name)),
    byDay: [...byDay.values()].map(finish).sort((a, b) => a.day.localeCompare(b.day)),
  };
}

/** Rows pasted from the Frido Care backend: { code, day, installs, signups }. Bad rows are reported, not saved. */
export function cleanInstallRows(rows, codeRe) {
  const ok = [], bad = [];
  for (const [i, r] of (Array.isArray(rows) ? rows : []).slice(0, 2000).entries()) {
    const code = String(r?.code ?? '').trim(), day = String(r?.day ?? '').trim();
    const installs = Number(r?.installs ?? 0), signups = Number(r?.signups ?? 0);
    if (!codeRe.test(code) || !DAY_RE.test(day) || !Number.isInteger(installs) || !Number.isInteger(signups) || installs < 0 || signups < 0 || installs > 1e5 || signups > 1e5) { bad.push(i + 1); continue; }
    ok.push({ code, day, installs, signups });
  }
  return { ok, bad };
}
