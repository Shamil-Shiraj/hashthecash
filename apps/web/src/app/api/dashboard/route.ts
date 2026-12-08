import { headers } from "next/headers";
import { NextResponse } from "next/server";
import { and, asc, eq, isNull } from "drizzle-orm";
import { z } from "zod";
import { auth } from "@/lib/auth";
import { db } from "@/db";
import { accounts, categories, transactions } from "@/db/schema";
import {
  accountBalance,
  monthlySummary,
  topExpenseCategories,
} from "@hashthecash/shared-finance";

const monthSchema = z.string().regex(/^\d{4}-\d{2}$/, "Month must be YYYY-MM");

export async function GET(req: Request) {
  const session = await auth.api.getSession({ headers: await headers() });
  const userId = session?.user.id;
  if (!userId) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const { searchParams } = new URL(req.url);
  const rawMonth = searchParams.get("month") ?? new Date().toISOString().slice(0, 7);
  const parsedMonth = monthSchema.safeParse(rawMonth);
  if (!parsedMonth.success) {
    return NextResponse.json(
      { error: parsedMonth.error.issues.map((i) => i.message) },
      { status: 400 }
    );
  }
  const month = parsedMonth.data;

  const [userAccounts, userCategories, userTxs] = await Promise.all([
    db
      .select()
      .from(accounts)
      .where(and(eq(accounts.userId, userId), isNull(accounts.deletedAt)))
      .orderBy(asc(accounts.createdAt)),
    db
      .select({
        id: categories.id,
        name: categories.name,
        icon: categories.icon,
      })
      .from(categories)
      .where(and(eq(categories.userId, userId), isNull(categories.deletedAt))),
    db
      .select({
        type: transactions.type,
        amountMinor: transactions.amountMinor,
        accountId: transactions.accountId,
        toAccountId: transactions.toAccountId,
        categoryId: transactions.categoryId,
        date: transactions.date,
      })
      .from(transactions)
      .where(and(eq(transactions.userId, userId), isNull(transactions.deletedAt))),
  ]);

  const accountBalances = userAccounts.map((a) => ({
    id: a.id,
    name: a.name,
    type: a.type,
    balanceMinor: accountBalance(a.id, a.openingBalanceMinor, userTxs),
  }));

  const totalBalanceMinor = accountBalances.reduce(
    (sum, a) => sum + a.balanceMinor,
    0
  );

  const summary = monthlySummary(month, userTxs);

  const categoryMap = new Map(userCategories.map((c) => [c.id, c]));
  const topCategories = topExpenseCategories(month, userTxs).map((item) => {
    const cat = categoryMap.get(item.categoryId);
    return {
      categoryId: item.categoryId,
      name: cat?.name ?? "Uncategorized",
      icon: cat?.icon ?? null,
      totalMinor: item.totalMinor,
    };
  });

  return NextResponse.json({
    month,
    totalBalanceMinor,
    accounts: accountBalances,
    summary,
    topCategories,
  });
}