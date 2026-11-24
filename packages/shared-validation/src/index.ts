import { z } from "zod";

export const ACCOUNT_TYPES = [
  "cash",
  "bank",
  "wallet",
  "credit_card",
  "savings",
] as const;

export const createAccountSchema = z.object({
  name: z.string().trim().min(1, "Name is required").max(60),
  type: z.enum(ACCOUNT_TYPES),
  currency: z.string().length(3).default("LKR"),
  openingBalanceMinor: z.number().int().default(0),
});

export type CreateAccountInput = z.infer<typeof createAccountSchema>;