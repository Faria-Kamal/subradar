import { isDebit, parseAmount, parseDate } from './detect.js';

export function detectDelimiter(text) {
  const firstLine = String(text || '').split(/\r?\n/).find((line) => line.trim()) || '';
  const candidates = [',', ';', '\t', '|'].map((delimiter) => ({
    delimiter,
    count: firstLine.split(delimiter).length - 1
  }));
  candidates.sort((a, b) => b.count - a.count);
  return candidates[0].count > 0 ? candidates[0].delimiter : ',';
}

export function parseRows(text, delimiter = ',') {
  const rows = [];
  let row = [];
  let field = '';
  let quoted = false;
  const source = String(text || '');

  for (let index = 0; index < source.length; index += 1) {
    const char = source[index];
    if (char === '"') {
      if (quoted && source[index + 1] === '"') {
        field += '"';
        index += 1;
      } else {
        quoted = !quoted;
      }
    } else if (char === delimiter && !quoted) {
      row.push(field.trim());
      field = '';
    } else if ((char === '\n' || char === '\r') && !quoted) {
      if (char === '\r' && source[index + 1] === '\n') index += 1;
      row.push(field.trim());
      rows.push(row);
      row = [];
      field = '';
    } else {
      field += char;
    }
  }
  row.push(field.trim());
  rows.push(row);
  return rows.filter((entry) => entry.some((cell) => cell !== ''));
}

function currencyFrom(text) {
  const value = String(text || '');
  if (value.includes('£') || /\bGBP\b/i.test(value)) return 'GBP';
  if (value.includes('₹') || /\bINR\b/i.test(value)) return 'INR';
  if (/\bBDT\b|\bTk\b/i.test(value)) return 'BDT';
  if (value.includes('$') || /\bUSD\b/i.test(value)) return 'USD';
  if (value.includes('€') || /\bEUR\b/i.test(value)) return 'EUR';
  return 'GBP';
}

const indexOf = (headers, pattern) => headers.findIndex((header) => pattern.test(header));

export function importTransactions(text) {
  const delimiter = detectDelimiter(text);
  const rows = parseRows(text, delimiter);
  if (rows.length < 2) {
    return { transactions: [], skipped: 0, headers: [], error: 'Not enough rows in this file.' };
  }

  const headerIndex = rows.findIndex((row) => {
    const joined = row.join(' ').toLowerCase();
    return /date/.test(joined) && /desc|detail|narrative|merchant|particular|payee/.test(joined) &&
      /amount|debit|paid out|value|money/.test(joined);
  });

  if (headerIndex < 0) {
    return {
      transactions: [],
      skipped: rows.length,
      headers: rows[0],
      error: 'Could not find date / description / amount columns. Check the sample CSV for the expected format.'
    };
  }

  const headers = rows[headerIndex].map((header) => header.toLowerCase());
  const dateIndex = indexOf(headers, /date|posted|transaction/);
  const descriptionIndex = indexOf(headers, /desc|detail|narrative|merchant|particular|payee|counterparty/);
  const debitIndex = indexOf(headers, /debit|paid out|withdrawal|spend/);
  const amountIndex = indexOf(headers, /^amount$|amount|value|sum/);

  if (dateIndex < 0 || descriptionIndex < 0 || (debitIndex < 0 && amountIndex < 0)) {
    return {
      transactions: [],
      skipped: rows.length,
      headers: rows[headerIndex],
      error: 'Required columns were found but could not be mapped. Use headers like Date, Description, Amount.'
    };
  }

  const transactions = [];
  let skipped = 0;

  for (const row of rows.slice(headerIndex + 1)) {
    const date = parseDate(row[dateIndex]);
    const description = String(row[descriptionIndex] || '').trim();
    if (!date || !description) {
      skipped += 1;
      continue;
    }

    const usesDebitColumn = debitIndex >= 0 && String(row[debitIndex] || '').trim() !== '';
    const rawAmount = usesDebitColumn ? row[debitIndex] : row[amountIndex];
    const amount = parseAmount(rawAmount, usesDebitColumn);
    if (amount === null || amount <= 0 || !isDebit(rawAmount, usesDebitColumn)) {
      skipped += 1;
      continue;
    }

    transactions.push({
      id: globalThis.crypto?.randomUUID?.() || `tx-${Date.now()}-${transactions.length}`,
      date,
      description,
      amount: Math.round(amount * 100) / 100,
      currency: currencyFrom(`${headers.join(' ')} ${rawAmount}`),
      source: 'csv',
      importedAt: new Date().toISOString()
    });
  }

  return { transactions, skipped, headers: rows[headerIndex], error: null };
}
