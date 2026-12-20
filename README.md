# Bisbisi Repairs

Find a phone or laptop part by exact model, see which branch has it, and pay by M-Pesa. Or book a laptop repair and approve the price before work starts. A shop side and a staff side.

**Live demo:** https://bisbisi-repairs.fofo-labs.workers.dev

![The home page: an opened phone with its parts named](client/public/og.jpg)

The name comes from *bisibisi*, Swahili for screwdriver. The shop, prices, stock and fitment are made up, and payments are simulated.

## The problem

A technician with an opened phone needs three answers: which part fits this exact model, which branch has it, and did the payment go through. One screen can fit two models, and M-Pesa tells you the result later, sometimes twice, sometimes not at all.

A customer with a broken laptop needs a fourth: what the repair will cost, before anyone starts. So a repair goes in this order:

1. The customer books it.
2. Staff look at the laptop and send a price for part and labour. That price is frozen.
3. The customer approves or declines.
4. Staff fit the part, and only then does it leave stock.
5. The customer pays once the laptop is fixed, then collects it.

## What is worth reading

| Question | Where |
| --- | --- |
| How does "sumsang a05 skrini" find the Galaxy A05 screen, without an A15 ever matching an A14? | [server/src/search/engine.js](server/src/search/engine.js) |
| Two people pay for the last screen at the same moment. What happens? | `settleOrder` in [server/src/services/orders.js](server/src/services/orders.js) |
| What if the payment result arrives twice, late, or for the wrong amount? | `handleCallback` in [server/src/services/payments.js](server/src/services/payments.js), and [server/test/orders.test.js](server/test/orders.test.js) |
| What stops a repair starting before the customer agrees, or the price changing after? | [server/src/services/repairs.js](server/src/services/repairs.js) |
| Anyone can open the staff side. How are visitors kept private from each other? | `hideCustomer` in [server/src/services/demo.js](server/src/services/demo.js) |
| How does the whole shop fit in one Cloudflare object? | [server/src/worker.js](server/src/worker.js) and [server/src/db.js](server/src/db.js) |

Rules the code keeps:

- Money is whole shillings. Part prices and totals come from the database, never from the browser.
- Stock for an order leaves the shelf when the money arrives. Every change writes a `stock_movements` row in the same transaction.
- A payment is settled once. Anything unusual is flagged for staff, not dropped.
- No network call happens inside a database transaction.
- Branch staff are limited to their branch by the API, not only by the screen.

## Why one Durable Object

One Cloudflare Worker serves the pages and passes `/api` to one Durable Object, which holds the app and its SQLite database. Code and data are in the same place, so a query is a local call. The object runs one thread and transactions are synchronous, so nothing else can run halfway through a sale.

The limit is that same thread. It suits one shop, not a big marketplace.

## Run it

Use Node 24 or newer, as CI does (24). The server's stated minimum is 22.13. There is no database to install and no `.env` to write.

```bash
cd client && npm install && npm run build    # the Worker serves this build
cd ../server && npm install && npm run dev   # http://localhost:8787
```

To edit the client with live reload, keep the server running and run `npm run dev` in `client` too. It opens on http://localhost:5173 and sends `/api` to port 8787.

Staff side: `/staff`, then choose an account. The logins are public and open demo data only.

## Tests

```bash
cd server && npm test
```

They cover search, payments, stock, repairs, branch access and the nightly reset. They run the real API on an in-memory SQLite, not inside a Durable Object. [CI](.github/workflows/test.yml) runs them and builds the client on every push and pull request.

## Payment modes

Set in [server/wrangler.jsonc](server/wrangler.jsonc), which also lists the keys each mode needs.

| `MPESA_MODE` | What happens |
| --- | --- |
| `mock` (default) | The page shows the M-Pesa prompt and you choose the result. The answer goes through the same handler as a real one. |
| `sandbox` | A real request to Safaricom's Daraja sandbox. Needs keys and a public callback address. |

`SMS_MODE` is separate: `mock` only writes texts to the `sms_log` table, `sandbox` also sends them through Africa's Talking.

## Host it

It fits Cloudflare's free plan.

```bash
cd server
npx wrangler login   # once
npm run deploy       # builds the client, then deploys
```

The first start creates the tables and fills them with sample data. A new version with different tables or sample data empties the shop and fills it again. Other new versions leave the data alone. The data also resets every night at 03:00 Nairobi time.

## Photos

Cropped from pictures on Wikimedia Commons. Each one is credited on the About page and in [client/src/photos.js](client/src/photos.js). Most are CC BY-SA, so the cropped versions carry the same licence.

## Limits

- Refunds are made in M-Pesa by hand.
- The sandbox M-Pesa and SMS paths need your own keys and are not covered by the tests.
- This is a public demo in both payment modes: the staff logins are published, customer details are masked, delivery towns are not kept, and the data is cleared nightly. A real shop would need private logins and none of that.
- To stay inside the free plan's daily writes, the whole shop takes up to 800 new orders and repairs a day. The limit is counted in memory, so it starts again if Cloudflare restarts the object.
