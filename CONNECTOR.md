# Optional UK live connector

The published app is still a static, CSV-only PWA. This connector is an **opt-in local add-on** for UK bank links. It is not used by the public demo.

It uses TrueLayer Data API v3 with **read-only `accounts` and `transactions` scopes**. There are no payment scopes, no credentials in the browser, no cloud database and no automatic cancellation.

---

## What it does

1. Creates a Data v3 connection through TrueLayer's hosted UK bank flow.
2. Receives signed webhooks (optional) or fetches transactions when you click **Fetch recent charges**.
3. Normalises debits into the same shape as CSV imports.
4. Holds them in a small local queue at `connector/data/state.json` until you import them into SubRadar.
5. Lets you disconnect the local state at any time.

The browser only talks to `127.0.0.1:5174`. It never receives the TrueLayer client secret.

---

## Cost and consent

- **Sandbox is free** and uses mock banks. Start there.
- **Production may charge provider fees.** TrueLayer is a paid provider for live bank data in many setups. Check your plan before connecting a real account. This project adds no fee of its own.
- The connector requests only `accounts` and `transactions`. It does **not** request `info`, `balance`, `payments` or any cancellation permission.
- TrueLayer handles the bank sign-in on its own hosted page. SubRadar never sees your bank password or card details.
- Consent lasts as long as the bank/TrueLayer allows. Reconnect when it expires. To revoke, use your bank's connected-apps screen. **“Disconnect locally” only clears this machine** — it does not revoke bank consent.

---

## TrueLayer Console setup

1. Create an app in TrueLayer Console and enable **Data API v3**.
2. Copy the sandbox `Client ID` and `Client Secret`. Use production values only after reviewing fees.
3. Add this return URI to the app's allowlist:

   ```text
   http://localhost:5173/?subradar_return=1
   ```

4. Optional: add a public HTTPS webhook URI that forwards to the local connector, for example:

   ```text
   https://your-tunnel.example/webhook/truelayer
   ```

   The path must match `SUBRADAR_WEBHOOK_PATH` (default `/webhook/truelayer`). A tunnel is optional: **Fetch recent charges** works without one.
5. In Console, configure the Data consent text so it names SubRadar honestly as a read-only subscription tracker.

---

## Run it

From the project folder, set the environment in PowerShell:

```powershell
$env:SUBRADAR_TL_MODE='sandbox'
$env:SUBRADAR_TL_CLIENT_ID='your-sandbox-client-id'
$env:SUBRADAR_TL_CLIENT_SECRET='your-sandbox-client-secret'
$env:SUBRADAR_RETURN_URI='http://localhost:5173/?subradar_return=1'
```

In one terminal:

```powershell
npm start
# http://localhost:5173
```

In another terminal, with the same environment variables:

```powershell
npm run connector
# http://127.0.0.1:5174
```

Then open **UK live** in SubRadar, enter your name and email, and click **Start UK connection**. TrueLayer opens in a new tab. After consent, you return to the app and the local connection is confirmed.

---

## Environment variables

| Variable | Default | Purpose |
| --- | --- | --- |
| `SUBRADAR_TL_MODE` | `sandbox` | `sandbox` or `production`. Production may cost money. |
| `SUBRADAR_TL_CLIENT_ID` | — | TrueLayer app client ID. |
| `SUBRADAR_TL_CLIENT_SECRET` | — | TrueLayer app client secret. Never sent to the browser. |
| `SUBRADAR_TL_USER_ID` | generated | Optional stable TrueLayer user ID. |
| `SUBRADAR_RETURN_URI` | `http://localhost:5173/?subradar_return=1` | Must be allowlisted in Console. |
| `SUBRADAR_WEBHOOK_PATH` | `/webhook/truelayer` | Local path that receives signed TrueLayer webhooks. |
| `SUBRADAR_APP_ORIGINS` | localhost/127.0.0.1:5173 plus the hosted demo | Browser origins allowed to call the connector. |
| `SUBRADAR_USER_IP` | — | Optional `Tl-User-IP` header to reduce UK bank rate limits. |
| `SUBRADAR_CONNECTOR_PORT` | `5174` | Local bind port. Binds only to `127.0.0.1`. |
| `SUBRADAR_CONNECTOR_STATE` | `connector/data/state.json` | Local queue file. Gitignored. |
| `SUBRADAR_LIVE_LOOKBACK_DAYS` | `90` | Date range for manual transaction requests. |
| `SUBRADAR_LIVE_MAX_PAGES` | `1` | Maximum transaction pages to follow. More pages means more bank calls. |
| `SUBRADAR_REFRESH_COOLDOWN_MS` | `60000` | Minimum gap between manual refreshes. |
| `SUBRADAR_POLL_DELAY_MS` | `4000` | Poll interval for async requests. |
| `SUBRADAR_POLL_LIMIT` | `12` | Maximum polls before marking a request failed. |
| `SUBRADAR_EVENT_LIMIT` | `500` | Maximum queued charges kept locally. |
| `SUBRADAR_TEST_JWKS_URL` | — | Test-only extra JWKS URL. Do not use in production. |

Never commit real credentials or a real `state.json`. Both are ignored by Git.

---

## Webhook security

TrueLayer webhooks are accepted only if the **raw body**, request path, headers and `Tl-Signature` pass ES512 verification using TrueLayer's published JWKS. The connector:

- checks the `jku` is an exact allowed TrueLayer URL;
- refetches JWKS once before rejecting a bad signature;
- uses the exact raw body bytes, with no JSON reserialisation;
- uses the configured webhook path when reconstructing the signed payload;
- requires a local session token for every browser API call;
- rejects non-local `Host` headers and unknown browser origins.

There is no shared webhook secret to leak.

---

## Limitations you should accept

- There is no generic “new debit happened” push from TrueLayer. Webhooks signal that a **transactions request** finished. Near-instant detection needs a scheduler that creates requests; this app deliberately does not run one unattended.
- Manual refresh fetches the first page of up to 500 settled transactions by default. Increase `SUBRADAR_LIVE_MAX_PAGES` only if you accept more bank calls.
- Some banks apply regulatory limits (often a handful of unattended calls per day). The refresh cooldown and manual-only design keep this small.
- Pending transactions may be returned outside the requested date range. Both pending and settled debits are normalised; the raw status is kept in the queue.
- The local queue contains minimal charge metadata. Protect your device and use the app lock after import.
- The hosted GitHub Pages demo cannot fetch a connector that is not running on the same machine.

---

## Test without real bank data

```powershell
npm test
npm run test:webhook
```

`test:webhook` generates a throwaway ES512 key, starts a local JWKS endpoint, signs a mock TrueLayer webhook, verifies it, and queues one fictional £10.99 charge. No credentials, network bank call or real data is involved.

To inspect a live run safely, start in sandbox first. Mock-bank charges are fictional.
