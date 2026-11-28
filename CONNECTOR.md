# The local Lloyds link (one-time setup)

SubRadar is a local app now. There is no hosted demo and no server of mine. This file is the only setup you ever need to read.

The connector uses TrueLayer Data API v3 with **read-only `accounts` and `transactions` scopes**. No payment scope, no credentials in the browser, no cloud database, no cancellation.

## What you do afterwards

1. Open `http://localhost:5173`.
2. Enter your name and email, click **Connect Lloyds**.
3. Choose Lloyds on TrueLayer’s hosted page and sign in there.
4. Come back. The app fetches your recent outgoing payments and alerts you.

That is the whole day-to-day flow. You do not need to know anything about webhooks or APIs.

## What happens in the background

- The browser asks the local connector at `127.0.0.1:5174` to create a connection.
- TrueLayer shows the secure bank page. SubRadar never sees your bank password or card details.
- The connector fetches up to 90 days of transactions and keeps only debits: date, merchant, amount, currency and an internal ID.
- The page checks for new charges on open, every 30 minutes while open, and when you press **Fetch latest**.
- Each alert drops into the page as a swinging monkey. With notification permission, your phone gets a notification too.
- **Remove from this device** clears the link and local charges. It does not revoke consent at Lloyds — use your Lloyds app for that.

## Cost and consent

- **Sandbox is free** and uses mock banks. Start there.
- **Production may charge provider fees.** Check your TrueLayer plan before connecting a real account. This project adds no fee.
- The connector requests only `accounts` and `transactions`. It never requests `info`, `balance`, `payments` or any cancellation permission.
- Consent lasts as long as Lloyds and TrueLayer allow. Reconnect when it expires.
- There is no instant push for every purchase. TrueLayer has no generic “new debit happened” webhook. Your bank’s own alerts are better for that.

## TrueLayer Console setup

1. Create an app and enable **Data API v3**.
2. Copy the sandbox `Client ID` and `Client Secret`. Use production values only after reviewing fees.
3. Allowlist this return URI:

   ```text
   http://localhost:5173/?subradar_return=1
   ```

4. Optional: add a public HTTPS webhook URI that forwards to the local connector, for example `https://your-tunnel.example/webhook/truelayer`. The path must match `SUBRADAR_WEBHOOK_PATH` (default `/webhook/truelayer`). A tunnel is optional — **Fetch latest** works without one.
5. In Console, write consent text that names SubRadar honestly as a read-only subscription tracker.

## Run it

In PowerShell, from the project folder:

```powershell
$env:SUBRADAR_TL_MODE='sandbox'
$env:SUBRADAR_TL_CLIENT_ID='your-sandbox-client-id'
$env:SUBRADAR_TL_CLIENT_SECRET='your-sandbox-client-secret'
$env:SUBRADAR_RETURN_URI='http://localhost:5173/?subradar_return=1'
```

Terminal one:

```powershell
npm start
# http://localhost:5173
```

Terminal two, with the same environment variables:

```powershell
npm run connector
# http://127.0.0.1:5174
```

Never paste the client secret into chat or commit it.

## Environment variables

| Variable | Default | Purpose |
| --- | --- | --- |
| `SUBRADAR_TL_MODE` | `sandbox` | `sandbox` or `production`. Production may cost money. |
| `SUBRADAR_TL_CLIENT_ID` | — | TrueLayer app client ID. |
| `SUBRADAR_TL_CLIENT_SECRET` | — | TrueLayer app client secret. Never sent to the browser. |
| `SUBRADAR_TL_USER_ID` | generated | Optional stable TrueLayer user ID. |
| `SUBRADAR_RETURN_URI` | `http://localhost:5173/?subradar_return=1` | Must be allowlisted in Console. |
| `SUBRADAR_DATA_ACCESS_TYPE` | `recurring` | `recurring` or `one_time`. |
| `SUBRADAR_WEBHOOK_PATH` | `/webhook/truelayer` | Local path that receives signed TrueLayer webhooks. |
| `SUBRADAR_APP_ORIGINS` | localhost and 127.0.0.1:5173 | Browser origins allowed to call the connector. |
| `SUBRADAR_USER_IP` | — | Optional `Tl-User-IP` header to reduce UK bank rate limits. |
| `SUBRADAR_CONNECTOR_PORT` | `5174` | Local bind port. Binds only to `127.0.0.1`. |
| `SUBRADAR_CONNECTOR_STATE` | `connector/data/state.json` | Local queue file. Gitignored, mode 600. |
| `SUBRADAR_LIVE_LOOKBACK_DAYS` | `90` | Date range for transaction requests. |
| `SUBRADAR_LIVE_MAX_PAGES` | `1` | Maximum transaction pages to follow. More pages means more bank calls. |
| `SUBRADAR_REFRESH_COOLDOWN_MS` | `60000` | Minimum gap between refreshes. |
| `SUBRADAR_POLL_DELAY_MS` | `4000` | Poll interval for async requests. |
| `SUBRADAR_POLL_LIMIT` | `12` | Maximum polls before marking a request failed. |
| `SUBRADAR_EVENT_LIMIT` | `500` | Maximum queued charges kept locally. |
| `SUBRADAR_TEST_JWKS_URL` | — | Test-only extra JWKS URL. Do not use in production. |

## Webhook security

TrueLayer webhooks are accepted only if the **raw body**, request path, headers and `Tl-Signature` pass ES512 verification using TrueLayer’s published JWKS. The connector:

- checks the `jku` is an exact allowed TrueLayer URL;
- refetches JWKS once before rejecting a bad signature;
- uses the exact raw body bytes, with no JSON reserialisation;
- uses the configured webhook path when reconstructing the signed payload;
- requires a local session token for every browser API call;
- rejects non-local `Host` headers and unknown browser origins.

There is no shared webhook secret to leak. Webhooks are optional anyway.

## Limits to accept

- No generic “new transaction” push exists here. Webhooks only signal that a **transactions request** finished.
- A refresh fetches the first page of up to 500 settled transactions by default. Increase `SUBRADAR_LIVE_MAX_PAGES` only if you accept more bank calls.
- Some banks apply regulatory limits on unattended calls. The cooldown and 30-minute page check keep this small.
- Pending transactions may be returned outside the requested date range. Both pending and settled debits are normalised.
- The connector cannot run from GitHub Pages. A public HTTPS page also cannot call an HTTP local address.

## Test without real bank data

```powershell
npm test
npm run test:webhook
```

`test:webhook` generates a throwaway ES512 key, starts a local JWKS endpoint, signs a mock TrueLayer webhook, verifies it, and queues one fictional £10.99 charge. No credentials, bank call or real data is involved.
