# Lesson 02 — Your first real endpoint: `POST /v1/merchants`

**Goal for Day 2:** a merchant can sign up and receive an API key, with only the key's hash stored, and 6 tests proving it.

You already know Express from MERN work, so this lesson focuses on what's **new**: migrations, transactions, validation with zod, the `deps` pattern, and keeping tests isolated. Every snippet here has been run against your exact package versions.

**How to use it:** read a part, then **type** the code yourself (don't paste). Typing it is how you'll remember the patterns, and you'll reuse all of them on Days 3–4.

---

## Part 1 — The migration

Create `migrations/002_merchants.sql` with the `merchants` and `api_keys` tables from your reviewed design, plus the index on `api_keys.merchant_id`.

<details><summary>Check yours against this</summary>

```sql
CREATE TABLE merchants (
  id          uuid        PRIMARY KEY DEFAULT gen_random_uuid(),
  name        text        NOT NULL CHECK (length(name) BETWEEN 1 AND 200),
  created_at  timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE api_keys (
  id           uuid        PRIMARY KEY DEFAULT gen_random_uuid(),
  merchant_id  uuid        NOT NULL REFERENCES merchants(id),
  key_hash     text        NOT NULL UNIQUE,
  key_prefix   text        NOT NULL,
  created_at   timestamptz NOT NULL DEFAULT now(),
  revoked_at   timestamptz
);

CREATE INDEX api_keys_merchant_id_idx ON api_keys (merchant_id);
```
</details>

Apply it to **both** databases:

```bash
npm run migrate && npm run migrate -- --test
```

Check in Postico: the two new tables appear, and `schema_migrations` has a second row.

**Payments come on Day 4**, in their own migration (`003_payments.sql`). One migration per change keeps history readable.

---

## Part 2 — Generating and hashing keys

Create `src/lib/api-keys.ts`. This is lesson 01, Part 3, as code:

```ts
import { createHash, randomBytes } from "node:crypto";

export function hashApiKey(rawKey: string): string {
  return createHash("sha256").update(rawKey).digest("hex");
}

export function generateApiKey() {
  const raw = "sk_test_" + randomBytes(24).toString("hex");
  return { raw, hash: hashApiKey(raw), prefix: raw.slice(0, 12) };
}
```

- `randomBytes(24)` comes from the operating system's secure random source. Never use `Math.random()` for secrets: it's predictable.
- 24 random bytes become 48 hex characters, so the key is `sk_test_` + 48 characters.
- `hashApiKey` is exported separately because Day 3's authentication needs it alone.

---

## Part 3 — Transactions: both rows or neither

Creating a merchant means **two inserts**: the merchant, then its API key. Suppose the first succeeds and the second fails (a bug, a lost connection). You'd have a merchant with **no key**, who can never log in.

A **transaction** groups statements so they **all commit together or none of them do**:

```sql
BEGIN;
INSERT INTO merchants ...;
INSERT INTO api_keys ...;
COMMIT;        -- both are saved
-- or ROLLBACK, and neither is saved
```

With a connection pool there's one catch: all the statements must run on **the same connection**, because a transaction belongs to a connection. So you borrow one connection from the pool, run everything on it, and give it back. Add this helper to the end of `src/db.ts`:

```ts
// Runs `work` inside a transaction: everything commits together, or nothing does.
export async function withTransaction<T>(pool: pg.Pool, work: (client: pg.PoolClient) => Promise<T>): Promise<T> {
  const client = await pool.connect();      // borrow one connection
  try {
    await client.query("BEGIN");
    const result = await work(client);
    await client.query("COMMIT");
    return result;
  } catch (err) {
    await client.query("ROLLBACK");         // undo everything since BEGIN
    throw err;
  } finally {
    client.release();                       // ALWAYS give the connection back
  }
}
```

The `finally` matters. If you forget `release()`, every failed request leaks a connection. After 10 of them (the pool's size), the whole API hangs, waiting for a connection that never comes back.

You'll use this helper again for payments and the ledger, where "all or nothing" is even more important.

---

## Part 4 — Validating input with zod

Never trust a request body. zod describes the shape you expect and checks it:

```ts
import { z } from "zod";

const createMerchantBody = z.object({
  name: z.string().trim().min(1).max(200),
});

const parsed = createMerchantBody.safeParse(req.body);
if (!parsed.success) {
  // parsed.error.issues explains what was wrong
} else {
  parsed.data.name;   // typed as string, already trimmed
}
```

- `.trim()` runs **before** `.min(1)`, so `"   "` becomes `""` and is rejected.
- `safeParse` returns a result instead of throwing, so you decide the response.
- After the check, `parsed.data` is fully typed. TypeScript knows `name` is a string.

The database also has `CHECK (length(name) BETWEEN 1 AND 200)`. That's deliberate: zod gives the client a friendly `400`, and the `CHECK` is the safety net if some future code skips validation.

---

## Part 5 — The route, with the `deps` pattern

Routes go in `src/routes/`, one file per resource. Each file exports a function that **receives its dependencies** and returns a router. This is the same idea as `createApp(deps)`, and it's what lets tests run your real routes against the test database.

Create `src/routes/merchants.ts`:

```ts
import { Router } from "express";
import type pg from "pg";
import { z } from "zod";
import { withTransaction } from "../db.js";
import { generateApiKey } from "../lib/api-keys.js";

const createMerchantBody = z.object({
  name: z.string().trim().min(1).max(200),
});

export function merchantsRouter(deps: { db: pg.Pool }) {
  const router = Router();

  router.post("/", async (req, res) => {
    // 1. Validate
    const parsed = createMerchantBody.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({
        error: { code: "validation_error", message: "Invalid request body", details: parsed.error.issues },
      });
      return;
    }

    // 2. Create merchant + key together
    const key = generateApiKey();
    const merchant = await withTransaction(deps.db, async (client) => {
      const m = await client.query(
        "INSERT INTO merchants (name) VALUES ($1) RETURNING id, name, created_at",
        [parsed.data.name],
      );
      const row = m.rows[0];
      await client.query(
        "INSERT INTO api_keys (merchant_id, key_hash, key_prefix) VALUES ($1, $2, $3)",
        [row.id, key.hash, key.prefix],
      );
      return row;
    });

    // 3. Respond: the raw key is shown this once and never again
    res.status(201).json({
      merchant: { id: merchant.id, name: merchant.name, createdAt: merchant.created_at },
      apiKey: key.raw,
    });
  });

  return router;
}
```

Then mount it in `src/app.ts`, replacing the `TODO` comment:

```ts
import { merchantsRouter } from "./routes/merchants.js";
// ...
app.use("/v1/merchants", merchantsRouter(deps));
```

Things to notice:
- **`$1, $2, $3` placeholders, never string concatenation.** `pg` sends values separately from the SQL, so a name like `'; DROP TABLE merchants; --` is stored as a harmless string. This is how you prevent **SQL injection**.
- **`RETURNING`** gets the generated `id` and `created_at` back in the same query, with no second `SELECT`.
- **`201 Created`**, not 200, because a new resource was created.
- **snake_case in the database, camelCase in the API.** `created_at` becomes `createdAt` in the response. Convert at the edge, consistently.
- **The `.js` in imports** (`"../db.js"`) is required by Node's ES modules, even though the file is `.ts`. TypeScript understands it.
- **No try/catch around the route.** Express 5 automatically sends errors from `async` routes to your error handler in `app.ts`, which returns a clean 500. (Express 4 needed extra code for this.)

---

## Part 6 — Tests that don't interfere with each other

Tests share the `payflow_test` database. If one test creates a merchant, the next test might see it and fail for confusing reasons. The fix is to **empty the tables before every test**.

Add this to `test/helpers.ts`:

```ts
// Empties every table so each test starts from a clean database.
export async function resetDb() {
  await testDb.query("TRUNCATE merchants, api_keys RESTART IDENTITY CASCADE");
}
```

`TRUNCATE` empties tables instantly; `CASCADE` also empties tables that reference them. Each time you add a table, add it to this list.

Create `test/merchants.test.ts`. Here are the first two tests:

```ts
import request from "supertest";
import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { hashApiKey } from "../src/lib/api-keys.js";
import { app, resetDb, testDb } from "./helpers.js";

beforeEach(resetDb);
afterAll(async () => {
  await testDb.end();
});

describe("POST /v1/merchants", () => {
  it("creates a merchant and returns a new API key once", async () => {
    const res = await request(app).post("/v1/merchants").send({ name: "Chai Point" });

    expect(res.status).toBe(201);
    expect(res.body.merchant.name).toBe("Chai Point");
    expect(res.body.apiKey).toMatch(/^sk_test_[0-9a-f]{48}$/);
  });

  it("stores only the hash of the key, never the key itself", async () => {
    const res = await request(app).post("/v1/merchants").send({ name: "Chai Point" });
    const rawKey: string = res.body.apiKey;

    const { rows } = await testDb.query("SELECT key_hash, key_prefix FROM api_keys");
    expect(rows).toHaveLength(1);
    expect(rows[0].key_hash).toBe(hashApiKey(rawKey));
    expect(rows[0].key_prefix).toBe(rawKey.slice(0, 12));
  });
});
```

The second test checks the **database**, not just the response. That's what proves the security property: an attacker reading the table finds only the hash.

**Now write these tests yourself**, following the same pattern:

- [ ] A missing `name` returns `400` with `error.code` equal to `"validation_error"`
- [ ] A name of only spaces (`"   "`) returns `400`
- [ ] A 201-character name returns `400` (hint: `"a".repeat(201)`)
- [ ] Two merchants get **different** API keys

Run them:

```bash
npm test
npm run typecheck
```

You should see the 2 health tests plus your merchant tests, all passing.

---

## Part 7 — Try it by hand

```bash
npm run dev
```

In a second terminal:

```bash
curl -s -X POST localhost:3000/v1/merchants -H "Content-Type: application/json" -d '{"name":"Chai Point"}'
```

Then open `api_keys` in Postico. You'll see the hash and the prefix, and the raw key appears nowhere. That's the lesson 01 design, working.

---

## Done when

- [ ] `002_merchants.sql` applied to both databases
- [ ] `POST /v1/merchants` works with curl
- [ ] 6+ tests pass and the type check is clean
- [ ] Committed and pushed, and CI is green on GitHub

Commit message suggestion: `merchants: POST /v1/merchants with hashed API keys`

**Tomorrow (Day 3):** authentication middleware, which reads the key from the `Authorization` header, hashes it, finds the merchant and rejects everything else with `401`.
