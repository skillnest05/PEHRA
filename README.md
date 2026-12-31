# Pehra (पहरा)

A guard that checks every AutoPay and card subscription before the money leaves. Built by Team SKILLNEST for Showdownn 2.0 (GLUG, NIT Durgapur), Track 1, Problem 2: real-time recurring-mandate and subscription-trap firewall.

![The customer's phone has stopped a ₹1,999 charge, and the merchant's screen shows it was declined](docs/screenshot.png)

This is a working demo bank with a guard on every AutoPay. The customer has a phone app, the merchant has a screen to send charges, and a small bank server sits between them. The money, the merchants and the card are simulated. No bank or UPI app is connected.

## Open it

**Online:** https://pehra-omega.vercel.app. Each visitor gets their own demo bank, saved only in their browser.

**As a file:** download `pehra-prototype.html` and open it in any browser. Nothing to install. The same bank runs inside the page and saves in that browser. Fonts come from Google Fonts; without internet a basic font is used.

**With the server:** needs Node 22.5 or newer, and no other packages. Double-click `start-pehra.bat`, or run `node server.js` and open http://localhost:4100. Everything is saved in `pehra.db`.

**On a real phone:** run `node server.js --lan`. It prints a private link for a phone on the same Wi-Fi. Windows may ask to allow it through the firewall.

## Try this

1. Enter a name and a made-up 4-digit PIN.
2. Press **Next alert**. A ₹99 trial tries to take ₹1,999 and is stopped.
3. Keep pressing it: a price rise, an EMI that needs the PIN, a stolen card number, a 3 am retry after salary, a very high electricity bill.
4. On the phone press **Add**, pick Study Notes AI, and save it. Then press **Next alert** again.
5. On the right, choose any AutoPay and any amount, and try to take the money yourself.
6. **Bank messages** shows each call and reply. **One-year test** runs the checks on 500 made-up people.

## Calls another app can make

These need the server running on your computer. The online version has no server.

    POST /api/v1/notices   { "ref": "AP102", "amount": 799 }
    POST /api/v1/charges   { "ref": "AP102", "amount": 799 }

`ref` is the AutoPay's reference, shown under Bank messages. Replies: 200 paid or noted, 202 waiting for the customer, 402 not enough balance, 403 declined with a reason code. This demo does not check who the merchant is; a real one must.

## Tests

- `node --test tests/bank.test.js`: 15 tests of the bank, PIN, clock, merchant calls and server.
- `node tests/engine.test.js`: 39 hand-written payments, 10 practice offers and the practice year.
- `node tests/engine.test.js --held-out`: a harder year and 10 new offers, kept aside until version 2 was finished.

The first held-out result is in `tests/heldout-version-2.txt`. After it, the reader was widened to understand "3 days at ₹5, then ₹149", it now declines Hindi, and some wording changed. The payment results are the same as in that first run. Year 4242 has now been seen, so a changed engine needs a new year number. `heldout-version-1.txt` is an older version on an easier year; do not quote it for this one.

## Files

| Place | What it holds |
|---|---|
| `core/engine.js` | The nine checks and the decision |
| `core/terms.js` | Reads the price and trial from an offer's text |
| `core/bank.js` | Accounts, AutoPays, PIN, clock and merchant calls |
| `server.js` | Web server, saving, and live updates to open screens |
| `web/` | `phone.js` is the customer's app, `desk.js` the merchant's screen |
| `tests/` | Tests, the one-year simulator and the comparison with simpler methods |
| `build.js` | `node build.js` rebuilds `pehra-prototype.html` after a change |
| `vercel.json` | Tells Vercel to build and serve the single page |
