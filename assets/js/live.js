export const DEFAULT_CONNECTOR_URL = 'http://127.0.0.1:5174';

let sessionToken = null;

export function setLiveToken(value) {
  sessionToken = value || null;
}

export function getLiveToken() {
  return sessionToken;
}

function normaliseBase(base) {
  return String(base || DEFAULT_CONNECTOR_URL).replace(/\/+$/, '');
}

async function request(base, path, options = {}, authenticated = false) {
  const headers = { ...(options.headers || {}) };
  if (options.body && !headers['Content-Type']) headers['Content-Type'] = 'application/json';
  if (authenticated && sessionToken) headers['X-SubRadar-Token'] = sessionToken;

  let response;
  try {
    response = await fetch(`${normaliseBase(base)}${path}`, {
      method: options.method || 'GET',
      body: options.body,
      headers,
      credentials: 'omit',
      cache: 'no-store'
    });
  } catch {
    throw new Error('The local bank link is not running. Follow the setup in CONNECTOR.md.');
  }

  const payload = await response.json().catch(() => ({}));
  if (!response.ok) {
    throw new Error(payload.detail || payload.error || `Connector returned ${response.status}.`);
  }
  return payload;
}

export function liveStatus(base) {
  return request(base, '/api/status');
}

export function liveConnect(base, details) {
  return request(base, '/api/connections', { method: 'POST', body: JSON.stringify(details) }, true);
}

export function liveConfirm(base, connectionId, error = '') {
  return request(
    base,
    '/api/connections/confirm',
    { method: 'POST', body: JSON.stringify({ connectionId, error }) },
    true
  );
}

export function liveRefresh(base) {
  return request(base, '/api/refresh', { method: 'POST', body: '{}' }, true);
}

export function liveEvents(base, limit = 100) {
  return request(base, `/api/events?limit=${limit}`, {}, true);
}

export function ackLiveEvents(base, ids) {
  return request(base, '/api/events/ack', { method: 'POST', body: JSON.stringify({ ids }) }, true);
}

export function liveDisconnect(base) {
  return request(base, '/api/disconnect', { method: 'POST', body: '{}' }, true);
}
