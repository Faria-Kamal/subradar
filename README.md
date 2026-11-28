# SubRadar

One screen. See a working payment-alert demo instantly, or — if you have an approved TrueLayer business account — connect a real read-only bank link locally.

- 💳 every new outgoing payment
- 🔁 a charge that looks recurring
- 🎁 a trial that became a paid plan
- ⏰ a renewal within 7 days

No bank password here. No card numbers. No payment permission. No cancellations. No cloud, no account, no analytics. Charges stay in the browser.

## Try the demo in 10 seconds

Locally:

```powershell
npm start
# http://localhost:5173
```

Click **See demo alerts**. If these files are hosted as a static page, the demo loads automatically there. This repo’s portfolio card links to the code only, not to a hosted demo.

You get eight fictional Lloyds-style charges and all four alert types. Press **Add a new payment** to watch a new alert swing in as a falling monkey. Turn on notifications if you want a phone notification too.

Everything in demo mode is fictional. Nothing is sent anywhere.

## The honest truth about a real bank connection

I wanted this to connect to my own Lloyds account as a personal project. TrueLayer does not allow that.

Their current policy is:

> Production/live access is only for registered businesses and commercial entities that meet onboarding and compliance requirements. It is not available for personal, hobbyist, or non-commercial projects — even if you only connect your own account.

Source: [TrueLayer support: Can I get production access for a personal project?](https://support.truelayer.com/hc/en-us/articles/51026317780881-Can-I-get-production-access-for-a-personal-project-I-built-in-Sandbox)

So:

- **Demo mode** is the portfolio-friendly version. It works everywhere, free.
- **Sandbox** is for testing with mock banks. Console access may be gated.
- **Real Lloyds** needs an approved TrueLayer production account, a signed commercial agreement, and probably fees.

The connector code is still here because it is the interesting engineering part: read-only scopes, hosted consent, signed webhooks, local-only storage. For personal use, keep it as a demo.

## Local setup for approved accounts only

See [CONNECTOR.md](./CONNECTOR.md). You need:

1. An approved TrueLayer app with Data API v3.
2. Sandbox or production Client ID and secret.
3. Return URI allowlisted:

   ```text
   http://localhost:5173/?subradar_return=1
   ```

4. Two terminals:

   ```powershell
   npm start
   npm run connector
   ```

Open `http://localhost:5173`, enter your name and email for the secure page, then choose the bank on TrueLayer’s hosted page. SubRadar never sees your bank password, OTP, card number, sort code or full account number.

## Phone alerts

Add the page to your Home Screen and tap **Turn on alerts**. iOS only allows web notifications from an installed PWA. Demo mode works on a phone because it needs no bank connector.

## What I left out, on purpose

| Left out | Why |
| --- | --- |
| Bank login on this page | A site asking for your bank password is a phishing pattern. Sign-in belongs on the bank’s own secure page. |
| Payment or cancellation scope | This is read-only. It cannot move money or cancel a subscription. |
| Cloud storage or account | Nothing to breach, nothing to pay for. |
| CSV import, dashboards, calendar files, encrypted lock | You asked for one job: connect, read, alert. The app does only that now. |
| Nonstop background checking | A static page cannot watch a bank while closed. The connector checks while the page is open. Your bank’s own alerts are better for every purchase. |

## Tests

```powershell
npm test
npm run test:webhook
```

Both use fictional data and no real bank credentials.
