import { detectSubscriptions, daysUntil } from './detect.js';

const SYMBOLS = { GBP: '£', USD: '$', EUR: '€', INR: '₹', BDT: 'Tk ' };
const ORDER = { renewal: 0, trial: 1, recurring: 2, debit: 3, history: 4 };

export function formatAmount(amount, currency = 'GBP') {
  const value = Number(amount) || 0;
  const code = String(currency || 'GBP').toUpperCase();
  const symbol = SYMBOLS[code] ?? `${code} `;
  return `${symbol}${value.toFixed(2)}`;
}

export function describeCharge(transaction) {
  const name = String(transaction?.description || transaction?.merchant_name || 'Payment');
  const date = String(transaction?.date || '');
  return `${name} · ${formatAmount(transaction?.amount, transaction?.currency)}${date ? ` on ${date}` : ''}`;
}

export function debitAlert(transaction) {
  const key = transaction.externalId || transaction.id ||
    `${transaction.date}|${transaction.description}|${transaction.amount}`;
  return {
    key: `debit:${key}`,
    type: 'debit',
    emoji: '💳',
    label: 'New Lloyds payment',
    title: String(transaction.description || 'New payment'),
    body: describeCharge(transaction)
  };
}

export function deriveAlerts(transactions = [], now = new Date()) {
  const patterns = detectSubscriptions(transactions, [], []);
  const alerts = [];

  for (const pattern of patterns) {
    const amount = formatAmount(pattern.amount, pattern.currency);

    if (pattern.count >= 2 && pattern.confidence >= 0.45) {
      alerts.push({
        key: `recurring:${pattern.key}`,
        type: 'recurring',
        emoji: '🔁',
        label: 'Recurring charge',
        title: `${pattern.canonical} looks recurring`,
        body: `${amount} · ${pattern.cadence} · seen ${pattern.count} times`
      });
    }

    if (pattern.trialConverted) {
      alerts.push({
        key: `trial:${pattern.key}`,
        type: 'trial',
        emoji: '🎁',
        label: 'Trial became paid',
        title: `${pattern.canonical} trial turned into a payment`,
        body: `Now paying ${amount} ${pattern.cadence}.`
      });
    }

    const days = daysUntil(pattern.nextCharge, now);
    if (days !== null && days >= 0 && days <= 7) {
      const when = days === 0 ? 'today' : `in ${days} day${days === 1 ? '' : 's'}`;
      alerts.push({
        key: `renewal:${pattern.key}:${pattern.nextCharge}`,
        type: 'renewal',
        emoji: '⏰',
        label: days === 0 ? 'Due today' : `Due in ${days} day${days === 1 ? '' : 's'}`,
        title: `${pattern.canonical} renews ${when}`,
        body: `${amount} expected on ${pattern.nextCharge}.`
      });
    }
  }

  return alerts.sort((a, b) => (ORDER[a.type] ?? 9) - (ORDER[b.type] ?? 9));
}

export function selectNewAlerts(alerts = [], seenKeys = []) {
  const seen = new Set(seenKeys);
  const fresh = [];
  for (const alert of alerts) {
    if (!alert?.key || seen.has(alert.key)) continue;
    seen.add(alert.key);
    fresh.push(alert);
  }
  return { fresh, seenKeys: [...seen].slice(-500) };
}
