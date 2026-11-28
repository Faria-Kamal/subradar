import { createServer } from 'node:http';
import { randomBytes, randomUUID, timingSafeEqual } from 'node:crypto';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { dateOffset, loadConfig } from './config.mjs';
import { verifyTlWebhook } from './tl-signing.mjs';
import { normalizeTrueLayerTransactions } from './normalize.mjs';
import { emptyConnectorState, loadConnectorState, saveConnectorState } from './state.mjs';

const MAX_BODY_BYTES = 1024 * 1024;
const LOCAL_HOSTS = new Set(['localhost', '127.0.0.1', '::1', '[::1]']);

function failsafeEqual(left, right) {
  const first = Buffer.from(String(left || ''));
  const second = Buffer.from(String(right || ''));
  if (first.length !== second.length) return false;
  return timingSafeEqual(first, second);
}

function httpError(message, status = 400) {
  return Object.assign(new Error(message), { status });
}

function applyHeaders(req, res, config) {
  const origin = req.headers.origin;
  if (origin && config.allowedOrigins.includes(origin)) {
    res.setHeader('Access-Control-Allow-Origin', origin);
    res.setHeader('Access-Control-Allow-Headers', 'Content-Type, X-SubRadar-Token');
    res.setHeader('Access-Control-Allow-Methods', 'GET, POST, OPTIONS');
    res.setHeader('Vary', 'Origin');
  }
  res.setHeader('Cache-Control', 'no-store');
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Referrer-Policy', 'no-referrer');
  res.setHeader('Content-Security-Policy', "default-src 'none'; frame-ancestors 'none'");
}

function sendJson(res, status, payload) {
  const body = JSON.stringify(payload);
  res.writeHead(status, {
    'Content-Type': 'application/json; charset=utf-8',
    'Content-Length': Buffer.byteLength(body)
  });
  res.end(body);
}

function readRaw(req) {
  return new Promise((resolveRaw, rejectRaw) => {
    const chunks = [];
    let size = 0;
    req.on('data', (chunk) => {
      size += chunk.length;
      if (size > MAX_BODY_BYTES) {
        rejectRaw(httpError('Request body is too large.', 413));
        req.destroy();
        return;
      }
      chunks.push(chunk);
    });
    req.on('end', () => resolveRaw(Buffer.concat(chunks)));
    req.on('error', rejectRaw);
  });
}

async function readJson(req) {
  const raw = await readRaw(req);
  if (!raw.length) return {};
  try {
    return JSON.parse(raw.toString('utf8'));
  } catch {
    throw httpError('Request body must be valid JSON.');
  }
}

async function parseApiResponse(response) {
  const text = await response.text();
  let payload = {};
  try {
    payload = text ? JSON.parse(text) : {};
  } catch {
    payload = { detail: text };
  }
  if (!response.ok) {
    const detail = payload.detail || payload.error_description || payload.title || response.statusText || 'TrueLayer request failed.';
    throw httpError(detail, response.status);
  }
  return payload;
}

