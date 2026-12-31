import { NextRequest, NextResponse } from "next/server";
import { eq, inArray } from "drizzle-orm";
import { z } from "zod";
import { db } from "@/db";
import {
  accounts,
  budgets,
  categories,
  debts,
  goals,
  recurringRules,
  transactions,
} from "@/db/schema";
import { auth } from "@/lib/auth";

const timestamps = {
  createdAt: z.coerce.date().optional(),
  updatedAt: z.coerce.date().optional(),
  deletedAt: z.coerce.date().nullable().optional(),
};

const accountBackupSchema = z.object({
  id: z.string().uuid(),
  name: z.string(),
  type: z.enum(["cash", "bank", "wallet", "credit_card", "savings"]),
  currency: z.string(),
  openingBalanceMinor: z.number().int(),
  color: z.string().nullable().optional(),
  ...timestamps,
});

const categoryBackupSchema = z.object({
  id: z.string().uuid(),
  name: z.string(),
  type: z.enum(["income", "expense"]),
  parentId: z.string().uuid().nullable().optional(),
  icon: z.string().nullable().optional(),
  ...timestamps,
});

const transactionBackupSchema = z
  .object({
    id: z.string().uuid(),
    type: z.enum(["income", "expense", "transfer"]),
    amountMinor: z.number().int().positive(),
    accountId: z.string().uuid(),
    toAccountId: z.string().uuid().nullable().optional(),
    categoryId: z.string().uuid().nullable().optional(),
    date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
    payee: z.string().nullable().optional(),
    note: z.string().nullable().optional(),
    ...timestamps,
  })
  .superRefine((row, ctx) => {
    if (row.type === "transfer") {
      if (!row.toAccountId || row.toAccountId === row.accountId) {
        ctx.addIssue({
          code: "custom",
          path: ["toAccountId"],
          message: "Transfers need a different destination account.",
        });
      }
      if (row.categoryId) {
        ctx.addIssue({
          code: "custom",
          path: ["categoryId"],
          message: "Transfers cannot have a category.",
        });
      }
    } else if (row.toAccountId) {
      ctx.addIssue({
        code: "custom",
        path: ["toAccountId"],
        message: "Only transfers can have a destination account.",
      });
    }
  });

const budgetBackupSchema = z.object({
  id: z.string().uuid(),
  categoryId: z.string().uuid(),
  month: z.string().regex(/^\d{4}-\d{2}$/),
  limitMinor: z.number().int().positive(),
  ...timestamps,
});

const recurringRuleBackupSchema = z
  .object({
    id: z.string().uuid(),
    type: z.enum(["income", "expense", "transfer"]),
    amountMinor: z.number().int().positive(),
    accountId: z.string().uuid(),
    toAccountId: z.string().uuid().nullable().optional(),
    categoryId: z.string().uuid().nullable().optional(),
    payee: z.string().nullable().optional(),
    note: z.string().nullable().optional(),
    frequency: z.enum([
      "weekly",
      "every_30_days",
      "every_31_days",
      "monthly",
      "yearly",
    ]),
    nextRunDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
    isActive: z.boolean(),
    ...timestamps,
  })
  .superRefine((row, ctx) => {
    if (row.type === "transfer") {
      if (!row.toAccountId || row.toAccountId === row.accountId) {
        ctx.addIssue({
          code: "custom",
          path: ["toAccountId"],
          message: "Transfers need a different destination account.",
        });
      }
      if (row.categoryId) {
        ctx.addIssue({
          code: "custom",
          path: ["categoryId"],
          message: "Transfers cannot have a category.",
        });
      }
    } else if (row.toAccountId) {
      ctx.addIssue({
        code: "custom",
        path: ["toAccountId"],
        message: "Only transfers can have a destination account.",
      });
    }
  });

const goalBackupSchema = z.object({
  id: z.string().uuid(),
  name: z.string(),
  targetAmountMinor: z.number().int().positive(),
  currentAmountMinor: z.number().int().min(0),
  accountId: z.string().uuid().nullable().optional(),
  targetDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).nullable().optional(),
  ...timestamps,
});

const debtBackupSchema = z.object({
  id: z.string().uuid(),
  direction: z.enum(["owed_by_me", "owed_to_me"]),
  personOrLender: z.string(),
  principalMinor: z.number().int().positive(),
  paidMinor: z.number().int().min(0),
  startDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
  dueDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).nullable().optional(),
  accountId: z.string().uuid().nullable().optional(),
  note: z.string().nullable().optional(),
  ...timestamps,
});

const backupSchema = z.object({
  version: z.literal(1).optional(),
  accounts: z.array(accountBackupSchema).default([]),
  categories: z.array(categoryBackupSchema).default([]),
  budgets: z.array(budgetBackupSchema).default([]),
  transactions: z.array(transactionBackupSchema).default([]),
  recurringRules: z.array(recurringRuleBackupSchema).default([]),
  goals: z.array(goalBackupSchema).default([]),
  debts: z.array(debtBackupSchema).default([]),
});

function withoutUserId<T extends { userId: string }>(
  row: T
): Omit<T, "userId"> {
  const { userId, ...data } = row;
  void userId;
  return data;
}

