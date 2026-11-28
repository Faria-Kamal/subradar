import { catalogFor } from './aliases.js';

const PREFIXES = /^(pos|purchase|payment|direct debit|debit|card|contactless|upi|neft|imps|ach|sq|dd)\s*[*\-–—:]?\s*/i;
const LOCATIONS = /\b(london|birmingham|dhaka|kolkata|mumbai|delhi|dubai|singapore|uk|gb|bd|in)\b/gi;

const pad = (n) => String(n).padStart(2, '0');

function ymd(year, month, day) {
  if (!Number.isFinite(year) || month < 1 || month > 12 || day < 1 || day > 31) return null;
  const dt = new Date(Date.UTC(year, month - 1, day));
  if (dt.getUTCFullYear() !== year || dt.getUTCMonth() !== month - 1 || dt.getUTCDate() !== day) return null;
  return `${year}-${pad(month)}-${pad(day)}`;
}

export function normalizeMerchant(raw = '') {
  let value = String(raw || '').toLowerCase();
  value = value.replace(/[*\-–—_|]+/g, ' ');
  value = value.replace(/\s+/g, ' ').trim();
  value = value.replace(PREFIXES, '');
  value = value.replace(LOCATIONS, ' ');
  value = value.replace(/\b\d{3,}\b/g, ' ');
  value = value.replace(/[^a-z0-9 &.]/g, ' ');
  value = value.replace(/\s+/g, ' ').trim();
  const known = catalogFor(value);
  if (known) return known.name;
  return value.replace(/\b\w/g, (char) => char.toUpperCase()).trim() || 'Unknown';
}

export function parseDate(raw) {
  if (raw instanceof Date) return ymd(raw.getUTCFullYear(), raw.getUTCMonth() + 1, raw.getUTCDate());
  const value = String(raw ?? '').trim();
  if (!value) return null;

  let match = value.match(/^(\d{4})[-/](\d{1,2})[-/](\d{1,2})$/);
  if (match) return ymd(Number(match[1]), Number(match[2]), Number(match[3]));

  // Day-first is the default: UK, India and Bangladesh statements are usually dd/mm.
  match = value.match(/^(\d{1,2})[-/.](\d{1,2})[-/.](\d{2,4})$/);
  if (match) {
    const day = Number(match[1]);
    const month = Number(match[2]);
    let year = Number(match[3]);
    if (year < 100) year += year < 70 ? 2000 : 1900;
    return ymd(year, month, day);
  }

  const fallback = new Date(value);
  if (!Number.isNaN(fallback.getTime())) {
    return ymd(fallback.getUTCFullYear(), fallback.getUTCMonth() + 1, fallback.getUTCDate());
  }
  return null;
}

