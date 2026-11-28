import { emptyState, loadState, saveState, wipe } from './store.js';
import { deriveAlerts, debitAlert, selectNewAlerts, formatAmount } from './alerts.js';
import { demoTransactions, demoDebitAlert, nextDemoPayment } from './demo.js';
import {
  DEFAULT_CONNECTOR_URL, liveStatus, liveConnect, liveConfirm, liveRefresh,
  liveEvents, ackLiveEvents, liveDisconnect, setLiveToken, getLiveToken
} from './live.js';

let state = emptyState();
let status = null;
let inFlight = false;
let toastTimer = null;
let monkeyQueue = [];
let monkeyTimer = null;

const $ = (id) => document.getElementById(id);
const esc = (value) => String(value ?? '').replace(/[&<>"']/g, (char) => ({
  '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
}[char]));

function connectorBase() {
  return String(state.settings.connectorUrl || DEFAULT_CONNECTOR_URL).trim().replace(/\/+$/, '');
}

function isLocal() {
  return ['localhost', '127.0.0.1', '[::1]'].includes(location.hostname);
}

function toast(message) {
  const element = $('toast');
  element.textContent = message;
  element.classList.add('show');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => element.classList.remove('show'), 4500);
}

function timestamp(value) {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return '';
  return date.toLocaleString('en-GB', {
    day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit'
  });
}

async function withLock(task) {
  if (inFlight) return null;
  inFlight = true;
  try {
    return await task();
  } finally {
    inFlight = false;
  }
}

function renderStatus() {
  const setup = $('setup');
  const actions = $('connected-actions');
  const note = $('setup-note');
  const demoStart = $('demo-start');
  const demoActions = $('demo-actions');
  const advanced = $('advanced');
  const pills = [];
  let title = '';
  let message = '';

  setup.classList.add('hidden');
  actions.classList.add('hidden');
  note.classList.add('hidden');
  demoStart.classList.add('hidden');
  demoActions.classList.add('hidden');

  $('local-notice').classList.toggle('hidden', !state.settings.demo);
  advanced.classList.toggle('hidden', !isLocal() || state.settings.demo);
  $('hero-eyebrow').textContent = state.settings.demo ? 'Demo' : 'Lloyds';
  $('charges-title').textContent = state.settings.demo ? 'Latest demo payments' : 'Latest Lloyds payments';

  if (state.settings.demo) {
    title = 'Demo mode is on';
    message = 'Every charge here is fictional. Press “Add a new payment” to watch a new alert swing in.';
    demoActions.classList.remove('hidden');
    pills.push('demo', 'fictional payments', `${state.transactions.length} charges`);
  } else if (!isLocal()) {
    title = 'See how SubRadar works';
    message = 'This public page loads fictional payments. A live read-only bank link runs locally and needs an approved TrueLayer business account.';
    demoStart.classList.remove('hidden');
    pills.push('public preview');
  } else if (!status) {
    title = 'The bank link is not running';
    message = 'Start the small local connector once, or try the demo with fictional payments.';
    demoStart.classList.remove('hidden');
    note.classList.remove('hidden');
    pills.push('link offline');
  } else if (!status.configured?.credentials) {
    title = 'One-time setup needed';
    message = 'Live bank access needs approved TrueLayer credentials on your computer. The demo needs no setup.';
    demoStart.classList.remove('hidden');
    note.classList.remove('hidden');
    pills.push('setup needed');
  } else if (status.connection?.status !== 'authorized') {
    title = 'Connect Lloyds once';
    message = 'For approved TrueLayer accounts. You sign in on Lloyds’ own secure page. SubRadar never sees your password, card details or account number.';
    setup.classList.remove('hidden');
    demoStart.classList.remove('hidden');
    pills.push('not connected');
  } else {
    title = 'Lloyds is connected';
    message = 'New payments and renewal alerts appear below. Nothing here can move money.';
    actions.classList.remove('hidden');
    pills.push('connected');
    if (status.mode === 'sandbox') pills.push('test mode');
    if (status.lastSync) pills.push(`checked ${timestamp(status.lastSync)}`);
    if (status.queuedEvents) pills.push(`${status.queuedEvents} waiting`);
  }

  if (!state.settings.demo && status?.lastError) message += ` Last issue: ${status.lastError}`;

  $('status-title').textContent = title;
  $('status-message').textContent = message;
  $('status-pills').innerHTML = pills.map((pill) => `<span class="pill plain">${esc(pill)}</span>`).join('');
}

