import { Router } from "express";
import type pg from "pg";
import { z } from "zod";
import { withTransaction } from "../db.js";
import { generateApiKey } from "../lib/api-keys.js";

const createMerchantBody = z.object({name: z.string().trim().min(1).max(200)});

export function merchantsRouter(deps: {db: pg.Pool}){
    const router = Router();

    router.post("/", async (req, res) => {
        const parsed = createMerchantBody.safeParse(req.body);
        if(!parsed.success){
            res.status(400).json({
                 error: { code: "validation_error", message: "Invalid request body", details: parsed.error.issues },
            })   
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