import { debitAlert } from './alerts.js';

const NEW_PAYMENTS = [
  { description: 'RIVERBOOK COFFEE', amount: 4.25 },
  { description: 'PAPERLANTERN GIFTS', amount: 12.5 },
  { description: 'CITY CYCLE HIRE', amount: 8.4 },
  { description: 'BRIGHT SIGNAL MOBILE', amount: 18 }
];

function dayOffset(days, now = new Date()) {
  const date = new Date(Date.UTC(
    now.getUTCFullYear(),
    now.getUTCMonth(),
    now.getUTCDate() + days
  ));
  return date.toISOString().slice(0, 10);
}

function charge(id, description, date, amount) {
  return {
    id,
    externalId: id,
    date,
    description,
    amount,
    currency: 'GBP',
    source: 'demo',
    transactionType: 'outgoing'
  };
}

export function demoTransactions(now = new Date()) {
  return [
    charge('demo-northstar-1', 'NORTHSTAR MUSIC', dayOffset(-86, now), 10.99),
    charge('demo-northstar-2', 'NORTHSTAR MUSIC', dayOffset(-56, now), 10.99),
    charge('demo-northstar-3', 'NORTHSTAR MUSIC', dayOffset(-26, now), 10.99),
    charge('demo-cloudbox-trial', 'CLOUDBOX STORAGE', dayOffset(-120, now), 0.99),
    charge('demo-cloudbox-1', 'CLOUDBOX STORAGE', dayOffset(-91, now), 2.99),
    charge('demo-cloudbox-2', 'CLOUDBOX STORAGE', dayOffset(-61, now), 2.99),
    charge('demo-cloudbox-3', 'CLOUDBOX STORAGE', dayOffset(-31, now), 2.99),
    charge('demo-corner-coffee', 'CORNER COFFEE', dayOffset(-1, now), 3.4)
  ];
}

export function demoDebitAlert(transaction) {
  const base = debitAlert(transaction);
  return {
    ...base,
    key: `demo-debit:${transaction.externalId || transaction.id}`,
    label: 'New demo payment',
    body: `Fictional payment · ${base.body}`
  };
}

export function nextDemoPayment(index = 0, now = new Date()) {
  const pick = NEW_PAYMENTS[Math.abs(index) % NEW_PAYMENTS.length];
  const suffix = globalThis.crypto?.randomUUID?.() || `${Date.now()}-${index}`;
  const id = `demo-new-${suffix}`;
  return charge(id, pick.description, dayOffset(0, now), pick.amount);
}
