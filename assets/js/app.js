import {
  emptyState, loadState, saveState, isLocked, unlock, enableLock,
  disableLock, wipe, exportJSON, parseImportedJSON, hasWebCrypto
} from './store.js';
import { importTransactions } from './csv.js';
import { detectSubscriptions, normalizeMerchant, monthlyEquivalent, daysUntil, addInterval } from './detect.js';
import { subscriptionsToICS, downloadICS } from './ics.js';

let state = emptyState();
let suspects = [];
let toastTimer = null;

const $ = (id) => document.getElementById(id);
const esc = (value) => String(value ?? '').replace(/[&<>"']/g, (char) => ({
  '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
}[char]));

function currency() {
  return state.settings.currency || 'GBP';
}

function money(value) {
  try {
    return new Intl.NumberFormat('en-GB', { style: 'currency', currency: currency() }).format(Number(value) || 0);
  } catch {
    return `${currency()} ${Number(value || 0).toFixed(2)}`;
  }
}

function toast(message) {
  const element = $('toast');
  element.textContent = message;
  element.classList.add('show');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => element.classList.remove('show'), 4200);
}

function recompute() {
  suspects = detectSubscriptions(state.transactions, state.subscriptions, state.dismissed);
}

async function persist() {
  await saveState(state);
  recompute();
  renderAll();
}

function notify(title, body) {
  if (!state.settings.notifications || !('Notification' in window)) return;
  if (Notification.permission !== 'granted') return;
  try {
    new Notification(title, { body, icon: './assets/icons/icon-192.png', tag: 'subradar' });
  } catch {
    // Some mobile browsers only allow notifications from a registered service worker.
  }
}

function renderKpis() {
  const active = state.subscriptions.filter((sub) => sub.status === 'active');
  const monthly = active.reduce((sum, sub) => sum + monthlyEquivalent(Number(sub.amount) || 0, sub.cadence), 0);
  $('kpi-monthly').textContent = money(monthly);
  $('kpi-active').textContent = String(active.length);

  const upcoming = active
    .filter((sub) => sub.nextCharge)
    .map((sub) => ({ sub, days: daysUntil(sub.nextCharge) }))
    .filter((entry) => entry.days !== null)
    .sort((a, b) => a.days - b.days)[0];

  if (upcoming) {
    $('kpi-next').textContent = money(upcoming.sub.amount);
    $('kpi-next-note').textContent = upcoming.days < 0
      ? `overdue by ${Math.abs(upcoming.days)} day${Math.abs(upcoming.days) === 1 ? '' : 's'}`
      : `in ${upcoming.days} day${upcoming.days === 1 ? '' : 's'} · ${esc(upcoming.sub.name)}`;
  } else {
    $('kpi-next').textContent = '—';
    $('kpi-next-note').textContent = 'add a renewal date';
  }
  $('kpi-suspects').textContent = String(suspects.filter((item) => !item.known).length);
}

function renderUpcoming() {
  const container = $('upcoming-list');
  const rows = state.subscriptions
    .filter((sub) => sub.status === 'active' && sub.nextCharge)
    .map((sub) => ({ sub, days: daysUntil(sub.nextCharge) }))
    .filter((entry) => entry.days !== null)
    .sort((a, b) => a.days - b.days);

  if (!rows.length) {
    container.innerHTML = '<p class="empty">No confirmed renewals yet. Add a subscription or confirm a detected pattern.</p>';
    return;
  }

  container.innerHTML = rows.map(({ sub, days }) => {
    const label = days < 0 ? `${Math.abs(days)}d late` : days === 0 ? 'Today' : `${days}d left`;
    return `
      <div class="list-item">
        <div class="item-main">
          <div class="item-title">${esc(sub.name)} <span class="pill plain">${esc(sub.cadence)}</span></div>
          <div class="item-meta">${esc(sub.nextCharge)} · ${esc(sub.category || 'Other')}</div>
        </div>
        <span class="days ${days <= 3 ? 'soon' : ''}">${label}</span>
        <span class="item-amount">${money(sub.amount)}</span>
        <div class="item-actions">
          <button class="mini-btn" data-action="paid" data-id="${esc(sub.id)}" type="button">Mark paid</button>
          <button class="mini-btn" data-action="edit" data-id="${esc(sub.id)}" type="button">Edit</button>
        </div>
      </div>`;
  }).join('');
}