export async function GET(req: NextRequest) {
  const session = await auth.api.getSession({ headers: req.headers });
  if (!session?.user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const userId = session.user.id;
  const [
    accountRows,
    categoryRows,
    budgetRows,
    transactionRows,
    recurringRuleRows,
    goalRows,
    debtRows,
  ] = await Promise.all([
    db.select().from(accounts).where(eq(accounts.userId, userId)),
    db.select().from(categories).where(eq(categories.userId, userId)),
    db.select().from(budgets).where(eq(budgets.userId, userId)),
    db.select().from(transactions).where(eq(transactions.userId, userId)),
    db.select().from(recurringRules).where(eq(recurringRules.userId, userId)),
    db.select().from(goals).where(eq(goals.userId, userId)),
    db.select().from(debts).where(eq(debts.userId, userId)),
  ]);

  const filename = `thecash-backup-${new Date().toISOString().slice(0, 10)}.json`;
  return NextResponse.json(
    {
      version: 1,
      exportedAt: new Date().toISOString(),
      accounts: accountRows.map(withoutUserId),
      categories: categoryRows.map(withoutUserId),
      budgets: budgetRows.map(withoutUserId),
      transactions: transactionRows.map(withoutUserId),
      recurringRules: recurringRuleRows.map(withoutUserId),
      goals: goalRows.map(withoutUserId),
      debts: debtRows.map(withoutUserId),
    },
    {
      headers: {
        "Content-Disposition": `attachment; filename="${filename}"`,
        "Cache-Control": "no-store",
      },
    }
  );
}

export async function POST(req: NextRequest) {
  const session = await auth.api.getSession({ headers: req.headers });
  if (!session?.user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const body = await req.json().catch(() => null);
  const parsed = backupSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: "Invalid backup", details: parsed.error.flatten() },
      { status: 400 }
    );
  }

  const data = parsed.data;
  const userId = session.user.id;
  const accountIds = new Set(data.accounts.map((row) => row.id));
  const categoryIds = new Set(data.categories.map((row) => row.id));
  const accountReferences = new Set<string>();
  const categoryReferences = new Set<string>();

  for (const row of data.categories) {
    if (row.parentId) categoryReferences.add(row.parentId);
  }
  for (const row of data.transactions) {
    accountReferences.add(row.accountId);
    if (row.toAccountId) accountReferences.add(row.toAccountId);
    if (row.categoryId) categoryReferences.add(row.categoryId);
  }
  for (const row of data.budgets) categoryReferences.add(row.categoryId);
  for (const row of data.recurringRules) {
    accountReferences.add(row.accountId);
    if (row.toAccountId) accountReferences.add(row.toAccountId);
    if (row.categoryId) categoryReferences.add(row.categoryId);
  }
  for (const row of [...data.goals, ...data.debts]) {
    if (row.accountId) accountReferences.add(row.accountId);
  }

  const allAccountIds = new Set([...accountIds, ...accountReferences]);
  const allCategoryIds = new Set([...categoryIds, ...categoryReferences]);
  const [existingAccounts, existingCategories] = await Promise.all([
    allAccountIds.size
      ? db
          .select({ id: accounts.id, userId: accounts.userId })
          .from(accounts)
          .where(inArray(accounts.id, [...allAccountIds]))
      : Promise.resolve([]),
    allCategoryIds.size
      ? db
          .select({ id: categories.id, userId: categories.userId })
          .from(categories)
          .where(inArray(categories.id, [...allCategoryIds]))
      : Promise.resolve([]),
  ]);

  if (
    existingAccounts.some((row) => row.userId !== userId) ||
    existingCategories.some((row) => row.userId !== userId)
  ) {
    return NextResponse.json(
      { error: "Backup contains IDs belonging to another user" },
      { status: 409 }
    );
  }

  for (const id of accountReferences) {
    if (!accountIds.has(id) && !existingAccounts.some((row) => row.id === id)) {
      return NextResponse.json(
        { error: "Backup references an account that is not available" },
        { status: 400 }
      );
    }
  }
  for (const id of categoryReferences) {
    if (
      !categoryIds.has(id) &&
      !existingCategories.some((row) => row.id === id)
    ) {
      return NextResponse.json(
        { error: "Backup references a category that is not available" },
        { status: 400 }
      );
    }
  }

  const restored = {
    accounts: 0,
    categories: 0,
    budgets: 0,
    transactions: 0,
    recurringRules: 0,
    goals: 0,
    debts: 0,
  };

  if (data.accounts.length) {
    restored.accounts = (
      await db
        .insert(accounts)
        .values(data.accounts.map((row) => ({ ...row, userId })))
        .onConflictDoNothing()
        .returning({ id: accounts.id })
    ).length;
  }
  if (data.categories.length) {
    restored.categories = (
      await db
        .insert(categories)
        .values(data.categories.map((row) => ({ ...row, userId })))
        .onConflictDoNothing()
        .returning({ id: categories.id })
    ).length;
  }
  if (data.budgets.length) {
    restored.budgets = (
      await db
        .insert(budgets)
        .values(data.budgets.map((row) => ({ ...row, userId })))
        .onConflictDoNothing()
        .returning({ id: budgets.id })
    ).length;
  }
  if (data.transactions.length) {
    restored.transactions = (
      await db
        .insert(transactions)
        .values(data.transactions.map((row) => ({ ...row, userId })))
        .onConflictDoNothing()
        .returning({ id: transactions.id })
    ).length;
  }
  if (data.recurringRules.length) {
    restored.recurringRules = (
      await db
        .insert(recurringRules)
        .values(data.recurringRules.map((row) => ({ ...row, userId })))
        .onConflictDoNothing()
        .returning({ id: recurringRules.id })
    ).length;
  }
  if (data.goals.length) {
    restored.goals = (
      await db
        .insert(goals)
        .values(data.goals.map((row) => ({ ...row, userId })))
        .onConflictDoNothing()
        .returning({ id: goals.id })
    ).length;
  }
  if (data.debts.length) {
    restored.debts = (
      await db
        .insert(debts)
        .values(
          data.debts.map((row) => ({
            ...row,
            startDate:
              row.startDate ?? row.createdAt?.toISOString().slice(0, 10),
            userId,
          }))
        )
        .onConflictDoNothing()
        .returning({ id: debts.id })
    ).length;
  }

  return NextResponse.json({ restored });
}
