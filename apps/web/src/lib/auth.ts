import { betterAuth } from "better-auth";
import { bearer } from "better-auth/plugins";
import { drizzleAdapter } from "@better-auth/drizzle-adapter";
import { db } from "@/db";
import { seedDefaultCategories } from "@/lib/seed-categories";

export const auth = betterAuth({
  baseURL: process.env.BETTER_AUTH_URL,
  database: drizzleAdapter(db, { provider: "pg" }),
  emailAndPassword: { enabled: true },
  session: {
    cookieCache: {
      enabled: true,
      maxAge: 60 * 5,
    },
  },
  plugins: [bearer()],
  trustedOrigins: [
    ...(process.env.BETTER_AUTH_URL ? [process.env.BETTER_AUTH_URL] : []),
    "exp://*",
    "http://localhost:3000",
    "http://192.168.*.*:3000",
  ],
  databaseHooks: {
    user: {
      create: {
        after: async (user) => {
          await seedDefaultCategories(user.id);
        },
      },
    },
  },
});