function renderAlerts() {
  const box = $('alerts-list');
  const items = state.alerts.slice(0, 12);
  if (!items.length) {
    box.innerHTML = state.settings.demo
      ? '<p class="empty">No alerts yet. Press “Add a new payment” to see one.</p>'
      : '<p class="empty">No alerts yet. Connect Lloyds or load the demo, and your payments will show up here.</p>';
    return;
  }
  box.innerHTML = items.map((alert) => `
    <div class="alert-row ${esc(alert.type)}">
      <span class="alert-icon" aria-hidden="true">${esc(alert.emoji || '🐒')}</span>
      <div class="row-main">
        <div class="row-title">${esc(alert.title)}</div>
        <div class="row-meta">${esc(alert.label)} · ${esc(alert.body)} · ${esc(timestamp(alert.at))}</div>
      </div>
    </div>`).join('');
}

function renderCharges() {
  const box = $('charges-list');
  $('charge-count').textContent = state.settings.demo
    ? `${state.transactions.length} fictional payments`
    : `${state.transactions.length} stored on this device`;

  if (!state.transactions.length) {
    box.innerHTML = state.settings.demo
      ? '<p class="empty">No payments yet. Press “Add a new payment” to create one.</p>'
      : '<p class="empty">No payments stored yet. Connect Lloyds or load the demo, and outgoing payments appear here.</p>';
    return;
  }

  const rows = [...state.transactions]
    .sort((a, b) => String(b.date || '').localeCompare(String(a.date || '')))
    .slice(0, 12);
  box.innerHTML = rows.map((tx) => `
    <div class="charge-row">
      <div class="row-main">
        <div class="row-title">${esc(tx.description || 'Payment')}</div>
        <div class="row-meta">${esc(tx.date)} · ${state.settings.demo ? 'fictional' : 'read-only'}</div>
      </div>
      <span class="row-amount">${esc(formatAmount(tx.amount, tx.currency))}</span>
    </div>`).join('');
}

function renderNotifyButton() {
  const button = $('btn-notify');
  if (!('Notification' in window)) {
    button.textContent = 'Alerts unavailable';
    button.disabled = true;
    return;
  }
  if (Notification.permission === 'granted') button.textContent = 'Alerts on';
  else if (Notification.permission === 'denied') button.textContent = 'Alerts blocked';
  else button.textContent = 'Turn on alerts';
}

function render() {
  renderStatus();
  renderAlerts();
  renderCharges();
  renderNotifyButton();
}

async function refreshStatus(silent = false) {
  try {
    const result = await liveStatus(connectorBase());
    setLiveToken(result.token);
    status = result;
  } catch (error) {
    status = null;
    if (!silent) toast(error.message);
  }
  renderStatus();
  return status;
}

function transactionKey(tx) {
  return tx.externalId ? `live:${tx.externalId}` : `${tx.date}|${tx.description}|${tx.amount}`;
}

function ingest(events, initial) {
  const seen = new Set(state.transactions.map(transactionKey));
  const added = [];
  for (const event of events) {
    if (!event || event.amount_in_minor !== undefined && Number(event.amount_in_minor) >= 0) continue;
    const key = transactionKey(event);
    if (seen.has(key)) continue;
    seen.add(key);
    added.push({
      ...event,
      id: event.id || (globalThis.crypto?.randomUUID?.() || `tx-${Date.now()}`),
      importedAt: new Date().toISOString()
    });
  }
  if (!added.length) return 0;

  state.transactions.push(...added);

  let alerts;
  if (initial && state.transactions.length === added.length && added.length > 3) {
    alerts = [{
      key: `history:${new Date().toISOString().slice(0, 10)}`,
      type: 'history',
      emoji: '🐒',
      label: 'Recent charges loaded',
      title: `${added.length} recent Lloyds payments loaded`,
      body: 'From now on, each new payment gets its own alert.'
    }];
  } else {
    alerts = added.map(debitAlert);
  }
  registerAlerts(alerts);
  return added.length;
}

async function notify(title, body) {
  if (!('Notification' in window) || Notification.permission !== 'granted') return;
  const options = {
    body,
    icon: './assets/icons/icon-192.png',
    badge: './assets/icons/icon-192.png',
    tag: 'subradar-alert'
  };
  try {
    const registration = await Promise.race([
      navigator.serviceWorker?.getRegistration?.() || Promise.resolve(null),
      new Promise((resolve) => setTimeout(() => resolve(null), 900))
    ]);
    if (registration?.showNotification) {
      await registration.showNotification(title, options);
      return;
    }
  } catch {
    // Fall through to the basic notification API.
  }
  try {
    new Notification(title, options);
  } catch {
    // Some browsers only allow notifications from a service worker.
  }
}

