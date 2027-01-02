import { createHash, randomBytes } from "node:crypto";



export function hashApiKey(rawKey: string): string {
    return createHash("sha256").update(rawKey).digest("hex");
}

export function generateApiKey(){
    const raw = "sk_test_" + randomBytes(24).toString("hex");
    return {raw, hash: hashApiKey(raw), prefix: raw.slice(0, 12)};
}