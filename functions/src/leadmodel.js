// Shared Lead DB rules, copied from the dashboard (Walkin-dashboard src/leaddb.js, 11 Dec 2026).
// Keep these in step with the dashboard: the funnel there reads the same contacts and touchpoints.
export const LEADDB_PROJECT = 'founders-office-dashboard';

// Funnel stage from a status (0 not called · 1 attempted · 2 connected · 3 meeting · 4 converted).
export function stageOf(status) {
  const s = String(status || '').trim().toLowerCase();
  if (!s || s === 'yet to call' || s === 'not called') return 0;
  if (/convert|onboard|signed|partner(ed)?\b|closed won/.test(s)) return 4;
  if (/meeting|appointment|demo/.test(s)) return 3;
  if (/connect|interested|rejected|not interested|call back|callback|follow/.test(s)) return 2;
  if (/attempt|rnr|no answer|not reachable|busy|switched off/.test(s)) return 1;
  return 1;
}

export function segOf(seg) {
  const s = String(seg || '');
  if (s.startsWith('multi:')) { const p = s.slice(6).split('+'); return p.includes('physio_org') || p.includes('physio_network') ? 'physio_org' : p.includes('doctor') ? 'doctor' : p[0]; }
  return s || 'unknown';
}