function renderSuspects() {
  const container = $('suspects-list');
  const items = suspects.filter((item) => !item.known);

  if (!items.length) {
    container.innerHTML = '<p class="empty">Nothing suspicious yet. Import a statement CSV to look for repeating charges.</p>';
    return;
  }

  container.innerHTML = items.slice(0, 12).map((item) => `
    <div class="list-item">
      <div class="item-main">
        <div class="item-title">${esc(item.canonical)}
          ${item.trialConverted ? '<span class="pill warn">trial became paid</span>' : ''}
        </div>
        <div class="item-meta">${item.count} charges · ${esc(item.cadence)} · ${Math.round(item.confidence * 100)}% confidence</div>
      </div>
      <span class="item-amount">${money(item.amount)}</span>
      <div class="item-actions">
        <button class="mini-btn" data-action="confirm" data-key="${esc(item.key)}" type="button">Confirm</button>
        <button class="mini-btn" data-action="ignore" data-key="${esc(item.key)}" type="button">Ignore</button>
      </div>
    </div>`).join('');
}

function renderSubscriptions() {
  const container = $('subscription-list');
  if (!state.subscriptions.length) {
    container.innerHTML = '<p class="empty">No subscriptions saved. Use “+ Add” or confirm a detected pattern.</p>';
    return;
  }

  const sorted = [...state.subscriptions].sort((a, b) => (a.name || '').localeCompare(b.name || ''));
  container.innerHTML = `
    <table>
      <thead><tr><th>Name</th><th>Amount</th><th>Billed</th><th>Next charge</th><th>Status</th><th></th></tr></thead>
      <tbody>${sorted.map((sub) => `
        <tr>
          <td data-label="Name"><strong>${esc(sub.name)}</strong><br><span class="hint">${esc(sub.category || 'Other')}</span></td>
          <td data-label="Amount" class="num">${money(sub.amount)}</td>
          <td data-label="Billed">${esc(sub.cadence)}</td>
          <td data-label="Next">${sub.nextCharge ? esc(sub.nextCharge) : '—'}</td>
          <td data-label="Status"><span class="pill ${sub.status === 'active' ? '' : 'plain'}">${esc(sub.status)}</span></td>
          <td data-label="Actions"><div class="row-actions">
            <button class="mini-btn" data-action="edit" data-id="${esc(sub.id)}" type="button">Edit</button>
            <button class="mini-btn danger" data-action="delete" data-id="${esc(sub.id)}" type="button">Delete</button>
          </div></td>
        </tr>`).join('')}
      </tbody>
    </table>`;
}

function renderTransactions() {
  const container = $('transaction-list');
  $('transaction-summary').textContent = `${state.transactions.length} charge${state.transactions.length === 1 ? '' : 's'} stored locally`;
  if (!state.transactions.length) {
    container.innerHTML = '<p class="empty">Import a CSV from your bank to see charges here.</p>';
    return;
  }

  const rows = [...state.transactions].sort((a, b) => b.date.localeCompare(a.date)).slice(0, 150);
  container.innerHTML = `
    <table>
      <thead><tr><th>Date</th><th>Description</th><th>Amount</th><th>Source</th></tr></thead>
      <tbody>${rows.map((tx) => `
        <tr>
          <td data-label="Date">${esc(tx.date)}</td>
          <td data-label="Description">${esc(tx.description)}</td>
          <td data-label="Amount" class="num">${money(tx.amount)}</td>
          <td data-label="Source"><span class="pill plain">${esc(tx.source || 'csv')}</span></td>
        </tr>`).join('')}
      </tbody>
    </table>`;
}

function renderPrivacy() {
  $('lock-status').textContent = isLocked()
    ? 'Enabled. Data on this device is encrypted with AES-GCM.'
    : 'Not enabled. Your data is stored as plain text in this browser.';
  $('lock-pass').disabled = !hasWebCrypto();
  $('btn-lock').disabled = !hasWebCrypto();
  $('notify-status').textContent = ('Notification' in window)
    ? `Notifications: ${Notification.permission}. ${state.settings.notifications ? 'Alert on matching imports is on.' : 'Alert on matching imports is off.'}`
    : 'This browser does not support notifications.';
}

function renderAll() {
  recompute();
  renderKpis();
  renderUpcoming();
  renderSuspects();
  renderSubscriptions();
  renderTransactions();
  renderPrivacy();
  $('demo-banner').classList.toggle('hidden', !state.settings.demo);
}

