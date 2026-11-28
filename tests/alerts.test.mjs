import test from 'node:test';
import assert from 'node:assert/strict';
import { deriveAlerts, debitAlert, selectNewAlerts, formatAmount } from '../assets/js/alerts.js';

const now = new Date('2026-11-10T00:00:00Z');

function charge(description, date, amount) {
  return { id: `${description}-${date}`, date, description, amount, currency: 'GBP' };
}

const transactions = [
  charge('NORTHSTAR MUSIC', '2026-08-15', 10.99),
  charge('NORTHSTAR MUSIC', '2026-09-15', 10.99),
  charge('NORTHSTAR MUSIC', '2026-10-15', 10.99),
  charge('CLOUDBOX STORAGE', '2026-08-01', 0.99),
  charge('CLOUDBOX STORAGE', '2026-08-25', 2.99),
  charge('CLOUDBOX STORAGE', '2026-09-25', 2.99),
  charge('CLOUDBOX STORAGE', '2026-10-25', 2.99)
];

test('derives a recurring charge alert from repeated debits', () => {
  const alerts = deriveAlerts(transactions, now);
  const recurring = alerts.find((alert) => alert.type === 'recurring' && /northstar/i.test(alert.title));
  assert.ok(recurring);
  assert.match(recurring.body, /£10\.99/);
  assert.match(recurring.body, /monthly/);
});

test('flags a trial that turned into a paid plan', () => {
  const alerts = deriveAlerts(transactions, now);
  const trial = alerts.find((alert) => alert.type === 'trial');
  assert.ok(trial);
  assert.match(trial.title, /cloudbox/i);
});

test('warns when a renewal is inside seven days', () => {
  const alerts = deriveAlerts(transactions, now);
  const renewal = alerts.find((alert) => alert.type === 'renewal');
  assert.ok(renewal);
  assert.equal(renewal.label, 'Due in 5 days');
  assert.match(renewal.body, /2026-11-15/);
});

test('does not repeat a renewal warning after it has been seen', () => {
  const first = deriveAlerts(transactions, now);
  const selected = selectNewAlerts(first, []);
  const second = selectNewAlerts(first, selected.seenKeys);
  assert.ok(selected.fresh.length > 0);
  assert.equal(second.fresh.length, 0);
});

test('gives each Lloyds debit a stable alert key', () => {
  const tx = { externalId: 'tx-123', date: '2026-11-10', description: 'CORNER COFFEE', amount: 3.4, currency: 'GBP' };
  assert.equal(debitAlert(tx).key, 'debit:tx-123');
  assert.equal(debitAlert(tx).key, debitAlert({ ...tx }).key);
});

test('formats money with a currency symbol', () => {
  assert.equal(formatAmount(10.9, 'GBP'), '£10.90');
  assert.equal(formatAmount(2, 'USD'), '$2.00');
});
