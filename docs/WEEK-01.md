# Week 1 — Merchants, API keys and your first payment

**Goal by the end of the week:** a merchant can sign up, get a secret API key, and use it to create and read their own payments, with a duplicate-safe `POST /payments`. Every endpoint has integration tests, and CI runs them on every push.

**Time:** about 1 hour on weekdays, one longer weekend session. Each task is small on purpose: finish it, test it, commit it.

## Day 0 — Get the skeleton running (30 min)

- [ ] Follow "Running it locally" in the README until `npm test` shows 2 passing tests and `localhost:3000/health` returns `{"status":"ok"}`
- [ ] Read `src/app.ts`, `scripts/migrate.ts` and `test/health.test.ts`. Note anything you don't understand and ask.
- [ ] Create the empty repo on GitHub and push. Check that the **CI** tab goes green.

## Day 1 — Design before you code (45 min, no code)

Write `docs/design-week-01.md` with your answers. Short is fine.

- [ ] **Tables:** what columns do `merchants`, `api_keys` and `payments` need? Types, nullability, which ones are unique?
- [ ] **Money:** how will you store ₹499.50? (Hint: never as a float. Why?)
- [ ] **API keys:** if your database leaked tomorrow, what should an attacker *not* be able to do? So what do you store: the key, or something derived from it?
- [ ] **Payment statuses:** list them and draw the arrows between them (created → ...). Which moves are never allowed?

Send me the file before Day 2. I'll review it like a design review at work.

## Day 2 — Merchants and API keys

- [ ] Migration `002_merchants.sql`: `merchants` and `api_keys` tables
- [ ] `POST /v1/merchants` with `{ "name": "..." }` → creates the merchant and returns a key like `sk_test_<random>` **once**. Store only its SHA-256 hash.
- [ ] Validate the body with zod; return `400` with a clear error shape on bad input
- [ ] Tests: creates a merchant; rejects a missing name; the raw key is never stored in the database

## Day 3 — Authentication middleware

- [ ] Middleware that reads `Authorization: Bearer sk_test_...`, hashes it, looks it up, and attaches the merchant to the request
- [ ] `401` for a missing or unknown key, with the same error shape as Day 2
- [ ] Tests for both cases

## Day 4 — Payments

- [ ] Migration `003_payments.sql`
- [ ] `POST /v1/payments` with `{ "amount": 49950, "currency": "INR", "orderId": "order_123" }` → status `created`
- [ ] `GET /v1/payments/:id`, returning the payment **only if it belongs to the calling merchant** (`404` otherwise)
- [ ] Tests, including: merchant A cannot read merchant B's payment

## Day 5 — Clean-up

- [ ] One consistent error format everywhere: `{ "error": { "code", "message" } }`
- [ ] Move routes into `src/routes/`, keep `app.ts` small
- [ ] All tests green, typecheck clean, CI green

## Weekend — Idempotency keys (the big one)

The classic payments question: the merchant's server sends `POST /payments`, the network drops the response, and it retries. **Without protection, the customer is charged twice.**

- [ ] Read the system design lesson on idempotency (I'll set it up when you reach this point)
- [ ] Accept an `Idempotency-Key` header on `POST /v1/payments`
- [ ] Same key + same body → return the **original** response, create nothing new
- [ ] Same key + different body → `422`
- [ ] Two identical requests arriving **at the same time** must still create only one payment (hint: a unique constraint does the heavy lifting)
- [ ] Tests for all three, including the concurrent case (`Promise.all` of two requests)

## Rules for the week

- **Commit small and often**, with messages like `payments: add GET /v1/payments/:id`.
- **Test as you go**, not at the end.
- **Stuck for 30 minutes?** Ask, with what you tried. Getting unstuck quickly is a skill, not a weakness.
- **DSA trickle:** one easy problem a day, 20-minute timer, then stop.

## What's next (rest of Phase 1)

| Week | Focus |
| --- | --- |
| 2 | The bank simulator, payment state machine, double-entry ledger |
| 3 | Webhooks: outbox pattern, worker, retries with backoff, dead-letter queue, signatures |
| 4 | Refunds, rate limiting, reconciliation job, CI polish |
