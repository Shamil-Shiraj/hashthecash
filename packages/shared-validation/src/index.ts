import { z } from "zod";

export const ACCOUNT_TYPES = [
  "cash",
  "bank",
  "wallet",
  "credit_card",
  "savings",
] as const;

export const BANKNOTE_COLOR_PRESETS = [
  { key: "cobalt", label: "Cobalt", from: "#3E5BD8", to: "#243B9E" },
  { key: "terracotta", label: "Terracotta", from: "#D96B27", to: "#A64812" },
  { key: "orchid", label: "Orchid", from: "#8A3FFC", to: "#5A1FA8" },
  { key: "emerald", label: "Emerald", from: "#198754", to: "#0F5132" },
  { key: "teal", label: "Teal", from: "#0D9488", to: "#115E59" },
  { key: "crimson", label: "Crimson", from: "#DC2626", to: "#991B1B" },
  { key: "slate", label: "Obsidian", from: "#334155", to: "#0F172A" },
] as const;

export const createAccountSchema = z.object({
  name: z.string().trim().min(1, "Name is required").max(60),
  type: z.enum(ACCOUNT_TYPES),
  currency: z.string().length(3).default("LKR"),
  openingBalanceMinor: z.number().int().default(0),
  color: z.string().max(32).nullable().optional(),
});

export type CreateAccountInput = z.infer<typeof createAccountSchema>;

export const CATEGORY_TYPES = ["income", "expense"] as const;

export const createCategorySchema = z.object({
  name: z.string().trim().min(1, "Name is required").max(50),
  type: z.enum(CATEGORY_TYPES),
  parentId: z.string().uuid().nullable().optional(),
  icon: z.string().trim().max(30).nullable().optional(),
});

export type CreateCategoryInput = z.infer<typeof createCategorySchema>;

export const TRANSACTION_TYPES = ["income", "expense", "transfer"] as const;

const baseTransactionFields = {
  amountMinor: z.number().int().positive("Amount must be greater than 0"),
  accountId: z.string().uuid("Invalid account"),
  date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Date must be YYYY-MM-DD"),
  payee: z.string().trim().max(100).nullable().optional(),
  note: z.string().trim().max(250).nullable().optional(),
};

const incomeOrExpenseSchema = z.object({
  ...baseTransactionFields,
  type: z.enum(["income", "expense"]),
  categoryId: z.string().uuid("Category is required"),
  toAccountId: z.null().optional(),
});

const transferSchema = z
  .object({
    ...baseTransactionFields,
    type: z.literal("transfer"),
    toAccountId: z.string().uuid("Destination account is required"),
    categoryId: z.null().optional(),
  })
  .refine((data) => data.accountId !== data.toAccountId, {
    message: "Source and destination accounts must be different",
    path: ["toAccountId"],
  });

export const createTransactionSchema = z.discriminatedUnion("type", [
  incomeOrExpenseSchema,
  transferSchema,
]);

export type CreateTransactionInput = z.infer<typeof createTransactionSchema>;

export const updateTransactionSchema = z
  .object({
    type: z.enum(TRANSACTION_TYPES).optional(),
    amountMinor: z.number().int().positive("Amount must be greater than 0").optional(),
    accountId: z.string().uuid("Invalid account").optional(),
    toAccountId: z.string().uuid("Invalid destination account").nullable().optional(),
    categoryId: z.string().uuid("Invalid category").nullable().optional(),
    date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Date must be YYYY-MM-DD").optional(),
    payee: z.string().trim().max(80).nullable().optional(),
    note: z.string().trim().max(250).nullable().optional(),
  })
  .refine((data) => Object.keys(data).length > 0, {
    message: "At least one field must be provided for update",
  });

export type UpdateTransactionInput = z.infer<typeof updateTransactionSchema>;

export const upsertBudgetSchema = z.object({
  categoryId: z.string().uuid("Invalid category"),
  month: z.string().regex(/^\d{4}-\d{2}$/, "Month must be YYYY-MM"),
  limitMinor: z.number().int().positive("Budget limit must be greater than 0"),
});

export type UpsertBudgetInput = z.infer<typeof upsertBudgetSchema>;

export const updateAccountSchema = z
  .object({
    name: z.string().trim().min(1, "Name is required").max(60).optional(),
    type: z.enum(ACCOUNT_TYPES).optional(),
    openingBalanceMinor: z.number().int().optional(),
    color: z.string().max(32).nullable().optional(),
  })
  .refine((data) => Object.keys(data).length > 0, {
    message: "At least one field must be provided for update",
  });

export type UpdateAccountInput = z.infer<typeof updateAccountSchema>;

export const updateCategorySchema = z
  .object({
    name: z.string().trim().min(1, "Name is required").max(50).optional(),
    parentId: z.string().uuid().nullable().optional(),
    icon: z.string().trim().max(30).nullable().optional(),
  })
  .refine((data) => Object.keys(data).length > 0, {
    message: "At least one field must be provided for update",
  });

export type UpdateCategoryInput = z.infer<typeof updateCategorySchema>;

export const parseSmsSchema = z.object({
  rawText: z.string().trim().min(1, "SMS text is required").max(1000),
  sender: z.string().trim().max(60).optional(),
  fallbackDate: z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/, "Date must be YYYY-MM-DD")
    .optional(),
});

export type ParseSmsInput = z.infer<typeof parseSmsSchema>;
export * from "./recurring";

export const createGoalSchema = z.object({
  name: z.string().trim().min(1).max(100),
  targetAmountMinor: z.number().int().positive(),
  currentAmountMinor: z.number().int().min(0).optional(),
  accountId: z.string().uuid().nullable().optional(),
  targetDate: z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/)
    .nullable()
    .optional(),
});

export const updateGoalSchema = z
  .object({
    name: z.string().trim().min(1).max(100).optional(),
    targetAmountMinor: z.number().int().positive().optional(),
    currentAmountMinor: z.number().int().min(0).optional(),
    accountId: z.string().uuid().nullable().optional(),
    targetDate: z
      .string()
      .regex(/^\d{4}-\d{2}-\d{2}$/)
      .nullable()
      .optional(),
  })
  .refine((data) => Object.keys(data).length > 0, {
    message: "Provide at least one field to update.",
  });

export const contributeGoalSchema = z.object({
  amountMinor: z.number().int().positive(),
});

export const debtDirectionSchema = z.enum(["owed_by_me", "owed_to_me"]);

export const createDebtSchema = z.object({
  direction: debtDirectionSchema,
  personOrLender: z.string().trim().min(1).max(100),
  principalMinor: z.number().int().positive(),
  paidMinor: z.number().int().min(0).optional(),
  startDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
  dueDate: z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/)
    .nullable()
    .optional(),
  accountId: z.string().uuid().nullable().optional(),
  note: z.string().max(300).nullable().optional(),
});

export const updateDebtSchema = createDebtSchema
  .partial()
  .refine((data) => Object.keys(data).length > 0, {
    message: "Provide at least one field to update.",
  });

export const payDebtSchema = z.object({
  amountMinor: z.number().int().positive(),
  accountId: z.string().uuid().nullable().optional(),
  date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
});