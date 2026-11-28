# The optional local bank link

You do **not** need this for the demo. The one-screen demo uses fictional payments and works from any static page or `localhost`.

This file is only for the real, read-only bank connector. It needs an **approved TrueLayer business account**.

## Read this first

If TrueLayer shows:

```text
Contact sales to access Console
```

that is a product access gate, not a bug. TrueLayer’s production environment is for registered businesses and commercial entities. It is **not available for personal, hobbyist or non-commercial projects**, even if you only want to connect your own Lloyds account.

- Personal project? Stay on the demo.
- Approved business? Contact TrueLayer Sales using a business email.
- Sandbox? It is for testing with mock banks. Console sign-up may also be gated in some regions.

Source: [TrueLayer support: Can I get production access for a personal project?](https://support.truelayer.com/hc/en-us/articles/51026317780881-Can-I-get-production-access-for-a-personal-project-I-built-in-Sandbox)

## What the connector does

- Data API v3, hosted `authorization_flow`. The user chooses the bank on TrueLayer’s page.
- Read-only scopes: `accounts` and `transactions` only. No `info`, `balance`, `payments` or cancellation.
- Binds to `127.0.0.1:5174`, checks Host header, browser origin, and a session token on every API call.
- Verifies signed TrueLayer webhooks using ES512 and TrueLayer’s published JWKS.
- Keeps a local event queue at `connector/data/state.json` (gitignored, mode 600).
- Never sees the bank password, OTP, card number, sort code or full account number.

## Console checklist for approved accounts

1. Create an app and enable **Data API v3**. Do not enable Payments.
2. Copy the sandbox or production `Client ID` and `Client Secret`.
3. Allowlist this return URI:

   ```text
   http://localhost:5173/?subradar_return=1
   ```

4. Configure Data UI consent wording honestly: read-only transaction alerts, no money movement, local storage.
5. Webhook is optional. It needs a public HTTPS address forwarded to `/webhook/truelayer`. **Fetch latest** works without it.

## Run it

In PowerShell, from the project folder:

```powershell
$env:SUBRADAR_TL_MODE='sandbox'
$env:SUBRADAR_TL_CLIENT_ID='your-client-id'
$env:SUBRADAR_TL_CLIENT_SECRET='your-client-secret'
$env:SUBRADAR_RETURN_URI='http://localhost:5173/?subradar_return=1'
```

Terminal one:

```powershell
npm start
# http://localhost:5173
```

Terminal two, with the same variables:

```powershell
npm run connector
# http://127.0.0.1:5174
```

Click **See demo alerts** for the fictional version, or use the Connect form for an approved live link.

Never paste the client secret into chat or commit it.

## Environment variables

| Variable | Default | Purpose |
| --- | --- | --- |
| `SUBRADAR_TL_MODE` | `sandbox` | `sandbox` or `production`. Production needs TrueLayer approval. |
| `SUBRADAR_TL_CLIENT_ID` | — | TrueLayer app client ID. |
| `SUBRADAR_TL_CLIENT_SECRET` | — | TrueLayer app client secret. Never sent to the browser. |
| `SUBRADAR_TL_USER_ID` | generated | Optional stable TrueLayer user ID. |
| `SUBRADAR_RETURN_URI` | `http://localhost:5173/?subradar_return=1` | Must be allowlisted in Console. |
| `SUBRADAR_DATA_ACCESS_TYPE` | `recurring` | `recurring` or `one_time`. |
| `SUBRADAR_WEBHOOK_PATH` | `/webhook/truelayer` | Local path that receives signed TrueLayer webhooks. |
| `SUBRADAR_APP_ORIGINS` | localhost and 127.0.0.1:5173 | Browser origins allowed to call the connector. |
| `SUBRADAR_USER_IP` | — | Optional `Tl-User-IP` header to reduce bank rate limits. |
| `SUBRADAR_CONNECTOR_PORT` | `5174` | Local bind port. Binds only to `127.0.0.1`. |
| `SUBRADAR_CONNECTOR_STATE` | `connector/data/state.json` | Local queue file. Gitignored, mode 600. |
| `SUBRADAR_LIVE_LOOKBACK_DAYS` | `90` | Date range for transaction requests. |
| `SUBRADAR_LIVE_MAX_PAGES` | `1` | Maximum transaction pages to follow. More pages means more bank calls. |
| `SUBRADAR_REFRESH_COOLDOWN_MS` | `60000` | Minimum gap between refreshes. |
| `SUBRADAR_POLL_DELAY_MS` | `4000` | Poll interval for async requests. |
| `SUBRADAR_POLL_LIMIT` | `12` | Maximum polls before marking a request failed. |
| `SUBRADAR_EVENT_LIMIT` | `500` | Maximum queued charges kept locally. |
| `SUBRADAR_TEST_JWKS_URL` | — | Test-only extra JWKS URL. Do not use in production. |

## Limits to accept

- No generic “new transaction” push exists here. Webhooks only signal that a transactions request finished.
- A refresh fetches the first page of up to 500 settled transactions by default.
- Some banks apply regulatory limits on unattended calls. Keep the cooldown and 30-minute page check.
- Pending transactions may be outside the requested date range. Both pending and settled debits are normalised.
- The connector cannot run from a static public site.

## Test without real bank data

```powershell
npm test
npm run test:webhook
```

`test:webhook` uses a throwaway key and one fictional £10.99 charge. No credentials, bank call or real data is involved.
