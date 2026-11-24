import {
  pgTable, pgEnum, uuid, text, bigint, date, timestamp, check,
} from "drizzle-orm/pg-core";
import { sql } from "drizzle-orm";

export const accountType = pgEnum("account_type", [
  "cash", "bank", "wallet", "credit_card", "savings",
]);
export const txType = pgEnum("transaction_type", ["income", "expense", "transfer"]);
export const categoryType = pgEnum("category_type", ["income", "expense"]);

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