function queueMonkey(alert) {
  monkeyQueue.push(alert);
  showNextMonkey();
}

function showNextMonkey() {
  if (monkeyTimer || !monkeyQueue.length) return;
  const alert = monkeyQueue.shift();
  $('monkey-label').textContent = alert.label || 'Heads up';
  $('monkey-title').textContent = alert.title || '';
  $('monkey-body').textContent = alert.body || '';
  $('monkey-face').textContent = alert.type === 'renewal' ? '🙈' : '🐒';
  const card = $('monkey-alert');
  card.classList.remove('hidden', 'leaving');
  void card.offsetWidth;
  monkeyTimer = setTimeout(hideMonkey, 6000);
}

function hideMonkey() {
  const card = $('monkey-alert');
  if (card.classList.contains('hidden')) return;
  clearTimeout(monkeyTimer);
  card.classList.add('leaving');
  monkeyTimer = setTimeout(() => {
    card.classList.add('hidden');
    card.classList.remove('leaving');
    monkeyTimer = null;
    if (monkeyQueue.length) setTimeout(showNextMonkey, 220);
  }, 300);
}

function registerAlerts(alerts) {
  const { fresh, seenKeys } = selectNewAlerts(alerts, state.alertKeys);
  if (!fresh.length) return 0;

  state.alertKeys = seenKeys;
  state.alerts = [
    ...fresh.map((alert) => ({ ...alert, at: new Date().toISOString() })),
    ...state.alerts
  ].slice(0, 40);
  saveState(state);
  render();

  for (const alert of fresh.slice(0, 5)) queueMonkey(alert);
  for (const alert of fresh.slice(0, 3)) notify(alert.label, `${alert.title} — ${alert.body}`);
  return fresh.length;
}

function checkAlerts() {
  registerAlerts(deriveAlerts(state.transactions));
}

function loadDemo(announce = true) {
  if (!state.settings.demo && state.transactions.length &&
      !confirm('Replace the payments on this device with fictional demo payments?')) {
    return;
  }

  setLiveToken(null);
  status = null;
  monkeyQueue = [];
  hideMonkey();

  const settings = { ...state.settings, demo: true };
  state = { ...emptyState(), settings };
  const transactions = demoTransactions();
  state.transactions = transactions;

  const coffee = transactions.find((tx) => tx.id === 'demo-corner-coffee');
  registerAlerts([...deriveAlerts(transactions), ...(coffee ? [demoDebitAlert(coffee)] : [])]);
  render();

  if (announce) toast('Demo loaded with fictional payments. Press “Add a new payment” to see a new alert.');
}

function addDemoPayment() {
  const payment = nextDemoPayment(state.transactions.length);
  state.transactions.push(payment);
  registerAlerts([demoDebitAlert(payment)]);
  toast(`${payment.description} added. Watch the monkey.`);
}

async function clearDemo() {
  if (!isLocal()) {
    loadDemo(true);
    return;
  }
  if (!confirm('Remove the demo payments and alerts from this device?')) return;
  wipe();
  state = emptyState();
  status = null;
  setLiveToken(null);
  monkeyQueue = [];
  hideMonkey();
  render();
  await refreshStatus(true);
  toast('Demo cleared. Press “See demo alerts” to bring it back.');
}

async function doPullEvents(initial = false) {
  if (!getLiveToken()) return;
  const result = await liveEvents(connectorBase(), 200);
  const events = Array.isArray(result.events) ? result.events : [];
  if (events.length) {
    ingest(events, initial);
    await ackLiveEvents(connectorBase(), events.map((event) => event.id));
  }
  await refreshStatus(true);
}

async function pullEvents(initial = false) {
  return withLock(() => doPullEvents(initial));
}

async function sync(manual = false) {
  return withLock(async () => {
    if (state.settings.demo) return;
    const current = await refreshStatus(true);
    if (!current) {
      if (manual) toast('The local bank link is not running. See CONNECTOR.md.');
      return;
    }
    if (current.connection?.status !== 'authorized') {
      if (manual) toast('Connect Lloyds first.');
      return;
    }
    try {
      await liveRefresh(connectorBase());
    } catch (error) {
      if (manual && !/too recently/i.test(error.message)) toast(error.message);
    }
    await doPullEvents(state.transactions.length === 0);
    checkAlerts();
    if (manual) toast('Checked Lloyds. Alerts are up to date.');
  });
}

