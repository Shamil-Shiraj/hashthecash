import { neon } from "@neondatabase/serverless";
import { drizzle } from "drizzle-orm/neon-http";
import * as schema from "@/db/schema";
import * as authSchema from "@/db/auth-schema";

export const db = drizzle(neon(process.env.DATABASE_URL!), {
  schema: { ...schema, ...authSchema },
});