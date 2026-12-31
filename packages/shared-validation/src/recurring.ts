import { z } from "zod";

export const recurringFrequencySchema = z.enum([
  "weekly",
  "every_30_days",
  "every_31_days",
  "monthly",
  "yearly",
]);

export const createRecurringRuleSchema = z
  .object({
    type: z.enum(["income", "expense", "transfer"]),
    amountMinor: z.number().int().positive(),
    accountId: z.string().uuid(),
    toAccountId: z.string().uuid().nullable().optional(),
    categoryId: z.string().uuid().nullable().optional(),
    payee: z.string().max(120).nullable().optional(),
    note: z.string().max(500).nullable().optional(),
    frequency: recurringFrequencySchema,
    nextRunDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  })
  .superRefine((data, ctx) => {
    if (data.type === "transfer") {
      if (!data.toAccountId) {
        ctx.addIssue({
          code: "custom",
          path: ["toAccountId"],
          message: "Transfer requires a destination account.",
        });
      } else if (data.toAccountId === data.accountId) {
        ctx.addIssue({
          code: "custom",
          path: ["toAccountId"],
          message: "Source and destination accounts must differ.",
        });
      }
      if (data.categoryId) {
        ctx.addIssue({
          code: "custom",
          path: ["categoryId"],
          message: "Transfers cannot have a category.",
        });
      }
    } else if (data.toAccountId) {
      ctx.addIssue({
        code: "custom",
        path: ["toAccountId"],
        message: "Only transfers can have a destination account.",
      });
    }
  });

export const updateRecurringRuleSchema = z
  .object({
    type: z.enum(["income", "expense", "transfer"]).optional(),
    amountMinor: z.number().int().positive().optional(),
    accountId: z.string().uuid().optional(),
    toAccountId: z.string().uuid().nullable().optional(),
    categoryId: z.string().uuid().nullable().optional(),
    payee: z.string().max(120).nullable().optional(),
    note: z.string().max(500).nullable().optional(),
    frequency: recurringFrequencySchema.optional(),
    nextRunDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
    isActive: z.boolean().optional(),
  })
  .refine((data) => Object.keys(data).length > 0, {
    message: "Provide at least one field to update.",
  });