function switchTab(name) {
  document.querySelectorAll('.view').forEach((view) => view.classList.toggle('hidden', view.id !== `view-${name}`));
  document.querySelectorAll('.tab').forEach((tab) => tab.classList.toggle('active', tab.dataset.tab === name));
  window.scrollTo({ top: 0, behavior: 'smooth' });
}

function openEditor(sub = null) {
  const editing = Boolean(sub?.id);
  $('dialog-title').textContent = editing ? 'Edit subscription' : 'Add subscription';
  $('f-id').value = sub?.id || '';
  $('f-name').value = sub?.name || '';
  $('f-amount').value = sub?.amount ?? '';
  $('f-cadence').value = sub?.cadence || 'monthly';
  $('f-next').value = sub?.nextCharge || '';
  $('f-status').value = sub?.status || 'active';
  $('f-category').value = sub?.category || '';
  $('f-currency').value = sub?.currency || currency();
  $('f-notes').value = sub?.notes || '';
  $('editor-dialog').showModal();
  $('f-name').focus();
}

function advance(sub) {
  const next = addInterval(sub.nextCharge, sub.cadence);
  sub.nextCharge = sub.cadence === 'irregular' ? '' : (next || '');
  state.transactions.push({
    id: globalThis.crypto?.randomUUID?.() || `tx-${Date.now()}`,
    date: new Date().toISOString().slice(0, 10),
    description: sub.name,
    amount: Number(sub.amount),
    currency: sub.currency || currency(),
    source: 'marked-paid',
    importedAt: new Date().toISOString()
  });
}

