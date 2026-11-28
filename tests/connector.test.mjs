import test from 'node:test';
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { generateKeyPairSync, randomUUID } from 'node:crypto';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { normalizeTrueLayerTransactions } from '../connector/normalize.mjs';
import { createConnectorServer } from '../connector/server.mjs';
import { signTlWebhook } from '../connector/tl-signing.mjs';

function listen(server) {
  return new Promise((resolveListen, rejectListen) => {
    server.once('error', rejectListen);
    server.listen(0, '127.0.0.1', () => {
      server.off('error', rejectListen);
      resolveListen(server.address().port);
    });
  });
}

function close(server) {
  return new Promise((resolveClose) => {
    server.closeAllConnections?.();
    server.close(() => resolveClose());
  });
}

function response(payload, status = 200) {
  return new Response(JSON.stringify(payload), {
    status,
    headers: { 'Content-Type': 'application/json' }
  });
}

function signed({ event, path, privateKey, kid, jku, timestamp = new Date().toISOString() }) {
  const body = JSON.stringify(event);
  const signature = signTlWebhook({
    privateKey,
    kid,
    path,
    body,
    jku,
    headers: [['X-TL-Webhook-Timestamp', timestamp]]
  });
  return {
    body,
    headers: {
      'Content-Type': 'application/json',
      'X-TL-Webhook-Timestamp': timestamp,
      'Tl-Signature': signature
    }
  };
}

test('normalises only debits into SubRadar charges', () => {
  const items = [
    {
      id: 'tx-1',
      timestamp: '2026-04-03T12:00:00Z',
      description: 'NORTHSTAR MUSIC 1234',
      enrichment: { merchant_name: 'Northstar Music' },
      currency: 'GBP',
      amount_in_minor: -1099,
      status: 'settled',
      transaction_type: 'direct_debit'
    },
    {
      id: 'tx-2',
      timestamp: '2026-04-02T12:00:00Z',
      description: 'SALARY',
      currency: 'GBP',
      amount_in_minor: 250000,
      status: 'settled',
      transaction_type: 'credit'
    }
  ];

  const result = normalizeTrueLayerTransactions(items, { accountId: 'acc-1' });
  assert.equal(result.length, 1);
  assert.equal(result[0].amount, 10.99);
  assert.equal(result[0].date, '2026-04-03');
  assert.equal(result[0].description, 'Northstar Music');
  assert.equal(result[0].source, 'live');
  assert.equal(result[0].accountId, 'acc-1');
});

test('accepts a signed TrueLayer-style webhook and rejects a tampered body', async () => {
  const directory = await mkdtemp(join(tmpdir(), 'subradar-test-'));
  const { privateKey, publicKey } = generateKeyPairSync('ec', { namedCurve: 'secp521r1' });
  const jwk = publicKey.export({ format: 'jwk' });
  const kid = `test-${randomUUID()}`;
  const realFetch = globalThis.fetch;

  const jwksServer = createServer((req, res) => {
    res.writeHead(200, { 'Content-Type': 'application/json' });
    res.end(JSON.stringify({ keys: [{ ...jwk, kid, alg: 'ES512', use: 'sig' }] }));
  });
  const jwksPort = await listen(jwksServer);
  const jwksUrl = `http://127.0.0.1:${jwksPort}/.well-known/jwks`;

  const connectionId = `conn-${randomUUID()}`;
  const accountId = `acc-${randomUUID()}`;
  const requestId = `req-${randomUUID()}`;
  const chargeId = `tx-${randomUUID()}`;

  const fakeFetch = async (url, init = {}) => {
    const target = String(url);
    if (target === jwksUrl) return realFetch(url, init);
    if (target.endsWith('/connect/token')) return response({ access_token: 'test', expires_in: 3600 });
    if (target.includes('/transactions/requests/')) {
      return response({
        id: requestId,
        status: 'completed',
        result: {
          items: [{
            id: chargeId,
            timestamp: '2026-04-03T12:00:00Z',
            description: 'NORTHSTAR MUSIC LTD',
            enrichment: { merchant_name: 'Northstar Music' },
            currency: 'GBP',
            amount_in_minor: -1099,
            status: 'settled',
            transaction_type: 'direct_debit'
          }],
          pagination: { next_cursor: null }
        }
      });
    }
    return response({ items: [] });
  };

  const connector = await createConnectorServer({
    env: {
      SUBRADAR_TL_CLIENT_ID: 'test-client',
      SUBRADAR_TL_CLIENT_SECRET: 'test-secret',
      SUBRADAR_CONNECTOR_STATE: join(directory, 'state.json'),
      SUBRADAR_TEST_JWKS_URL: jwksUrl
    },
    fetchImpl: fakeFetch
  });
  const port = await listen(connector.server);
  const base = `http://127.0.0.1:${port}`;
  const webhookPath = connector.config.webhookPath;

  try {
    const status = await (await realFetch(`${base}/api/status`)).json();
    assert.equal(status.configured.credentials, true);

    const unauthorised = await realFetch(`${base}/api/events`);
    assert.equal(unauthorised.status, 403);
    const wrongOrigin = await realFetch(`${base}/api/status`, {
      headers: { Origin: 'https://evil.example' }
    });
    assert.equal(wrongOrigin.status, 403);

    const event = {
      type: 'transactions_request_completed',
      event_version: 1,
      event_id: randomUUID(),
      connection_id: connectionId,
      account_id: accountId,
      request_id: requestId,
      completed_at: new Date().toISOString()
    };
    const valid = signed({ event, path: webhookPath, privateKey, kid, jku: jwksUrl });
    const accepted = await realFetch(`${base}${webhookPath}`, {
      method: 'POST',
      headers: valid.headers,
      body: valid.body
    });
    assert.equal(accepted.status, 200);

    const wrongPath = signed({ event, path: '/webhook/other', privateKey, kid, jku: jwksUrl });
    const wrongPathResponse = await realFetch(`${base}${webhookPath}`, {
      method: 'POST',
      headers: wrongPath.headers,
      body: wrongPath.body
    });
    assert.equal(wrongPathResponse.status, 401);

    const tamperedBody = valid.body.replace(chargeId, `${chargeId}-tampered`).replace(requestId, requestId);
    const tamperedEvent = JSON.parse(tamperedBody);
    tamperedEvent.event_id = randomUUID();
    const tamperedPayload = JSON.stringify(tamperedEvent);
    const rejected = await realFetch(`${base}${webhookPath}`, {
      method: 'POST',
      headers: { ...valid.headers, 'Content-Type': 'application/json' },
      body: tamperedPayload
    });
    assert.equal(rejected.status, 401);

    const eventResponse = await realFetch(`${base}/api/events`, {
      headers: { 'X-SubRadar-Token': status.token }
    });
    const events = await eventResponse.json();
    assert.equal(events.events.length, 1);
    assert.equal(events.events[0].amount, 10.99);
    assert.equal(events.events[0].source, 'live');
    assert.equal(events.events[0].description, 'Northstar Music');
  } finally {
    connector.dispose();
    await close(connector.server);
    await close(jwksServer);
    await rm(directory, { recursive: true, force: true });
  }
});
