import test from 'node:test';
import assert from 'node:assert/strict';
import { detectDelimiter, importTransactions } from '../assets/js/csv.js';

test('detects semicolon separated bank exports', () => {
  assert.equal(detectDelimiter('Date;Description;Amount\n01/11/2026;Shop;12.99'), ';');
});

test('imports debits and skips credits and bad rows', () => {
  const csv = [
    'Date,Description,Amount',
    '01/10/2026,NETFLIX.COM,10.99',
    '02/10/2026,SALARY CREDIT,-2000.00',
    '03/10/2026,CLOUDBOX,2.99',
    'bad row,,'
  ].join('\n');
  const result = importTransactions(csv);
  assert.equal(result.error, null);
  assert.equal(result.transactions.length, 2);
  assert.deepEqual(result.transactions.map((item) => item.description), ['NETFLIX.COM', 'CLOUDBOX']);
  assert.equal(result.transactions[0].date, '2026-10-01');
  assert.equal(result.transactions[0].amount, 10.99);
});

test('supports a separate Debit column', () => {
  const csv = [
    'Transaction Date;Details;Debit;Currency',
    '05/11/2026;SPOTIFY UK;£11.99;GBP',
    '06/11/2026;REFUND;£5.00;GBP'
  ].join('\n');
  const result = importTransactions(csv);
  assert.equal(result.transactions.length, 2);
  assert.equal(result.transactions[0].description, 'SPOTIFY UK');
  assert.equal(result.transactions[0].amount, 11.99);
});

test('returns a clear error when columns cannot be mapped', () => {
  const result = importTransactions('foo,bar\na,b');
  assert.match(result.error, /columns/i);
});
