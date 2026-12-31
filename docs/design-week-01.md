# Design — Week 1: merchants, API keys, payments

Read `docs/lessons/01-tables-money-keys-states.md` first. Everything below is covered there. Fill in the blanks (`____` and the empty SQL blocks), save, and send it for review.

## 1. Tables

### merchants (done for you, from the lesson)

```sql
CREATE TABLE merchants (
  id          uuid        PRIMARY KEY DEFAULT gen_random_uuid(),
  name        text        NOT NULL CHECK (length(name) BETWEEN 1 AND 200),
  created_at  timestamptz NOT NULL DEFAULT now()
);
```

### api_keys (your turn: use lesson Part 3.6)

Columns to include: `id`, `merchant_id`, `key_hash`, `key_prefix`, `created_at`, `revoked_at`.

For each one, decide: type? `NOT NULL` or nullable? `UNIQUE`? a `REFERENCES` (foreign key)?

```sql
CREATE TABLE api_keys (
   id          uuid        PRIMARY KEY DEFAULT gen_random_uuid(),
   merchant_id uuid        NOT NULL REFERENCES merchants(id),
  key_hash     text        NOT NULL UNIQUE,
  key_prefix   text        NOT NULL,
  created_at   timestamptz NOT NULL DEFAULT now(),
  revoked_at   timestamptz                      -- nullable: no NOT NULL means NULL is allowed

CREATE INDEX api_keys_merchant_id_idx ON api_keys (merchant_id);
);
```

### payments (your turn: use lesson Parts 2 and 4.5)

Columns to include: `id`, `merchant_id`, `amount`, `currency`, `order_id`, `status`, `created_at`, `updated_at`.

Remember: amount in paise as `bigint` with a `CHECK`, and the `CHECK` listing the allowed statuses.

```sql
CREATE TABLE payments (
 id          uuid        PRIMARY KEY DEFAULT gen_random_uuid(),
   merchant_id uuid        NOT NULL REFERENCES merchants(id),
   amount bigint        NOT NULL CHECK amount>0,
   order_id text         unique NOT NULL
   currency text NOT NULL DEFAULT 'INR'
   status text         NOT NULL DEFAULT 'created'
                           CHECK (status IN ('created', 'pending', 'succeeded', 'failed')),
   created_at timestamptz         NOT NULL DEFAULT now(),
   updated_at timestamptz         NOT NULL DEFAULT now(),

   CREATE INDEX payments_merchant_created_idx ON payments (merchant_id, created_at DESC);
CREATE INDEX payments_merchant_order_idx   ON payments (merchant_id, order_id);
);
```

## 2. Check your understanding (one or two lines each)

1. How is ₹1,250.75 stored in `payments.amount`? ___125075
2. Why not store it as `1250.75`? ____ Because in sql and javascript floating points number aren't exactly the amount and small decimal values may pile up to become real amounts
3. What exactly does the `api_keys` table store about the key, and why not the key itself? ____ it stores hash, every request comes with the actual api_keys and they are hashed and checked againts the db, security reasons, since the api_key cannot be deciphered from the hash so if the hash getsleaked there is no real concern
4. Which column of `api_keys` will every request search by, and how do you make that search fast? ____ hash -> indexing
5. Which `revoked_at` value means "this key still works"? ____ null
6. Which payment states are final? ____ successful/failed
7. Give one forbidden move between payment states, and what could go wrong if it happened. ____ succesful -> preparing, double payment
8. Write the SQL that moves a payment from `pending` to `failed` safely, even if two updates race: ____ UPDATE payments
SET status = 'pending', updated_at = now()
WHERE id = $1 AND status = 'pending';
9. Merchant A sends `GET /v1/payments/<id of merchant B's payment>`. What should the API return, and which part of the query prevents the leak? ____ 404 not found
