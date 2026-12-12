import { test } from 'node:test';
import assert from 'node:assert/strict';
import { parseCsv, fieldUsers, importPlan } from '../src/fieldassist.js';

const HEAD = 'User Name,ERP Id,Position,Position Level,User Type,Mapped Beats,Reporting to(Position),Reporting to(User),Region,HQ,Contact Number,Email,Designation,Cohort,DOJ,is Field,is Billable,App Version,AppLastSeen,Platform,is Active,Created At,Created By,Updated At';
const row = (name, phone, o = {}) => [name, 'E1', 'ESM1', 'L1Position', 'SR', '"Beat A, Beat B"', 'ASM1', 'Boss', o.region || 'Maharashtra', '', phone, 'x@y.z', 'L1', '', '2026-09-10', o.field ?? 'true', 'true', '7.1', '2026-12-12T12:30:48', '4', o.active ?? 'true', '', '', ''].join(',');

test('parseCsv handles quotes, commas and doubled quotes', () => {
  assert.deepEqual(parseCsv('a,"b, c","say ""hi"""\r\n1,2,3\n'), [['a', 'b, c', 'say "hi"'], ['1', '2', '3']]);
});

test('fieldUsers keeps active field users with a valid phone, once', () => {
  const csv = [HEAD, row('Asha', '9876543210'), row('Ravi', '9876543211', { active: 'false' }), row('Office', '9876543212', { field: 'false' }), row('Bad', '12345'), row('Asha again', '9876543210')].join('\n');
  const p = fieldUsers(csv);
  assert.equal(p.users.length, 1);
  assert.equal(p.users[0].id, '919876543210');
  assert.equal(p.users[0].fa.region, 'Maharashtra');
  assert.deepEqual(p.skipped, { inactive: 1, notField: 1, badPhone: 1, duplicate: 1 });
  assert.throws(() => fieldUsers('a,b\n1,2'), /not_fieldassist_users/);
});

test('importPlan: new reps come in switched off; existing keep role, active and name', () => {
  const p = fieldUsers([HEAD, row('Asha', '9876543210'), row('Ravi', '9876543211', { region: 'Delhi' })].join('\n'));
  const plan = importPlan(p, [{ id: '919876543211', name: 'Ravi K', role: 'admin', active: true, code: 'ABC123' }]);
  assert.equal(plan.add, 1);
  assert.equal(plan.update, 1);
  const add = plan.writes.find((w) => w.id === '919876543210'), upd = plan.writes.find((w) => w.id === '919876543211');
  assert.deepEqual({ role: add.data.role, active: add.data.active, source: add.data.source }, { role: 'rep', active: false, source: 'fieldassist' });
  assert.deepEqual(Object.keys(upd.data), ['fa']);
  assert.match(plan.sample[0].phone, /3210$/);
  assert.equal(JSON.stringify(plan.sample).includes('9876543210'), false);
  assert.deepEqual(plan.byRegion.map((r) => r.region), ['Maharashtra', 'Delhi']);
});