async function connect() {
  if (state.settings.demo) return;
  const name = $('live-name').value.trim();
  const email = $('live-email').value.trim();
  if (!name || !email) {
    toast('Add your name and email for the secure bank page.');
    return;
  }
  try {
    const result = await liveConnect(connectorBase(), { name, email });
    if (result.authorizationUrl) {
      window.open(result.authorizationUrl, '_blank', 'noopener,noreferrer');
    }
    toast('Secure bank page opened. Choose Lloyds, sign in there, then come back here.');
    await refreshStatus(true);
  } catch (error) {
    toast(error.message);
  }
}

async function disconnect() {
  const ok = confirm('Remove the Lloyds link and the payments stored on this device? This does not end consent at Lloyds — do that in your Lloyds app.');
  if (!ok) return;
  try {
    await liveDisconnect(connectorBase());
    wipe();
    state = emptyState();
    monkeyQueue = [];
    hideMonkey();
    render();
    await refreshStatus(true);
    toast('Removed from this device. End consent in your Lloyds app if you want.');
  } catch (error) {
    toast(error.message);
  }
}

async function finishReturn() {
  if (state.settings.demo) return;
  const params = new URLSearchParams(location.search);
  if (params.get('subradar_return') !== '1' && !params.has('connection_id')) return;
  const connectionId = params.get('connection_id') || '';
  const error = params.get('error') || '';

  if (connectionId || error) {
    try {
      await liveConfirm(connectorBase(), connectionId, error);
      toast(error ? 'The Lloyds consent was not completed.' : 'Lloyds is connected on this device.');
    } catch (confirmError) {
      toast(confirmError.message);
    }
  }

  const cleaned = new URL(location.href);
  cleaned.searchParams.delete('subradar_return');
  cleaned.searchParams.delete('connection_id');
  cleaned.searchParams.delete('error');
  history.replaceState({}, '', cleaned);
  await refreshStatus(true);
}

async function enableNotifications() {
  if (!('Notification' in window)) {
    toast('This browser does not support notifications.');
    return;
  }
  const permission = await Notification.requestPermission();
  state.settings.notifications = permission === 'granted';
  saveState(state);
  renderNotifyButton();
  toast(permission === 'granted'
    ? 'Alerts are on. You will get a notification and a little visitor when something happens.'
    : 'Permission not granted. You still get the alerts on this page.');
}

$('btn-notify').addEventListener('click', enableNotifications);
$('btn-live-connect').addEventListener('click', connect);
$('btn-live-refresh').addEventListener('click', () => sync(true));
$('btn-live-disconnect').addEventListener('click', disconnect);
$('btn-demo').addEventListener('click', () => loadDemo(true));
$('btn-demo-payment').addEventListener('click', addDemoPayment);
$('btn-demo-exit').addEventListener('click', clearDemo);
$('btn-test').addEventListener('click', () => queueMonkey({
  label: 'Test alert',
  emoji: '🔔',
  title: 'This is how an alert looks',
  body: state.settings.demo
    ? 'Fictional demo alert. Real ones come from payments.'
    : 'Real ones come from your Lloyds payments.'
}));
$('monkey-close').addEventListener('click', hideMonkey);
$('live-endpoint').addEventListener('change', (event) => {
  state.settings.connectorUrl = event.target.value.trim();
  setLiveToken(null);
  saveState(state);
  refreshStatus(true);
});

async function initialise() {
  state = loadState() || emptyState();
  if ('Notification' in window && Notification.permission === 'granted') {
    state.settings.notifications = true;
  }
  render();

  if ('serviceWorker' in navigator && /^(https:|http:)$/.test(location.protocol)) {
    navigator.serviceWorker.register('./sw.js').catch(() => {});
  }

  $('live-endpoint').value = connectorBase();

  if (!isLocal() || state.settings.demo) {
    loadDemo(false);
    return;
  }

  await finishReturn();

  const current = await refreshStatus(true);
  checkAlerts();

  if (current?.connection?.status === 'authorized') {
    const lastCheck = Date.parse(current.lastRefresh || '') || 0;
    if (!lastCheck || Date.now() - lastCheck > 6 * 60 * 60 * 1000) await sync(false);
    else await pullEvents(state.transactions.length === 0);
  }

  setInterval(() => {
    if (state.settings.demo) return;
    checkAlerts();
    pullEvents(false).catch(() => {});
  }, 30 * 1000);

  setInterval(() => {
    if (!state.settings.demo && status?.connection?.status === 'authorized') sync(false).catch(() => {});
  }, 30 * 60 * 1000);

  document.addEventListener('visibilitychange', () => {
    if (document.hidden || state.settings.demo) return;
    checkAlerts();
    pullEvents(false).catch(() => {});
  });
}

initialise();
