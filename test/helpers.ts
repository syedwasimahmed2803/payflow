import "dotenv/config";
import { createApp } from "../src/app.js";
import { createPool } from "../src/db.js";

// Tests run against a SEPARATE database (payflow_test), never your dev data.
const url = process.env.TEST_DATABASE_URL;
if (!url) throw new Error("TEST_DATABASE_URL not set. Copy .env.example to .env");

export const testDb = createPool(url);
export const app = createApp({ db: testDb });

export async function resetDb() {
  await testDb.query("TRUNCATE merchants, api_keys RESTART IDENTITY CASCADE");
}