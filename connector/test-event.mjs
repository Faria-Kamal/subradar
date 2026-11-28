import { createServer } from 'node:http';
import { generateKeyPairSync, randomUUID } from 'node:crypto';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createConnectorServer } from './server.mjs';
import { signTlWebhook } from './tl-signing.mjs';

const realFetch = globalThis.fetch;

function listen(server, host = '127.0.0.1') {
  return new Promise((resolveListen, rejectListen) => {
    server.once('error', rejectListen);
    server.listen(0, host, () => {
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

function jsonResponse(payload, status = 200) {
  return new Response(JSON.stringify(payload), {
    status,
    headers: { 'Content-Type': 'application/json' }
  });
}

function signedEvent({ event, path, privateKey, kid, jku }) {
  const body = JSON.stringify(event);
  const timestamp = new Date().toISOString();
  const signature = signTlWebhook({
    privateKey,
    kid,
    path,
    headers: [['X-TL-Webhook-Timestamp', timestamp]],
    body,
    jku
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

async function main() {
  const directory = await mkdtemp(join(tmpdir(), 'subradar-webhook-'));
  const { privateKey, publicKey } = generateKeyPairSync('ec', { namedCurve: 'secp521r1' });
  const jwk = publicKey.export({ format: 'jwk' });
  const kid = `test-${randomUUID()}`;

  const jwksServer = createServer((req, res) => {
    res.writeHead(200, { 'Content-Type': 'application/json' });
    res.end(JSON.stringify({ keys: [{ ...jwk, kid, alg: 'ES512', use: 'sig' }] }));
  });
  const jwksPort = await listen(jwksServer);
  const jwksUrl = `http://127.0.0.1:${jwksPort}/.well-known/jwks`;

  const connectionId = `conn-${randomUUID()}`;
  const accountId = `acc-${randomUUID()}`;
  const requestId = `req-${randomUUID()}`;

  const fakeFetch = async (url, init = {}) => {
    const target = String(url);
    if (target === jwksUrl) return realFetch(url, init);
    if (target.endsWith('/connect/token')) {
      return jsonResponse({ access_token: 'test-token', expires_in: 3600 });
    }
    if (target.includes('/transactions/requests/')) {
      return jsonResponse({
        id: requestId,
        status: 'completed',
        result: {
          items: [{
            id: `tx-${randomUUID()}`,
            timestamp: new Date().toISOString(),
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
    return jsonResponse({ items: [] });
  };

  const connector = await createConnectorServer({
    env: {
      SUBRADAR_TL_CLIENT_ID: 'test-client',
      SUBRADAR_TL_CLIENT_SECRET: 'test-secret',
      SUBRADAR_CONNECTOR_STATE: join(directory, 'state.json'),
      SUBRADAR_TEST_JWKS_URL: jwksUrl,
      SUBRADAR_WEBHOOK_PATH: '/webhook/truelayer'
    },
    fetchImpl: fakeFetch
  });
  const connectorPort = await listen(connector.server);
  const base = `http://127.0.0.1:${connectorPort}`;
  const webhookPath = connector.config.webhookPath;

  try {
    const statusResponse = await realFetch(`${base}/api/status`);
    const status = await statusResponse.json();

    const authorized = signedEvent({
      event: {
        type: 'connection_authorized',
        event_version: 1,
        event_id: randomUUID(),
        connection_id: connectionId,
        authorized_at: new Date().toISOString()
      },
      path: webhookPath,
      privateKey,
      kid,
      jku: jwksUrl
    });
    const authResponse = await realFetch(`${base}${webhookPath}`, {
      method: 'POST',
      headers: authorized.headers,
      body: authorized.body
    });

    const completed = signedEvent({
      event: {
        type: 'transactions_request_completed',
        event_version: 1,
        event_id: randomUUID(),
        connection_id: connectionId,
        account_id: accountId,
        request_id: requestId,
        completed_at: new Date().toISOString()
      },
      path: webhookPath,
      privateKey,
      kid,
      jku: jwksUrl
    });
    const txResponse = await realFetch(`${base}${webhookPath}`, {
      method: 'POST',
      headers: completed.headers,
      body: completed.body
    });

    const eventsResponse = await realFetch(`${base}/api/events`, {
      headers: { 'X-SubRadar-Token': status.token }
    });
    const events = await eventsResponse.json();

    if (!statusResponse.ok || !authResponse.ok || !txResponse.ok || !eventsResponse.ok) {
      throw new Error('One or more connector requests failed.');
    }
    if (!events.events?.length) throw new Error('No live charges were queued.');
    if (events.events[0].amount !== 10.99) throw new Error('Charge was not normalised to a positive amount.');

    console.log('Signed webhook accepted locally.');
    console.log(`Queued charge: ${events.events[0].description} — £${events.events[0].amount.toFixed(2)}`);
    console.log('No real TrueLayer credentials or bank data were used.');
  } finally {
    connector.dispose();
    await close(connector.server);
    await close(jwksServer);
    await rm(directory, { recursive: true, force: true });
  }
}

main().catch((error) => {
  console.error(error.message || error);
  process.exitCode = 1;
});
