// FieldAssist Users export (Master Management → User → Download) → GT reps.
// Pure: CSV text in, rows out. Phone numbers are read here, on the server, and never sent back to the browser.
import { phoneId, maskPhone } from './phone.js';

/** RFC 4180-ish CSV: quoted fields, doubled quotes, commas and newlines inside quotes. */
export function parseCsv(text) {
  const rows = []; let row = [], cell = '', q = false;
  const s = String(text || '').replace(/^﻿/, '');
  for (let i = 0; i < s.length; i++) {
    const ch = s[i];
    if (q) {
      if (ch === '"') { if (s[i + 1] === '"') { cell += '"'; i++; } else q = false; } else cell += ch;
    } else if (ch === '"') q = true;
    else if (ch === ',') { row.push(cell); cell = ''; }
    else if (ch === '\n' || ch === '\r') { if (ch === '\r' && s[i + 1] === '\n') i++; row.push(cell); rows.push(row); row = []; cell = ''; }
    else cell += ch;
  }
  if (cell !== '' || row.length) { row.push(cell); rows.push(row); }
  return rows.filter((r) => r.some((c) => c.trim() !== ''));
}

const NEED = ['User Name', 'Contact Number', 'is Active', 'is Field'];
const yes = (v) => String(v).trim().toLowerCase() === 'true';
const clean = (v, n = 60) => String(v ?? '').trim().slice(0, n);

/** Rows of active field users: { id, name, fa: {...} }. Throws 'not_fieldassist_users' on another file. */
export function fieldUsers(text) {
  const [head, ...body] = parseCsv(text);
  const col = Object.fromEntries((head || []).map((h, i) => [h.trim(), i]));
  if (!NEED.every((h) => h in col)) throw new Error('not_fieldassist_users');
  const g = (r, h) => (h in col ? r[col[h]] ?? '' : '');
  const out = { users: [], skipped: { inactive: 0, notField: 0, badPhone: 0, duplicate: 0 } };
  const seen = new Set();
  for (const r of body) {
    if (!yes(g(r, 'is Active'))) { out.skipped.inactive++; continue; }
    if (!yes(g(r, 'is Field'))) { out.skipped.notField++; continue; }
    const id = phoneId(g(r, 'Contact Number'));
    if (!id) { out.skipped.badPhone++; continue; }
    if (seen.has(id)) { out.skipped.duplicate++; continue; }
    seen.add(id);
    out.users.push({
      id, name: clean(g(r, 'User Name')),
      fa: {
        erp: clean(g(r, 'ERP Id'), 40), position: clean(g(r, 'Position'), 60), level: clean(g(r, 'Position Level'), 20), designation: clean(g(r, 'Designation'), 20),
        region: clean(g(r, 'Region'), 40), hq: clean(g(r, 'HQ'), 40), reportsTo: clean(g(r, 'Reporting to(User)'), 60), cohort: clean(g(r, 'Cohort'), 40),
        joined: clean(g(r, 'DOJ'), 10), appVersion: clean(g(r, 'App Version'), 20), lastSeen: clean(g(r, 'AppLastSeen'), 19),
      },
    });
  }
  return out;
}

/**
 * What an import would do against the current gt_users. New reps come in switched off (active: false) until an
 * admin gives them localities and turns them on. Existing users keep their role, active flag, name and code;
 * only their FieldAssist details are refreshed.
 */
export function importPlan(parsed, existing) {
  const have = new Map(existing.map((r) => [r.id, r]));
  const add = [], update = [];
  for (const u of parsed.users) (have.has(u.id) ? update : add).push(u);
  const byRegion = {};
  for (const u of parsed.users) byRegion[u.fa.region || 'No region'] = (byRegion[u.fa.region || 'No region'] || 0) + 1;
  return {
    found: parsed.users.length, add: add.length, update: update.length, skipped: parsed.skipped,
    byRegion: Object.entries(byRegion).map(([region, n]) => ({ region, n })).sort((a, b) => b.n - a.n),
    sample: add.slice(0, 8).map((u) => ({ name: u.name, phone: maskPhone(u.id), region: u.fa.region, position: u.fa.position })),
    writes: [
      ...add.map((u) => ({ id: u.id, data: { name: u.name, role: 'rep', active: false, source: 'fieldassist', fa: u.fa } })),
      ...update.map((u) => ({ id: u.id, data: { fa: u.fa } })),
    ],
  };
}