export async function createConnectorServer(options = {}) {
  const config = loadConfig(options.env || process.env);
  const fetchImpl = options.fetchImpl || ((...args) => fetch(...args));
  const sessionToken = options.token || randomBytes(24).toString('base64url');
  const jwksCache = new Map();
  const timers = new Set();
  let state = await loadConnectorState(config.statePath);
  let tokenCache = null;

  async function persist() {
    await saveConnectorState(config.statePath, state);
  }

  function schedule(task, delay) {
    const timer = setTimeout(() => {
      timers.delete(timer);
      Promise.resolve(task()).catch((error) => {
        state.lastError = error.message;
        persist().catch(() => {});
      });
    }, delay);
    timers.add(timer);
  }

  function findRequest(id) {
    return state.requests.find((request) => request.id === id || request.requestId === id) || null;
  }

  async function updateRequest(id, patch) {
    const request = findRequest(id);
    if (!request) return null;
    Object.assign(request, patch);
    await persist();
    return request;
  }

  async function getToken() {
    if (tokenCache && tokenCache.expiresAt > Date.now() + 30000) return tokenCache.token;
    if (!config.clientId || !config.clientSecret) {
      throw httpError('TrueLayer credentials are not configured.', 503);
    }

    const body = new URLSearchParams({
      grant_type: 'client_credentials',
      client_id: config.clientId,
      client_secret: config.clientSecret,
      scope: 'data'
    }).toString();
    const response = await fetchImpl(config.endpoints.auth, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/x-www-form-urlencoded',
        Accept: 'application/json'
      },
      body
    });
    const payload = await parseApiResponse(response);
    if (!payload.access_token) throw httpError('TrueLayer did not return an access token.', 502);
    const seconds = Number(payload.expires_in) || 3600;
    tokenCache = {
      token: payload.access_token,
      expiresAt: Date.now() + Math.max(60, seconds - 60) * 1000
    };
    return tokenCache.token;
  }

  async function tlRequest(path, { method = 'GET', body, connectionId } = {}) {
    const token = await getToken();
    const headers = {
      Authorization: `Bearer ${token}`,
      Accept: 'application/json'
    };
    if (body !== undefined) headers['Content-Type'] = 'application/json';
    if (connectionId) headers['Connection-Id'] = connectionId;
    if (config.userIp) headers['Tl-User-IP'] = config.userIp;

    const response = await fetchImpl(`${config.endpoints.api}${path}`, {
      method,
      headers,
      body: body === undefined ? undefined : JSON.stringify(body)
    });
    return parseApiResponse(response);
  }

  async function ingestResult(result, request) {
    const items = Array.isArray(result?.result?.items) ? result.result.items : [];
    const normalized = normalizeTrueLayerTransactions(items, {
      accountId: request.accountId,
      connectionId: request.connectionId,
      requestId: request.requestId || request.id
    });

    const seen = new Set(state.events.map((event) => event.externalId || event.id));
    for (const transaction of normalized) {
      const key = transaction.externalId || transaction.id;
      if (seen.has(key)) continue;
      seen.add(key);
      state.events.push({ ...transaction, id: `evt-${randomUUID()}` });
    }
    if (state.events.length > config.eventLimit) {
      state.events = state.events.slice(-config.eventLimit);
    }

    const existing = findRequest(request.requestId || request.id);
    const pages = Number(existing?.pages || request.pages || 1);
    await updateRequest(request.requestId || request.id, {
      status: 'completed',
      items: items.length,
      added: normalized.length,
      completedAt: new Date().toISOString()
    });
    state.lastSync = new Date().toISOString();
    state.lastError = null;
    await persist();

    const cursor = result?.result?.pagination?.next_cursor;
    if (cursor && pages < config.maxPages && request.accountId) {
      const next = await tlRequest(
        `/v3/connected-accounts/${encodeURIComponent(request.accountId)}/transactions/requests`,
        {
          method: 'POST',
          connectionId: request.connectionId || state.connection?.id,
          body: { from: request.from, to: request.to, page_size: 500, cursor }
        }
      );
      const queued = {
        id: next.id,
        requestId: next.id,
        accountId: request.accountId,
        connectionId: request.connectionId || state.connection?.id || '',
        status: 'pending',
        pages: pages + 1,
        from: request.from,
        to: request.to,
        createdAt: new Date().toISOString()
      };
      state.requests.push(queued);
      await persist();
      schedule(() => pollRequest(queued, 0), config.pollDelayMs);
    }
  }

  async function pollRequest(request, attempt = 0) {
    const requestId = request.requestId || request.id;
    const current = findRequest(requestId);
    if (!current || current.status !== 'pending') return;

    try {
      const result = await tlRequest(
        `/v3/connected-accounts/${encodeURIComponent(request.accountId)}/transactions/requests/${encodeURIComponent(requestId)}`,
        { connectionId: current.connectionId || state.connection?.id }
      );
      if (result.status === 'pending') {
        if (attempt < config.maxPolls) {
          schedule(() => pollRequest(current, attempt + 1), config.pollDelayMs);
        } else {
          await updateRequest(requestId, { status: 'failed', failureReason: 'poll_timeout' });
          state.lastError = 'Transactions request stayed pending for too long.';
          await persist();
        }
        return;
      }
      if (result.status === 'completed') {
        await ingestResult(result, { ...current, requestId });
        return;
      }
      await updateRequest(requestId, {
        status: 'failed',
        failureReason: result.failure_reason || 'unknown'
      });
      state.lastError = `Transactions request failed: ${result.failure_reason || 'unknown'}`;
      await persist();
    } catch (error) {
      if (attempt < config.maxPolls) {
        schedule(() => pollRequest(current, attempt + 1), config.pollDelayMs * (attempt + 1));
        return;
      }
      await updateRequest(requestId, { status: 'failed', failureReason: 'connector_error' });
      state.lastError = error.message;
      await persist();
    }
  }

  async function handleWebhookEvent(event) {
    const type = event.type || event.event_type;
    if (type === 'connection_authorized') {
      if (state.connection && state.connection.id === event.connection_id) {
        state.connection.status = 'authorized';
        state.connection.authorizedAt = event.authorized_at || new Date().toISOString();
      }
      state.lastError = null;
      await persist();
      return;
    }

    if (type === 'connection_failed') {
      if (state.connection && state.connection.id === event.connection_id) {
        state.connection.status = 'failed';
        state.connection.failedAt = event.failed_at || new Date().toISOString();
      }
      state.lastError = event.failure_reason || 'Connection failed.';
      await persist();
      return;
    }

    if (type === 'transactions_request_completed') {
      const requestId = String(event.request_id || '');
      if (!requestId || !event.account_id) return;
      const existing = findRequest(requestId);
      const request = existing || {
        id: requestId,
        requestId,
        accountId: String(event.account_id),
        connectionId: String(event.connection_id || state.connection?.id || ''),
        status: 'pending',
        pages: 1,
        from: dateOffset(config.lookbackDays),
        to: dateOffset(0),
        createdAt: new Date().toISOString()
      };
      if (!existing) state.requests.push(request);
      await persist();
      await pollRequest(request, 0);
      return;
    }

    if (type === 'transactions_request_failed') {
      await updateRequest(event.request_id, {
        status: 'failed',
        failureReason: event.failure_reason || 'unknown'
      });
      state.lastError = `Transactions request failed: ${event.failure_reason || 'unknown'}`;
      await persist();
    }
  }

  async function handleWebhook(req, res) {
    const raw = await readRaw(req);
    try {
      const parsed = await verifyTlWebhook({
        signature: req.headers['tl-signature'],
        method: req.method,
        path: config.webhookPath,
        rawHeaders: req.rawHeaders,
        body: raw,
        allowedJwks: config.allowedJwks,
        fetchImpl,
        jwksCache
      });
      await handleWebhookEvent(parsed.event || {});
      sendJson(res, 200, { ok: true });
    } catch (error) {
      sendJson(res, 401, { error: 'invalid_signature', detail: error.message });
    }
  }

  function publicStatus() {
    return {
      ok: true,
      mode: config.mode,
      token: sessionToken,
      configured: {
        credentials: Boolean(config.clientId && config.clientSecret),
        returnUri: Boolean(config.returnUri),
        webhookPath: config.webhookPath
      },
      connection: state.connection ? {
        id: state.connection.id,
        status: state.connection.status,
        hostedPageUri: state.connection.hostedPageUri || '',
        createdAt: state.connection.createdAt || null,
        authorizedAt: state.connection.authorizedAt || null
      } : null,
      accounts: state.accounts.length,
      pendingRequests: state.requests.filter((request) => request.status === 'pending').length,
      lastRequest: state.requests[state.requests.length - 1] || null,
      queuedEvents: state.events.length,
      lastRefresh: state.lastRefresh,
      lastSync: state.lastSync,
      lastError: state.lastError
    };
  }

  async function handleApi(req, res, url) {
    const { pathname } = url;

    if (pathname === '/api/status' && req.method === 'GET') {
      sendJson(res, 200, publicStatus());
      return;
    }

    const authorized = failsafeEqual(req.headers['x-subradar-token'], sessionToken);
    if (!authorized) {
      sendJson(res, 403, { error: 'invalid_local_token' });
      return;
    }

    if (pathname === '/api/connections' && req.method === 'POST') {
      const body = await readJson(req);
      const name = String(body.name || '').trim();
      const email = String(body.email || '').trim();
      const phone = String(body.phone || '').trim();
      if (!name || (!email && !phone)) {
        throw httpError('Enter your name and either an email or a phone number.');
      }
      if (!config.returnUri) throw httpError('A registered return URI is not configured.');

      const user = { name };
      if (email) user.email = email;
      else user.phone = phone;
      if (config.userId) user.id = config.userId;

      const created = await tlRequest('/v3/data-connections', {
        method: 'POST',
        body: {
          scopes: ['accounts', 'transactions'],
          provider_selection: {
            type: 'user_selected',
            filter: {
              countries: ['GB'],
              release_channel: 'public',
              customer_segments: ['retail']
            }
          },
          user,
          user_consent: { type: 'authorization_flow_captured' },
          hosted_page: {
            type: 'authorization_flow',
            return_uri: config.returnUri,
            country_code: 'GB',
            language_code: 'en'
          },
          data_access_type: config.dataAccessType
        }
      });

      const authorizationUrl = created.hosted_page?.uri ||
        created.hosted_page?.redirect?.uri ||
        created.authorization_flow?.actions?.next?.uri || '';
      state.connection = {
        id: created.id,
        status: created.status || 'authorization_required',
        hostedPageUri: authorizationUrl,
        createdAt: new Date().toISOString(),
        authorizedAt: null
      };
      state.lastError = null;
      await persist();
      sendJson(res, 201, {
        connectionId: created.id,
        status: state.connection.status,
        authorizationUrl
      });
      return;
    }

    if (pathname === '/api/connections/confirm' && req.method === 'POST') {
      const body = await readJson(req);
      const connectionId = String(body.connectionId || state.connection?.id || '');
      if (!connectionId) throw httpError('No connection to confirm.');
      if (!state.connection || state.connection.id !== connectionId) {
        state.connection = {
          ...(state.connection || {}),
          id: connectionId,
          createdAt: state.connection?.createdAt || new Date().toISOString()
        };
      }
      if (body.error) {
        state.connection.status = 'failed';
        state.connection.authorizedAt = null;
        state.lastError = String(body.error);
      } else {
        state.connection.status = 'authorized';
        state.connection.authorizedAt = new Date().toISOString();
        state.lastError = null;
      }
      await persist();
      sendJson(res, 200, { status: state.connection.status });
      return;
    }

    if (pathname === '/api/refresh' && req.method === 'POST') {
      if (!state.connection || state.connection.status !== 'authorized') {
        throw httpError('Authorise a UK bank connection first.', 409);
      }
      const cooldown = Date.parse(state.lastRefresh || '') || 0;
      if (Date.now() - cooldown < config.refreshCooldownMs) {
        throw httpError('A refresh was requested too recently. Try again shortly.', 429);
      }

      const payload = await tlRequest('/v3/connected-accounts', { connectionId: state.connection.id });
      const accounts = Array.isArray(payload) ? payload : (payload.items || payload.data || []);
      state.accounts = accounts
        .map((account) => ({
          id: String(account.account_id || account.id || ''),
          currency: String(account.currency || ''),
          type: String(account.account_type || account.type || '')
        }))
        .filter((account) => account.id);
      if (!state.accounts.length) throw httpError('No linked accounts were returned.', 404);

      const from = dateOffset(config.lookbackDays);
      const to = dateOffset(0);
      const queued = [];
      for (const account of state.accounts.slice(0, 10)) {
        const created = await tlRequest(
          `/v3/connected-accounts/${encodeURIComponent(account.id)}/transactions/requests`,
          {
            method: 'POST',
            connectionId: state.connection.id,
            body: { from, to, page_size: 500 }
          }
        );
        const request = {
          id: created.id,
          requestId: created.id,
          accountId: account.id,
          connectionId: state.connection.id,
          status: 'pending',
          pages: 1,
          from,
          to,
          createdAt: new Date().toISOString()
        };
        state.requests.push(request);
        queued.push(request);
        schedule(() => pollRequest(request, 0), config.pollDelayMs);
      }
      state.lastRefresh = new Date().toISOString();
      state.lastError = null;
      await persist();
      sendJson(res, 202, { accounts: state.accounts.length, requests: queued.length, from, to });
      return;
    }

    if (pathname === '/api/events' && req.method === 'GET') {
      const limit = Math.min(Number(url.searchParams.get('limit')) || 100, 500);
      const events = state.events.slice(-limit).reverse();
      sendJson(res, 200, { events, count: state.events.length });
      return;
    }

    if (pathname === '/api/events/ack' && req.method === 'POST') {
      const body = await readJson(req);
      const ids = new Set(Array.isArray(body.ids) ? body.ids.map(String) : []);
      if (ids.size) {
        state.events = state.events.filter((event) => !ids.has(event.id));
        await persist();
      }
      sendJson(res, 200, { remaining: state.events.length });
      return;
    }

    if (pathname === '/api/disconnect' && req.method === 'POST') {
      state = {
        ...emptyConnectorState(),
        lastRefresh: state.lastRefresh,
        lastError: null
      };
      tokenCache = null;
      await persist();
      sendJson(res, 200, { ok: true });
      return;
    }

    sendJson(res, 404, { error: 'not_found' });
  }

  const server = createServer(async (req, res) => {
    try {
      applyHeaders(req, res, config);
      const host = String(req.headers.host || '').split(':')[0].toLowerCase();
      if (!LOCAL_HOSTS.has(host)) {
        sendJson(res, 403, { error: 'host_not_allowed' });
        return;
      }

      const origin = req.headers.origin;
      if (origin && !config.allowedOrigins.includes(origin)) {
        sendJson(res, 403, { error: 'origin_not_allowed' });
        return;
      }

      if (req.method === 'OPTIONS') {
        res.writeHead(204).end();
        return;
      }

      const url = new URL(req.url || '/', `http://${req.headers.host || '127.0.0.1'}`);
      if (url.pathname === config.webhookPath && req.method === 'POST') {
        await handleWebhook(req, res);
        return;
      }

      await handleApi(req, res, url);
    } catch (error) {
      if (!res.headersSent) sendJson(res, error.status || 500, { error: error.message || 'Connector error.' });
      else res.end();
    }
  });

  return {
    server,
    config,
    state: () => state,
    token: sessionToken,
    dispose() {
      for (const timer of timers) clearTimeout(timer);
      timers.clear();
      server.closeAllConnections?.();
    }
  };
}

const invokedDirectly = process.argv[1] &&
  import.meta.url === pathToFileURL(resolve(process.argv[1])).href;

if (invokedDirectly) {
  const connector = await createConnectorServer();
  connector.server.listen(connector.config.port, '127.0.0.1', () => {
    console.log(`SubRadar UK connector running at http://127.0.0.1:${connector.config.port}`);
    console.log(`Mode: ${connector.config.mode}. Webhook path: ${connector.config.webhookPath}`);
    if (!connector.config.clientId || !connector.config.clientSecret) {
      console.log('TrueLayer credentials are not set. The webhook test still works; live API calls will not.');
    }
  });
}
