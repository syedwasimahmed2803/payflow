import request from "supertest";
import { afterAll, describe, expect, it } from "vitest";
import { app, testDb } from "./helpers.js";

afterAll(async () => {
  await testDb.end();
});

describe("GET /health", () => {
  it("reports ok when the database is reachable", async () => {
    const res = await request(app).get("/health");
    expect(res.status).toBe(200);
    expect(res.body).toEqual({ status: "ok" });
  });

  it("returns a JSON 404 for unknown routes", async () => {
    const res = await request(app).get("/nope");
    expect(res.status).toBe(404);
    expect(res.body.error.code).toBe("not_found");
  });
});
