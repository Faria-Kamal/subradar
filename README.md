# SubRadar

One screen. Connect Lloyds once, then SubRadar reads your recent outgoing payments and tells you what matters.

- 💳 **every new Lloyds debit**
- 🔁 **a charge that looks recurring**
- 🎁 **a trial that became a paid plan**
- ⏰ **a renewal within 7 days**

No bank password here. No card numbers. No payment permission. No cancellations. No cloud, no account, no analytics. Charges stay in this browser.

## How it works

You click **Connect Lloyds** and sign in on Lloyds’ own secure page. SubRadar never sees your password or account number. A small local connector asks TrueLayer for read-only account and transaction data, keeps the charges on your machine, and sends only what is needed to this page.

The page checks for new charges when you open it, every 30 minutes while it is open, and whenever you press **Fetch latest**. Each new alert drops in as a little swinging monkey. If you allow notifications, your phone gets a notification too.

## Run it on your computer

This app is local by design. There is no hosted demo — the bank link cannot run from a public website.

1. Do the one-time TrueLayer setup in [CONNECTOR.md](./CONNECTOR.md). Use sandbox first; it is free.
2. In one terminal: `npm start` → `http://localhost:5173`
3. In another terminal: `npm run connector` → `http://127.0.0.1:5174`
4. Open `http://localhost:5173`, enter your name and email for the secure page, and click **Connect Lloyds**.
5. Choose Lloyds on the secure page, sign in there, and come back. That is the last setup step.

Afterwards you only open `http://localhost:5173`.

## Phone alerts

Open the page in Chrome on Android or Safari on iOS and use **Add to Home Screen**. Tap **Turn on alerts** once. iOS only allows web notifications from an app added to the home screen.

## What I left out, on purpose

| Left out | Why |
| --- | --- |
| Bank login on this page | A site asking for your bank password is a phishing pattern. Sign-in belongs on Lloyds’ page. |
| Payment or cancellation scope | This is read-only. It cannot move money or cancel a subscription. |
| Cloud storage or account | Nothing to breach, nothing to pay for. |
| CSV import, dashboards, calendar files, encrypted lock | You asked for one job: connect, read, alert. The app does only that now. |
| Nonstop background checking | A static page cannot watch a bank while closed. The connector checks while the page is open; your bank’s own alerts are better for every purchase. |

## Costs and limits

- Sandbox is free. A real Lloyds connection may have TrueLayer/provider fees — check your plan before connecting.
- Only outgoing payments are used; incoming money is ignored.
- **Remove from this device** clears the local link and local charges. It does not revoke consent at Lloyds; do that in your Lloyds app.
- Detection is plain rules, not a trained model. It is a radar, not a guarantee — check your statement too.

See [PRIVACY.md](./PRIVACY.md) for exactly what is stored.

## Tests

```powershell
npm test
npm run test:webhook
```

Both use fictional data and no real bank credentials.
