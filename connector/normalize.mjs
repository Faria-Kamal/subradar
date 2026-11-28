const MINOR_UNITS = {
  GBP: 100,
  EUR: 100,
  USD: 100,
  INR: 100,
  BDT: 100,
  JPY: 1
};

function isoDate(timestamp) {
  const date = new Date(timestamp);
  if (Number.isNaN(date.getTime())) return null;
  return date.toISOString().slice(0, 10);
}

export function normalizeTrueLayerTransaction(transaction = {}, context = {}) {
  const minor = Number(transaction.amount_in_minor);
  if (!Number.isFinite(minor) || minor >= 0) return null;

  const currency = String(transaction.currency || 'GBP').toUpperCase();
  const divisor = MINOR_UNITS[currency] ?? 100;
  const amount = Math.round((Math.abs(minor) / divisor) * 100) / 100;
  const date = isoDate(transaction.timestamp);
  const description = String(transaction.enrichment?.merchant_name || transaction.description || '').trim();
  if (!date || !description || amount <= 0) return null;

  return {
    id: `live-${transaction.id}`,
    externalId: String(transaction.id || ''),
    date,
    description,
    amount,
    currency,
    source: 'live',
    transactionType: String(transaction.transaction_type || ''),
    status: String(transaction.status || ''),
    accountId: String(context.accountId || ''),
    connectionId: String(context.connectionId || ''),
    requestId: String(context.requestId || ''),
    importedAt: new Date().toISOString()
  };
}

export function normalizeTrueLayerTransactions(items = [], context = {}) {
  const seen = new Set();
  const transactions = [];
  for (const item of items) {
    const normalized = normalizeTrueLayerTransaction(item, context);
    if (!normalized) continue;
    const key = normalized.externalId || `${normalized.date}|${normalized.description}|${normalized.amount}`;
    if (seen.has(key)) continue;
    seen.add(key);
    transactions.push(normalized);
  }
  return transactions;
}
