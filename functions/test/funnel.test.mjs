import { test } from 'node:test';
import assert from 'node:assert/strict';
import { inviteFunnel, cleanInstallRows } from '../src/funnel.js';

const inv = (repId, repName, day, clicks = {}, extra = {}) => ({ repId, repName, day, at: day + 'T05:00:00.000Z', clicks, ...extra });
const reps = [{ id: 'a', name: 'Asha', code: 'FC-A' }, { id: 'b', name: 'Bina', code: 'FC-B' }];

test('funnel: each invite counts once per step; installs join by code; out-of-range is left out', () => {
  const invites = [
    inv('a', 'Asha', '2026-12-10', { brochure: 3, play: 1 }, { stopId: 's1', first: { brochure: '2026-12-10T06:00:00.000Z', play: '2026-12-10T07:00:00.000Z' } }),
    inv('a', 'Asha', '2026-12-11', {}),
    inv('b', 'Bina', '2026-12-11', { ios: 2 }, { first: { ios: '2026-12-11T08:00:00.000Z' } }),
    inv('b', 'Bina', '2026-11-01', { ios: 1 }),
  ];
  const installs = [{ code: 'FC-A', day: '2026-12-10', installs: 2, signups: 1 }, { code: 'FC-Z', day: '2026-12-11', installs: 1, signups: 0 }, { code: 'FC-B', day: '2026-10-01', installs: 9, signups: 9 }];
  const f = inviteFunnel(invites, installs, reps, { from: '2026-12-01', to: '2026-12-12' });
  const t = f.totals;
  assert.deepEqual([t.sent, t.opened, t.brochure, t.store, t.fromVisit, t.installs, t.signups, t.openRate, t.storeRate], [3, 2, 1, 2, 1, 3, 1, 67, 67]);
  assert.equal(t.medianHoursToOpen, 1);                                    // 1 h (Asha) and 3 h (Bina): lower middle
  assert.deepEqual(f.byRep.map((r) => [r.name, r.sent, r.installs]), [['Asha', 2, 2], ['Bina', 1, 0]]);
  assert.deepEqual(f.byDay.map((d) => [d.day, d.sent, d.installs]), [['2026-12-10', 1, 2], ['2026-12-11', 2, 1]]);
});

test('install rows: bad codes, dates and counts are reported by line', () => {
  const { ok, bad } = cleanInstallRows([{ code: 'FC-A', day: '2026-12-10', installs: 2, signups: 1 }, { code: 'bad code', day: '2026-12-10' }, { code: 'FC-A', day: '10-12-2026' }, { code: 'FC-A', day: '2026-12-10', installs: -1 }, { code: 'FC-A', day: '2026-12-11', installs: 1.5 }], /^[A-Za-z0-9_-]{3,32}$/);
  assert.deepEqual(ok, [{ code: 'FC-A', day: '2026-12-10', installs: 2, signups: 1 }]); assert.deepEqual(bad, [2, 3, 4, 5]);
  assert.deepEqual(cleanInstallRows('x', /x/), { ok: [], bad: [] });
});
