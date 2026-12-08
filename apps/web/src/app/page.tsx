import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { and, asc, desc, eq, isNull } from "drizzle-orm";
import { auth } from "@/lib/auth";
import { db } from "@/db";
import { accounts, budgets, categories, transactions } from "@/db/schema";
import { accountBalance, monthlySummary } from "@hashthecash/shared-finance";
import {
  formatMonthHeading,
  getAccountGradient,
  getCurrentMonthKey,
} from "@/lib/ui/thecash";
import HomePage, {
  type HomeTransactionRow,
} from "@/components/home/HomePage";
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
        )
        .orderBy(desc(transactions.date), desc(transactions.createdAt)),
      db
        .select({ limitMinor: budgets.limitMinor })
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
  const summary = monthlySummary(month, txForMath);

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

  const totalBalanceMinor = banknoteAccounts.reduce(
    (sum, a) => sum + a.balanceMinor,
    0
  );

  const monthBudgetLimitMinor = monthBudgets.reduce(
    (sum, b) => sum + Number(b.limitMinor),
    0
  );

  const categoryNameById = new Map(userCategories.map((c) => [c.id, c.name]));

  const activityRows: HomeTransactionRow[] = allTransactions
    .filter((tx) => tx.date.startsWith(month))
    .map((tx) => {
      const catName = tx.categoryId
        ? categoryNameById.get(tx.categoryId) ?? null
        : null;
      const title =
        tx.note?.trim() ||
        tx.payee?.trim() ||
        (tx.type === "transfer" ? "Transfer" : catName ?? "Transaction");

      return {
        id: tx.id,
        type: tx.type,
        amountMinor: Number(tx.amountMinor),
        accountId: tx.accountId,
        toAccountId: tx.toAccountId,
        categoryId: tx.categoryId,
        categoryName: catName,
        note: tx.note ?? tx.payee ?? null,
        title,
        date: tx.date,
      };
    });

  return (
    <HomePage
      month={month}
      monthLabel={formatMonthHeading(month)}
      todayStr={todayStr}
      totalBalanceMinor={totalBalanceMinor}
      monthIncomeMinor={summary.incomeMinor}
      monthExpenseMinor={summary.expenseMinor}
      monthBudgetLimitMinor={monthBudgetLimitMinor}
      accounts={banknoteAccounts}
      categories={userCategories}
      transactions={activityRows}
    />
  );
}