# PayFlow

A mini payment gateway, built to learn production backend engineering end to end.

Merchants call PayFlow's API to collect payments. PayFlow sends each payment to a **simulated UPI/bank provider** (with realistic delays, timeouts and failures), tracks every rupee in a **double-entry ledger**, notifies the merchant with **signed webhooks**, supports **refunds**, and reconciles nightly against the provider's report.

## What this project demonstrates

| Area | How |
| --- | --- |
| Correctness with money | Amounts in integer paise, idempotency keys, a payment state machine, a double-entry ledger |
| Reliability | Outbox pattern, webhook retries with exponential backoff and jitter, dead-letter queue, timeouts and a circuit breaker around the provider |
| Protecting the system | Per-merchant rate limiting (token bucket in Redis) |
| Scale | Stateless API behind a load balancer, caching, read replicas, load-tested with k6 |
| Operations | Infrastructure as code on AWS, CI/CD, alarms, tracing |
| AI | A merchant support assistant using tool calls, RAG over the API docs, and an eval suite |

## Running it locally

Requires Node 22+ and Docker.

```bash
cp .env.example .env
npm install
npm run db:up          # Postgres + Redis in Docker
npm run migrate        # dev database
npm run migrate -- --test   # test database
npm test
npm run dev            # http://localhost:3000/health
```

## Project layout

```
src/
  app.ts        Express app: routes and error handling (createApp takes its dependencies)
  server.ts     Starts the HTTP server
  config.ts     Environment variables
  db.ts         Postgres connection pool
migrations/     SQL migrations, applied in order by scripts/migrate.ts
test/           Integration tests (Vitest + Supertest) against the payflow_test database
docs/           Weekly plans and design notes
```

## Roadmap

| Phase | Status |
| --- | --- |
| 1. Core gateway: merchants, payments, idempotency, simulator, ledger, refunds, rate limiting, webhooks | In progress |
| 2. Ship to AWS: IaC, ECS, RDS, CI/CD, alarms, load and chaos tests | |
| 3. AI support assistant | |
| 4. Performance and polish | |
