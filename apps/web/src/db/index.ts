import { neon, neonConfig } from "@neondatabase/serverless";
import { drizzle } from "drizzle-orm/neon-http";
import * as schema from "@/db/schema";
import * as authSchema from "@/db/auth-schema";

neonConfig.fetchFunction = async (
  input: RequestInfo | URL,
  init?: RequestInit,
) => {
  try {
    return await fetch(input, init);
  } catch {
    await new Promise((r) => setTimeout(r, 400));
    return fetch(input, init);
  }
};

const sql = neon(process.env.DATABASE_URL!, {
  fetchOptions: { cache: "no-store" },
});

export const db = drizzle(sql, {
  schema: { ...schema, ...authSchema },
});