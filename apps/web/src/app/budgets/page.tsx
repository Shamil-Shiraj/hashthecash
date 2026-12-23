import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { and, asc, eq, isNull } from "drizzle-orm";
import { auth } from "@/lib/auth";
import { db } from "@/db";
import { accounts, budgets, categories, transactions } from "@/db/schema";
import { accountBalance } from "@hashthecash/shared-finance";
import {
  formatMonthHeading,
  getAccountGradient,
  getCurrentMonthKey,
} from "@/lib/ui/thecash";
import BudgetsPage, {
  type BudgetCategoryRow,
} from "@/components/budgets/BudgetsPage";
import type { BanknoteAccount } from "@/components/thecash/BanknoteCard";

export default async function Page({
  searchParams,
}: {
  searchParams: Promise<{ month?: string }>;
}) {
  const session = await auth.api.getSession({ headers: await headers() });
  if (!session) redirect("/login");

  const userId = session.user.id;
  const now = new Date();
  const resolvedParams = await searchParams;
  const month =
    resolvedParams.month && /^\d{4}-\d{2}$/.test(resolvedParams.month)
      ? resolvedParams.month
      : getCurrentMonthKey(now);
  const todayStr = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}-${String(now.getDate()).padStart(2, "0")}`;

  const [userAccounts, userCategories, allTransactions, monthBudgets] =
    await Promise.all([
      db
        .select()
        .from(accounts)
        .where(and(eq(accounts.userId, userId), isNull(accounts.deletedAt)))
        .orderBy(asc(accounts.createdAt)),
      db
        .select({
          id: categories.id,
          name: categories.name,
          type: categories.type,
        })
        .from(categories)
        .where(and(eq(categories.userId, userId), isNull(categories.deletedAt)))
        .orderBy(asc(categories.name)),
      db
        .select()
        .from(transactions)
        .where(
          and(eq(transactions.userId, userId), isNull(transactions.deletedAt))
        ),
      db
        .select({
          id: budgets.id,
          categoryId: budgets.categoryId,
          limitMinor: budgets.limitMinor,
        })
        .from(budgets)
        .where(
          and(
            eq(budgets.userId, userId),
            eq(budgets.month, month),
            isNull(budgets.deletedAt)
          )
        ),
    ]);

  const txForMath = allTransactions.map((t) => ({
    type: t.type,
    amountMinor: Number(t.amountMinor),
    accountId: t.accountId,
    toAccountId: t.toAccountId,
    categoryId: t.categoryId,
    date: t.date,
  }));

  const monthTxs = txForMath.filter((t) => t.date.startsWith(month));

  const banknoteAccounts: BanknoteAccount[] = userAccounts.map((acc, idx) => {
    const gradient = getAccountGradient(acc, idx);
    let monthInMinor = 0;
    let monthOutMinor = 0;

    for (const tx of monthTxs) {
      if (tx.type === "income" && tx.accountId === acc.id) {
        monthInMinor += tx.amountMinor;
      } else if (tx.type === "expense" && tx.accountId === acc.id) {
        monthOutMinor += tx.amountMinor;
      } else if (tx.type === "transfer") {
        if (tx.accountId === acc.id) monthOutMinor += tx.amountMinor;
        if (tx.toAccountId === acc.id) monthInMinor += tx.amountMinor;
      }
    }

    return {
      id: acc.id,
      name: acc.name,
      type: acc.type,
      balanceMinor: accountBalance(
        acc.id,
        Number(acc.openingBalanceMinor),
        txForMath
      ),
      monthInMinor,
      monthOutMinor,
      from: gradient.from,
      to: gradient.to,
    };
  });

  const expenseCategories = userCategories.filter((c) => c.type === "expense");
  const budgetByCatId = new Map(
    monthBudgets.map((b) => [
      b.categoryId,
      { id: b.id, limitMinor: Number(b.limitMinor) },
    ])
  );

  const spentByCatId = new Map<string, number>();
  for (const tx of monthTxs) {
    if (tx.type === "expense" && tx.categoryId) {
      spentByCatId.set(
        tx.categoryId,
        (spentByCatId.get(tx.categoryId) ?? 0) + tx.amountMinor
      );
    }
  }

  const rows: BudgetCategoryRow[] = expenseCategories.map((cat) => {
    const existing = budgetByCatId.get(cat.id);
    return {
      budgetId: existing?.id ?? null,
      categoryId: cat.id,
      categoryName: cat.name,
      usedMinor: spentByCatId.get(cat.id) ?? 0,
      limitMinor: existing?.limitMinor ?? 0,
    };
  });

  return (
    <BudgetsPage
      month={month}
      monthLabel={formatMonthHeading(month)}
      todayStr={todayStr}
      rows={rows}
      accounts={banknoteAccounts}
      categories={userCategories}
      dailySpendingTransactions={monthTxs.map(
        ({ type, amountMinor, date }) => ({ type, amountMinor, date })
      )}
    />
  );
}