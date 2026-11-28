# LinkedIn post

I kept finding subscriptions I had forgotten about.

Not big ones. Small recurring charges that had quietly turned from a free trial into £2.99 a month, an annual debit I no longer remembered signing up for, a merchant name on a statement that didn't match the service I actually use.

So I built SubRadar for myself.

It reads a bank statement CSV, groups repeated charges by merchant and amount, works out the billing cadence, and flags the ones I haven't confirmed. It predicts the next charge and exports a calendar file that reminds me 7, 3 and 1 day before it happens.

I set two rules: it must cost nothing, and it must not make me nervous about my bank data.

- the core app has no server, database or account
- no bank login, card details or payment permissions in that core flow
- no automatic cancellation — I stay in control
- everything stays in the browser, with an optional encrypted lock

I later added an opt-in local link for my Lloyds account. It uses read-only account and transaction scopes, never sees my bank password, and holds new spending locally until I add it to the radar. The hosted demo stays CSV-only.

The detection is rules, not machine learning. The app only knows what I import or connect, and the interface says that plainly. That limitation shaped the design more than any feature did.

I wrote it in plain HTML, CSS and JavaScript, with a small detection module I can unit-test with Node and a service worker so it installs on my phone like an app.

Code: https://github.com/Faria-Kamal/subradar
Demo (fictional data): https://faria-kamal.github.io/subradar/

If you have ever found a charge you couldn't place, you'll know why this was worth a weekend.
