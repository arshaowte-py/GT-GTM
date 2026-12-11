import { test } from 'node:test';
import assert from 'node:assert/strict';
import { phoneId, isIndianMobile, maskPhone } from '../src/phone.js';

test('phoneId normalises to digits with country code', () => {
  assert.equal(phoneId('+91 98765 43210'), '919876543210');
  assert.equal(phoneId('9876543210'), '919876543210');
  assert.equal(phoneId('09876543210'), '919876543210');
  assert.equal(phoneId('123'), null);
  assert.equal(phoneId(null), null);
});

test('isIndianMobile rejects landlines', () => {
  assert.ok(isIndianMobile('919876543210'));
  assert.ok(!isIndianMobile('912025551234'));
});

test('maskPhone keeps last 4', () => {
  assert.equal(maskPhone('919876543210'), '••••••3210');
});
