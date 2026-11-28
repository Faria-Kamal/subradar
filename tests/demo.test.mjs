import test from 'node:test';
import assert from 'node:assert/strict';
import { demoTransactions, demoDebitAlert, nextDemoPayment } from '../assets/js/demo.js';
import { deriveAlerts } from '../assets/js/alerts.js';

const dates = [
  new Date('2026-01-31T00:00:00Z'),
  new Date('2026-03-31T00:00:00Z'),
  new Date('2026-11-28T00:00:00Z')
];

test('demo data only contains fictional outgoing payments', () => {
  const transactions = demoTransactions(new Date('2026-11-28T00:00:00Z'));
  assert.equal(transactions.length, 8);
  assert.ok(transactions.every((tx) => tx.source === 'demo'));
  assert.ok(transactions.every((tx) => Number(tx.amount) > 0));
  assert.ok(transactions.every((tx) => tx.currency === 'GBP'));
});

test('demo data produces all four alert types', () => {
  for (const now of dates) {
    const transactions = demoTransactions(now);
    const coffee = transactions.find((tx) => tx.id === 'demo-corner-coffee');
    const alerts = [...deriveAlerts(transactions, now), demoDebitAlert(coffee)];
    const types = new Set(alerts.map((alert) => alert.type));
    assert.ok(types.has('debit'), `missing debit alert on ${now.toISOString()}`);
    assert.ok(types.has('recurring'), `missing recurring alert on ${now.toISOString()}`);
    assert.ok(types.has('trial'), `missing trial alert on ${now.toISOString()}`);
    assert.ok(types.has('renewal'), `missing renewal alert on ${now.toISOString()}`);
  }
});

test('a demo debit alert is clearly labelled as fictional', () => {
  const coffee = demoTransactions()[7];
  const alert = demoDebitAlert(coffee);
  assert.equal(alert.key, 'demo-debit:demo-corner-coffee');
  assert.equal(alert.label, 'New demo payment');
  assert.match(alert.body, /Fictional payment/);
});

test('new demo payments get unique stable keys', () => {
  const first = nextDemoPayment(0);
  const second = nextDemoPayment(1);
  assert.notEqual(demoDebitAlert(first).key, demoDebitAlert(second).key);
  assert.equal(demoDebitAlert(first).key, demoDebitAlert({ ...first }).key);
  assert.ok(Number(first.amount) > 0);
});