export function parseAmount(raw, isDebitColumn = false) {
  if (typeof raw === 'number') return Math.abs(raw);
  const text = String(raw ?? '').trim();
  if (!text) return null;
  const credit = /^\(|\bcr\b|credit/i.test(text);
  let clean = text.replace(/[^\d.,-]/g, '');
  if (clean.includes(',') && clean.includes('.')) {
    clean = clean.replace(/,/g, '');
  } else if (clean.includes(',')) {
    const parts = clean.split(',');
    if (parts.length === 2 && parts[1].length === 2) clean = `${parts[0]}.${parts[1]}`;
    else clean = clean.replace(/,/g, '');
  }
  const number = Number.parseFloat(clean);
  if (!Number.isFinite(number)) return null;
  if (isDebitColumn || credit) return Math.abs(number);
  return number;
}

export function isDebit(raw, isDebitColumn = false) {
  if (isDebitColumn) return true;
  return !/^\(|\bcr\b|credit/i.test(String(raw ?? ''));
}

function median(values) {
  const sorted = [...values].sort((a, b) => a - b);
  const middle = Math.floor(sorted.length / 2);
  return sorted.length % 2 ? sorted[middle] : (sorted[middle - 1] + sorted[middle]) / 2;
}

function cadenceFromGap(gap) {
  if (gap >= 5 && gap <= 9) return 'weekly';
  if (gap >= 25 && gap <= 35) return 'monthly';
  if (gap >= 80 && gap <= 100) return 'quarterly';
  if (gap >= 340 && gap <= 380) return 'yearly';
  return 'irregular';
}

function addMonths(year, month, day, count) {
  const total = year * 12 + (month - 1) + count;
  const targetYear = Math.floor(total / 12);
  const targetMonth = (total % 12) + 1;
  const lastDay = new Date(Date.UTC(targetYear, targetMonth, 0)).getUTCDate();
  return ymd(targetYear, targetMonth, Math.min(day, lastDay));
}

export function addInterval(dateString, cadence) {
  if (!dateString) return null;
  const [year, month, day] = dateString.split('-').map(Number);
  if (cadence === 'weekly') return ymd(year, month, day + 7);
  if (cadence === 'monthly') return addMonths(year, month, day, 1);
  if (cadence === 'quarterly') return addMonths(year, month, day, 3);
  if (cadence === 'yearly') return addMonths(year, month, day, 12);
  return null;
}

export function monthlyEquivalent(amount, cadence) {
  const factors = { weekly: 52 / 12, monthly: 1, quarterly: 1 / 3, yearly: 1 / 12 };
  return Math.round(amount * (factors[cadence] ?? 1) * 100) / 100;
}

export function detectSubscriptions(transactions = [], existing = [], dismissed = []) {
  const usable = transactions
    .filter((item) => item.date && Number(item.amount) > 0)
    .map((item) => ({ ...item, canonical: normalizeMerchant(item.description) }));

  const byMerchant = new Map();
  for (const item of usable) {
    if (!byMerchant.has(item.canonical)) byMerchant.set(item.canonical, []);
    byMerchant.get(item.canonical).push(item);
  }

  const results = [];
  const dismissedSet = new Set(dismissed);

  for (const [canonical, items] of byMerchant) {
    const sorted = [...items].sort((a, b) => a.amount - b.amount);
    const amountClusters = [];
    for (const item of sorted) {
      const cluster = amountClusters.find((candidate) =>
        Math.abs(candidate.amount - item.amount) <= Math.max(1, candidate.amount * 0.1)
      );
      if (cluster) cluster.items.push(item);
      else amountClusters.push({ amount: item.amount, items: [item] });
    }

    const smallest = amountClusters[0];
    const largest = amountClusters[amountClusters.length - 1];
    const trialConverted = Boolean(
      smallest &&
      largest &&
      smallest !== largest &&
      smallest.amount <= largest.amount * 0.4 &&
      smallest.items[0].date < largest.items[0].date &&
      (parseDate(largest.items[0].date) && parseDate(smallest.items[0].date)
        ? (Date.parse(largest.items[0].date) - Date.parse(smallest.items[0].date)) / 86400000 <= 45
        : false)
    );

    for (const cluster of amountClusters) {
      const dated = [...cluster.items].sort((a, b) => a.date.localeCompare(b.date));
      if (dated.length < 2) continue;

      const amount = Math.round(median(dated.map((item) => item.amount)) * 100) / 100;
      const gaps = dated.slice(1).map((item, index) =>
        (Date.parse(item.date) - Date.parse(dated[index].date)) / 86400000
      ).filter((gap) => Number.isFinite(gap) && gap > 0);

      if (!gaps.length) continue;
      const meanGap = gaps.reduce((sum, gap) => sum + gap, 0) / gaps.length;
      const variance = gaps.reduce((sum, gap) => sum + (gap - meanGap) ** 2, 0) / gaps.length;
      const cv = meanGap ? Math.sqrt(variance) / meanGap : 0;
      const cadence = cadenceFromGap(median(gaps));
      const key = `${canonical}|${amount.toFixed(2)}|${cadence}`;
      if (dismissedSet.has(key)) continue;

      let confidence = 0.35 + Math.min(dated.length, 6) * 0.06 + (cadence === 'irregular' ? 0 : 0.22) - Math.min(cv, 0.8) * 0.2;
      confidence = Math.max(0.05, Math.min(0.99, Math.round(confidence * 100) / 100));

      const known = existing.some((sub) =>
        normalizeMerchant(sub.name) === canonical &&
        Math.abs(Number(sub.amount) - amount) <= Math.max(1, Number(sub.amount) * 0.1)
      );

      const firstDate = dated[0].date;
      const lastDate = dated[dated.length - 1].date;
      const catalog = catalogFor(canonical);

      results.push({
        key,
        canonical,
        category: catalog?.category || 'Other',
        domain: catalog?.domain || '',
        amount,
        currency: dated[0].currency || 'GBP',
        cadence,
        confidence,
        count: dated.length,
        firstDate,
        lastDate,
        nextCharge: addInterval(lastDate, cadence),
        trialConverted: trialConverted && cluster === largest,
        known,
        samples: dated.slice(-3).map((item) => item.description)
      });
    }
  }

  return results.sort((a, b) => Number(a.known) - Number(b.known) || b.confidence - a.confidence);
}

export function daysUntil(dateString, today = new Date()) {
  if (!dateString) return null;
  const target = Date.parse(`${dateString}T00:00:00Z`);
  if (!Number.isFinite(target)) return null;
  const current = Date.UTC(today.getUTCFullYear(), today.getUTCMonth(), today.getUTCDate());
  return Math.round((target - current) / 86400000);
}