function monthsAgo(count) {
  const now = new Date();
  const total = now.getUTCFullYear() * 12 + now.getUTCMonth() - count;
  const year = Math.floor(total / 12);
  const month = (total % 12) + 1;
  const lastDay = new Date(Date.UTC(year, month, 0)).getUTCDate();
  const day = Math.min(now.getUTCDate(), lastDay);
  return `${year}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
}

function demoTransactions() {
  const series = [
    { name: 'NORTHSTAR MUSIC', amounts: [10.99, 10.99, 10.99, 10.99, 10.99], months: [5, 4, 3, 2, 1] },
    { name: 'CLOUDBOX STORAGE', amounts: [0.99, 2.99, 2.99, 2.99], months: [4, 3, 2, 1] },
    { name: 'CITY GYM DIRECT DEBIT', amounts: [24, 24, 24, 24, 24, 24], months: [6, 5, 4, 3, 2, 1] },
    { name: 'STREAMLY VIDEO', amounts: [8.99, 8.99, 8.99], months: [3, 2, 1] },
    { name: 'DESK TOOLS ANNUAL', amounts: [96, 96], months: [12, 0] }
  ];
  const items = [];
  for (const group of series) {
    group.amounts.forEach((amount, index) => {
      items.push({
        id: `demo-${items.length}`,
        date: monthsAgo(group.months[index]),
        description: group.name,
        amount,
        currency: currency(),
        source: 'demo',
        importedAt: new Date().toISOString()
      });
    });
  }
  ['Corner Coffee', 'Corner Coffee', 'Book Shop'].forEach((name, index) => {
    items.push({
      id: `demo-${items.length}`,
      date: monthsAgo(index),
      description: name,
      amount: [3.4, 4.1, 18.5][index],
      currency: currency(),
      source: 'demo',
      importedAt: new Date().toISOString()
    });
  });
  return items;
}

async function loadDemo() {
  if ((state.transactions.length || state.subscriptions.length) &&
      !confirm('Demo data will replace the data currently in this browser. Export a backup first if you want to keep it. Continue?')) return;
  state.transactions = demoTransactions();
  state.subscriptions = [{
    id: 'demo-sub-1',
    name: 'Northstar Music',
    amount: 10.99,
    cadence: 'monthly',
    nextCharge: addInterval(monthsAgo(1), 'monthly'),
    status: 'active',
    category: 'Music',
    currency: currency(),
    notes: 'Confirmed from the demo import.',
    source: 'demo'
  }];
  state.dismissed = [];
  state.settings.demo = true;
  await persist();
  switchTab('overview');
  toast('Demo loaded — fictional data only.');
}

async function handleCsv(file) {
  if (!file) return;
  const text = await file.text();
  const result = importTransactions(text);
  if (result.error) {
    toast(result.error);
    return;
  }
  const seen = new Set(state.transactions.map((tx) => `${tx.date}|${tx.description}|${tx.amount}`));
  let added = 0;
  let alerts = 0;
  for (const tx of result.transactions) {
    const key = `${tx.date}|${tx.description}|${tx.amount}`;
    if (seen.has(key)) continue;
    seen.add(key);
    state.transactions.push(tx);
    added += 1;
    const matched = state.subscriptions.some((sub) =>
      sub.status === 'active' &&
      normalizeMerchant(sub.name) === normalizeMerchant(tx.description) &&
      Math.abs(Number(sub.amount) - tx.amount) <= Math.max(1, Number(sub.amount) * 0.1)
    );
    if (matched) {
      alerts += 1;
      notify(`${tx.description} charged`, `${money(tx.amount)} on ${tx.date}. Matched to a confirmed subscription.`);
    }
  }
  await persist();
  switchTab('overview');
  toast(`Imported ${added} charge${added === 1 ? '' : 's'}${result.skipped ? `, skipped ${result.skipped}` : ''}${alerts ? ` · ${alerts} matched alert${alerts === 1 ? '' : 's'}` : ''}.`);
}

function exportBackup() {
  const blob = new Blob([exportJSON(state)], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = `subradar-backup-${new Date().toISOString().slice(0, 10)}.json`;
  document.body.appendChild(link);
  link.click();
  link.remove();
  URL.revokeObjectURL(url);
  toast('Backup downloaded.');
}

async function handleBackupFile(file) {
  if (!file) return;
  try {
    const parsed = parseImportedJSON(await file.text());
    if (!confirm('Importing will replace the data currently in this browser. Continue?')) return;
    state = parsed;
    state.settings.demo = false;
    await persist();
    toast('Backup restored.');
  } catch (error) {
    toast(error.message || 'Could not read that backup.');
  }
}

async function showLockScreen() {
  $('lock-screen').classList.remove('hidden');
  $('unlock-pass').focus();
}

async function initialise() {
  if (isLocked()) {
    await showLockScreen();
    return;
  }
  state = loadState() || emptyState();
  recompute();
  renderAll();

  if ('serviceWorker' in navigator && /^(https:|http:)$/.test(location.protocol)) {
    navigator.serviceWorker.register('./sw.js').catch(() => {});
  }
}

document.addEventListener('click', (event) => {
  const tab = event.target.closest('[data-tab]');
  if (tab) {
    switchTab(tab.dataset.tab);
    return;
  }

  const button = event.target.closest('[data-action]');
  if (!button) return;
  const { action, id, key } = button.dataset;

  if (action === 'edit') {
    openEditor(state.subscriptions.find((sub) => sub.id === id));
  } else if (action === 'delete') {
    const sub = state.subscriptions.find((item) => item.id === id);
    if (sub && confirm(`Delete “${sub.name}”? This cannot be undone.`)) {
      state.subscriptions = state.subscriptions.filter((item) => item.id !== id);
      persist();
    }
  } else if (action === 'paid') {
    const sub = state.subscriptions.find((item) => item.id === id);
    if (sub) {
      advance(sub);
      persist();
      toast(`Marked ${sub.name} as paid and moved the next date.`);
    }
  } else if (action === 'ignore') {
    state.dismissed.push(key);
    persist();
    toast('Pattern ignored. It will not show again.');
  } else if (action === 'confirm') {
    const found = suspects.find((item) => item.key === key);
    if (found) {
      openEditor({
        name: found.canonical,
        amount: found.amount,
        cadence: found.cadence === 'irregular' ? 'monthly' : found.cadence,
        nextCharge: found.nextCharge || '',
        status: 'active',
        category: found.category,
        currency: found.currency,
        notes: `${found.count} matching charges found from ${found.firstDate}.`
      });
    }
  }
});

$('btn-add').addEventListener('click', () => openEditor());
$('btn-close-dialog').addEventListener('click', () => $('editor-dialog').close());
$('btn-cancel-dialog').addEventListener('click', () => $('editor-dialog').close());

$('sub-form').addEventListener('submit', (event) => {
  event.preventDefault();
  const id = $('f-id').value;
  const record = {
    id: id || (globalThis.crypto?.randomUUID?.() || `sub-${Date.now()}`),
    name: $('f-name').value.trim(),
    amount: Number($('f-amount').value),
    cadence: $('f-cadence').value,
    nextCharge: $('f-next').value,
    status: $('f-status').value,
    category: $('f-category').value.trim(),
    currency: $('f-currency').value,
    notes: $('f-notes').value.trim(),
    source: id ? (state.subscriptions.find((sub) => sub.id === id)?.source || 'manual') : 'manual',
    updatedAt: new Date().toISOString()
  };
  if (!record.name || !Number.isFinite(record.amount) || record.amount < 0) {
    toast('Add a name and a valid amount.');
    return;
  }
  if (id) state.subscriptions = state.subscriptions.map((sub) => sub.id === id ? record : sub);
  else state.subscriptions.push(record);
  $('editor-dialog').close();
  persist();
  toast(id ? 'Subscription updated.' : 'Subscription added.');
});

$('btn-demo').addEventListener('click', loadDemo);
$('btn-clear-demo').addEventListener('click', async () => {
  state.transactions = [];
  state.subscriptions = [];
  state.dismissed = [];
  state.settings.demo = false;
  await persist();
  toast('Demo cleared. Your browser is empty again.');
});

$('btn-import').addEventListener('click', () => $('csv-file').click());
$('csv-file').addEventListener('change', (event) => {
  handleCsv(event.target.files?.[0]);
  event.target.value = '';
});

function exportCalendar() {
  const content = subscriptionsToICS(state.subscriptions, currency());
  downloadICS(content);
  toast('Calendar reminders downloaded. Open the file to add them to your phone.');
}
$('btn-calendar').addEventListener('click', exportCalendar);
$('btn-calendar-2').addEventListener('click', exportCalendar);

$('btn-export').addEventListener('click', exportBackup);
$('btn-import-json').addEventListener('click', () => $('json-file').click());
$('json-file').addEventListener('change', (event) => {
  handleBackupFile(event.target.files?.[0]);
  event.target.value = '';
});

$('btn-lock').addEventListener('click', async () => {
  const passphrase = $('lock-pass').value;
  if (!passphrase || passphrase.length < 8) {
    toast('Use a passphrase of at least 8 characters.');
    return;
  }
  if (!confirm('This encrypts all local data. Export a backup before you continue if you need one. Enable lock now?')) return;
  try {
    await enableLock(state, passphrase);
    $('lock-pass').value = '';
    renderPrivacy();
    toast('Lock enabled. Your data is now encrypted on this device.');
  } catch (error) {
    toast(error.message);
  }
});

$('btn-unlock-lock').addEventListener('click', async () => {
  const passphrase = $('lock-pass').value;
  if (!passphrase) {
    toast('Enter your passphrase to disable the lock.');
    return;
  }
  try {
    const unlocked = await unlock(passphrase);
    await disableLock(unlocked);
    state = unlocked;
    $('lock-pass').value = '';
    renderPrivacy();
    toast('Lock disabled. Data is stored as plain text again.');
  } catch (error) {
    toast(error.message);
  }
});

$('unlock-form').addEventListener('submit', async (event) => {
  event.preventDefault();
  try {
    state = await unlock($('unlock-pass').value);
    $('unlock-pass').value = '';
    $('unlock-error').textContent = '';
    $('lock-screen').classList.add('hidden');
    await persist();
    toast('Unlocked.');
  } catch (error) {
    $('unlock-error').textContent = error.message;
  }
});

$('btn-notify').addEventListener('click', async () => {
  if (!('Notification' in window)) {
    toast('Notifications are not supported here. Use the calendar reminders instead.');
    return;
  }
  const permission = await Notification.requestPermission();
  state.settings.notifications = permission === 'granted';
  await persist();
  toast(permission === 'granted' ? 'Browser alerts enabled.' : 'Permission not granted. Calendar reminders still work.');
});

$('btn-test-notify').addEventListener('click', () => {
  if (state.settings.notifications && Notification.permission === 'granted') {
    notify('SubRadar test alert', 'Alerts are working. Real alerts appear when a matching charge is imported.');
  } else {
    toast('Enable browser alerts first.');
  }
});

$('btn-wipe').addEventListener('click', async () => {
  if (!confirm('Wipe every locally stored subscription, charge and setting from this browser?')) return;
  wipe();
  state = emptyState();
  await persist();
  toast('All local data removed.');
});

initialise();
