import test from 'node:test';
import assert from 'node:assert/strict';
import {
  NIGER_PAYMENT_METHODS,
  buildPaymentLaunchPlan,
  detectClientPlatform,
} from './paymentMethods';

test('NIGER_PAYMENT_METHODS includes Airtel Money, Wave, AmanaTa, and MyNITA', () => {
  const ids = NIGER_PAYMENT_METHODS.map((m) => m.id);
  assert.deepEqual(ids, ['airtel_money', 'wave', 'amanata', 'mynita']);
});

test('detectClientPlatform identifies android, ios, and desktop accurately', () => {
  assert.equal(
    detectClientPlatform('Mozilla/5.0 (Linux; Android 13; Pixel 7)'),
    'android'
  );
  assert.equal(
    detectClientPlatform('Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X)'),
    'ios'
  );
  assert.equal(
    detectClientPlatform('Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7)'),
    'desktop'
  );
});

test('buildPaymentLaunchPlan launches Airtel Money Niger USSD *436# via tel: URI', () => {
  const plan = buildPaymentLaunchPlan(
    'airtel_money',
    '+227 88 27 00 88',
    '1 000 FCFA',
    'android'
  );
  assert.equal(plan.primaryUrl, 'tel:*436%23');
  assert.equal(plan.actionLabel, 'Composer *436#');
  assert.equal(plan.openInNewTab, false);
  assert.ok(plan.steps.some((s) => s.includes('+227 88 27 00 88')));
});

test('buildPaymentLaunchPlan uses Android intent URI for Wave and AmanaTa', () => {
  const wave = buildPaymentLaunchPlan('wave', '+227 88 27 00 88', '1 000 FCFA', 'android');
  assert.match(wave.primaryUrl || '', /^intent:\/\/#Intent;.*package=com\.wave\.personal;/);
  assert.equal(wave.actionLabel, 'Ouvrir Wave');

  const amana = buildPaymentLaunchPlan('amanata', '+227 88 27 00 88', '1 000 FCFA', 'android');
  assert.match(amana.primaryUrl || '', /^intent:\/\/#Intent;.*package=com\.iisoft\.tm\.appamana;/);
  assert.equal(amana.actionLabel, 'Ouvrir AmanaTa');
});

test('buildPaymentLaunchPlan falls back to store links on iOS/desktop and MyNITA', () => {
  const waveIos = buildPaymentLaunchPlan('wave', '+227 88 27 00 88', '1 000 FCFA', 'ios');
  assert.match(waveIos.primaryUrl || '', /^https:\/\/apps\.apple\.com\//);
  assert.equal(waveIos.openInNewTab, true);

  const mynita = buildPaymentLaunchPlan('mynita', '+227 88 27 00 88', '2 500 FCFA', 'android');
  assert.match(mynita.primaryUrl || '', /^https:\/\/play\.google\.com\/store\//);
  assert.equal(mynita.actionLabel, 'Ouvrir MyNITA');
});
