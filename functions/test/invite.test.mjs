import { test } from 'node:test';
import assert from 'node:assert/strict';
import { cleanCode, storeLinks, shortLink, inviteMessage, whatsappUrl, platformOf, landingHtml, CODE_RE } from '../src/invite.js';

test('codes come from Frido Care: kept as given, odd input refused', () => {
  assert.equal(cleanCode(' FC-Asha_01 '), 'FC-Asha_01');
  for (const bad of ['', 'ab', 'has space', '<script>', null]) assert.equal(cleanCode(bad), null);
});

test('store links carry the rep code for attribution', () => {
  const l = storeLinks('ASHA821');
  assert.ok(l.play.startsWith('https://play.google.com/store/apps/details?id=com.frido.care&referrer='));
  const ref = new URLSearchParams(decodeURIComponent(l.play.split('referrer=')[1]));
  assert.deepEqual([ref.get('utm_source'), ref.get('utm_medium'), ref.get('utm_campaign')], ['gt_field', 'whatsapp', 'ASHA821']);
  assert.equal(new URL(l.ios).searchParams.get('ct'), 'ASHA821');
  assert.ok(l.ios.startsWith('https://apps.apple.com/in/app/frido-care/id6839940116'));
});

test('WhatsApp message has the short link and the code; a clinic number opens that chat', () => {
  assert.equal(shortLink('ASHA821'), 'https://fridocare-gt.web.app/i/ASHA821');
  assert.ok(inviteMessage('ASHA821').includes('/i/ASHA821') && inviteMessage('ASHA821').includes('Onboarding code: ASHA821'));
  assert.ok(whatsappUrl('ASHA821').startsWith('https://wa.me/?text='));
  assert.ok(whatsappUrl('ASHA821', '+91 98111 11111').startsWith('https://wa.me/919811111111?text='));
});

test('platform detection and the laptop page', () => {
  assert.equal(platformOf('Mozilla/5.0 (iPhone; CPU iPhone OS 18_0)'), 'ios');
  assert.equal(platformOf('Mozilla/5.0 (Linux; Android 14)'), 'android');
  assert.equal(platformOf('Mozilla/5.0 (Macintosh)'), 'other');
  assert.ok(landingHtml('ASHA821').includes('ASHA821'));
});
