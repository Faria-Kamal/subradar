import test from 'node:test';
import assert from 'node:assert/strict';
import {
  normalizeMerchant, parseDate, parseAmount, addInterval, daysUntil, detectSubscriptions
} from '../assets/js/detect.js';
import { subscriptionsToICS } from '../assets/js/ics.js';

const tx = (date, description, amount) => ({ id: `${date}-${description}-${amount}`, date, description, amount, currency: 'GBP' });

test('normalises messy bank descriptors into canonical names', () => {
  assert.equal(normalizeMerchant('POS AMZN*PRIME LONDON'), 'Amazon Prime');
  assert.equal(normalizeMerchant('NETFLIX.COM 12345'), 'Netflix');
  assert.equal(normalizeMerchant('DIRECT DEBIT SPOTIFY UK'), 'Spotify');
  assert.equal(normalizeMerchant('Corner Coffee'), 'Corner Coffee');
});

test('parses day-first dates and currency-formatted amounts', () => {
  assert.equal(parseDate('28/11/2026'), '2026-11-28');
  assert.equal(parseDate('2026-11-28'), '2026-11-28');
  assert.equal(parseDate('31/02/2026'), null);
  assert.equal(parseAmount('£1,234.56'), 1234.56);
  assert.equal(parseAmount('₹1,23,456.00'), 123456);
  assert.equal(parseAmount('(12.99)'), 12.99);
});

test('addInterval clamps short months and keeps cadence', () => {
  assert.equal(addInterval('2026-01-31', 'monthly'), '2026-02-28');
  assert.equal(addInterval('2026-01-15', 'monthly'), '2026-02-15');
  assert.equal(addInterval('2026-01-15', 'weekly'), '2026-01-22');
  assert.equal(daysUntil('2026-12-01', new Date('2026-11-28T00:00:00Z')), 3);
});

test('detects a monthly subscription from repeated charges', () => {
  const transactions = [
    tx('2026-06-05', 'NETFLIX.COM', 10.99),
    tx('2026-07-05', 'NETFLIX.COM 123', 10.99),
    tx('2026-08-06', 'NETFLIX.COM', 10.99),
    tx('2026-09-05', 'NETFLIX.COM', 10.99)
  ];
  const found = detectSubscriptions(transactions, [], []);
  assert.equal(found.length, 1);
  assert.equal(found[0].canonical, 'Netflix');
  assert.equal(found[0].cadence, 'monthly');
  assert.equal(found[0].count, 4);
  assert.equal(found[0].nextCharge, '2026-10-05');
  assert.ok(found[0].confidence > 0.7);
});

test('flags a trial that converted into a paid plan', () => {
  const transactions = [
    tx('2026-05-01', 'CLOUDBOX STORAGE', 0.99),
    tx('2026-06-01', 'CLOUDBOX STORAGE', 2.99),
    tx('2026-07-01', 'CLOUDBOX STORAGE', 2.99)
  ];
  const found = detectSubscriptions(transactions, [], []);
  assert.equal(found.length, 1);
  assert.equal(found[0].trialConverted, true);
});

test('ignores dismissed patterns and already confirmed subscriptions', () => {
  const transactions = [
    tx('2026-06-05', 'NETFLIX.COM', 10.99),
    tx('2026-07-05', 'NETFLIX.COM', 10.99),
    tx('2026-08-05', 'NETFLIX.COM', 10.99)
  ];
  const known = [{ name: 'Netflix', amount: 10.99 }];
  const withKnown = detectSubscriptions(transactions, known, []);
  assert.equal(withKnown[0].known, true);

  const key = withKnown[0].key;
  assert.equal(detectSubscriptions(transactions, [], [key]).length, 0);
});

test('calendar export includes reminders before the charge', () => {
  const ics = subscriptionsToICS([{
    id: 'abc',
    name: 'Netflix',
    amount: 10.99,
    nextCharge: '2026-12-05',
    status: 'active'
  }], 'GBP');
  assert.match(ics, /BEGIN:VCALENDAR/);
  assert.match(ics, /DTSTART;VALUE=DATE:20261205/);
  assert.match(ics, /TRIGGER:-P7D/);
  assert.match(ics, /TRIGGER:-P3D/);
  assert.match(ics, /TRIGGER:-P1D/);
});
