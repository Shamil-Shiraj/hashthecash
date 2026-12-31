import {
  pgTable,
  pgEnum,
  uuid,
  text,
  bigint,
  date,
  timestamp,
  check,
  uniqueIndex,
  boolean,
} from "drizzle-orm/pg-core";
import { sql } from "drizzle-orm";

export const accountType = pgEnum("account_type", [
  "cash",
  "bank",
  "wallet",
  "credit_card",
  "savings",
]);
export const txType = pgEnum("transaction_type", ["income", "expense", "transfer"]);
export const categoryType = pgEnum("category_type", ["income", "expense"]);
export const debtDirection = pgEnum("debt_direction", [
  "owed_by_me",
  "owed_to_me",
]);

const timestamps = {
  createdAt: timestamp("created_at").defaultNow().notNull(),
  updatedAt: timestamp("updated_at").defaultNow().notNull(),
  deletedAt: timestamp("deleted_at"),
};

export const accounts = pgTable("accounts", {
  id: uuid("id").defaultRandom().primaryKey(),
  userId: text("user_id").notNull(),
  name: text("name").notNull(),
  type: accountType("type").notNull(),
  currency: text("currency").notNull().default("LKR"),
  openingBalanceMinor: bigint("opening_balance_minor", { mode: "number" }).notNull().default(0),
  color: text("color"),
  ...timestamps,
});

export const categories = pgTable("categories", {
  id: uuid("id").defaultRandom().primaryKey(),
  userId: text("user_id").notNull(),
  name: text("name").notNull(),
  type: categoryType("type").notNull(),
  parentId: uuid("parent_id"),
  icon: text("icon"),
  ...timestamps,
});

export const transactions = pgTable(
  "transactions",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    userId: text("user_id").notNull(),
    type: txType("type").notNull(),
    amountMinor: bigint("amount_minor", { mode: "number" }).notNull(),
    accountId: uuid("account_id").notNull().references(() => accounts.id),
    toAccountId: uuid("to_account_id").references(() => accounts.id),
    categoryId: uuid("category_id").references(() => categories.id),
    date: date("date").notNull(),
    payee: text("payee"),
    note: text("note"),
    ...timestamps,
  },
  (t) => [
    check("amount_positive", sql`${t.amountMinor} > 0`),
    check(
      "transfer_rules",
      sql`(${t.type} = 'transfer' AND ${t.toAccountId} IS NOT NULL AND ${t.categoryId} IS NULL AND ${t.toAccountId} <> ${t.accountId})
          OR (${t.type} <> 'transfer' AND ${t.toAccountId} IS NULL)`
    ),
  ]
);

export const budgets = pgTable(
  "budgets",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    userId: text("user_id").notNull(),
    categoryId: uuid("category_id").notNull().references(() => categories.id),
    month: text("month").notNull(), // YYYY-MM
    limitMinor: bigint("limit_minor", { mode: "number" }).notNull(),
    ...timestamps,
  },
  (t) => [
    check("limit_positive", sql`${t.limitMinor} > 0`),
    uniqueIndex("budgets_user_category_month_active")
      .on(t.userId, t.categoryId, t.month)
      .where(sql`${t.deletedAt} IS NULL`),
  ]
);

export const recurringFrequency = pgEnum("recurring_frequency", [
  "weekly",
  "every_30_days",
  "every_31_days",
  "monthly",
  "yearly",
]);

export const recurringRules = pgTable(
  "recurring_rules",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    userId: text("user_id").notNull(),
    type: txType("type").notNull(),
    amountMinor: bigint("amount_minor", { mode: "number" }).notNull(),
    accountId: uuid("account_id")
      .notNull()
      .references(() => accounts.id),
    toAccountId: uuid("to_account_id").references(() => accounts.id),
    categoryId: uuid("category_id").references(() => categories.id),
    payee: text("payee"),
    note: text("note"),
    frequency: recurringFrequency("frequency").notNull(),
    nextRunDate: date("next_run_date").notNull(), // YYYY-MM-DD
    isActive: boolean("is_active").notNull().default(true),
    ...timestamps,
  },
  (t) => [
    check("recurring_amount_positive", sql`${t.amountMinor} > 0`),
    check(
      "recurring_transfer_rules",
      sql`(${t.type} = 'transfer' AND ${t.toAccountId} IS NOT NULL AND ${t.categoryId} IS NULL AND ${t.toAccountId} <> ${t.accountId})
          OR (${t.type} <> 'transfer' AND ${t.toAccountId} IS NULL)`
    ),
  ]
);

export const goals = pgTable(
  "goals",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    userId: text("user_id").notNull(),
    name: text("name").notNull(),
    targetAmountMinor: bigint("target_amount_minor", { mode: "number" }).notNull(),
    currentAmountMinor: bigint("current_amount_minor", { mode: "number" })
      .notNull()
      .default(0),
    accountId: uuid("account_id").references(() => accounts.id),
    targetDate: date("target_date"), // optional YYYY-MM-DD
    ...timestamps,
  },
  (t) => [
    check("goal_target_positive", sql`${t.targetAmountMinor} > 0`),
    check("goal_current_non_negative", sql`${t.currentAmountMinor} >= 0`),
  ]
);

export const debts = pgTable(
  "debts",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    userId: text("user_id").notNull(),
    direction: debtDirection("direction").notNull().default("owed_by_me"),
    personOrLender: text("person_or_lender").notNull(),
    principalMinor: bigint("principal_minor", { mode: "number" }).notNull(),
    paidMinor: bigint("paid_minor", { mode: "number" }).notNull().default(0),
    startDate: date("start_date").notNull().defaultNow(),
    dueDate: date("due_date"),
    accountId: uuid("account_id").references(() => accounts.id),
    note: text("note"),
    ...timestamps,
  },
  (t) => [
    check("debt_principal_positive", sql`${t.principalMinor} > 0`),
    check("debt_paid_non_negative", sql`${t.paidMinor} >= 0`),
  ]
);