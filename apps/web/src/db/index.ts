import dns from "node:dns";
import { neon, neonConfig } from "@neondatabase/serverless";
import { drizzle } from "drizzle-orm/neon-http";
import * as schema from "@/db/schema";
import * as authSchema from "@/db/auth-schema";

dns.setDefaultResultOrder("ipv4first");

neonConfig.fetchFunction = async (
  input: Parameters<typeof fetch>[0],
  init?: Parameters<typeof fetch>[1]
) => {
  const opts: RequestInit = {
    ...init,
    signal: init?.signal ?? AbortSignal.timeout(30_000),
  };
  try {
    return await fetch(input, opts);
  } catch {
    await new Promise((r) => setTimeout(r, 500));
    return fetch(input, opts);
  }
};

const sql = neon(process.env.DATABASE_URL!, {
  fetchOptions: { cache: "no-store" },
});

export const db = drizzle(sql, {
  schema: { ...schema, ...authSchema },
});