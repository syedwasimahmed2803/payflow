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

  it("rejects an empty name", async () => {
    const res = await request(app).post("/v1/merchants").send({ name: "" });

    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe("validation_error");
  });

  it("rejects a name of only spaces", async () => {
    const res = await request(app).post("/v1/merchants").send({ name: "   " });

    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe("validation_error");
  });

  it("rejects a name longer than 200 characters", async () => {
    const res = await request(app).post("/v1/merchants").send({ name: "a".repeat(201) });

    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe("validation_error");
  });

  it("gives two merchants different API keys", async () => {
    const first = await request(app).post("/v1/merchants").send({ name: "Chai Point" });
    const second = await request(app).post("/v1/merchants").send({ name: "Dosa Corner" });

    expect(first.status).toBe(201);
    expect(second.status).toBe(201);
    expect(first.body.apiKey).not.toBe(second.body.apiKey);
  });
});
