import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { and, asc, eq, isNull } from "drizzle-orm";
import { auth } from "@/lib/auth";
import { db } from "@/db";
import { accounts, categories, transactions } from "@/db/schema";
import { accountBalance } from "@hashthecash/shared-finance";
import {
  formatMonthHeading,
  getAccountGradient,
  getCurrentMonthKey,
} from "@/lib/ui/thecash";
import DashboardPage from "@/components/dashboard/DashboardPage";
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

  const [userAccounts, userCategories, allTransactions] = await Promise.all([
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
      .select({
        type: transactions.type,
        amountMinor: transactions.amountMinor,
        accountId: transactions.accountId,
        toAccountId: transactions.toAccountId,
        categoryId: transactions.categoryId,
        date: transactions.date,
      })
      .from(transactions)
      .where(
        and(eq(transactions.userId, userId), isNull(transactions.deletedAt))
      ),
  ]);

  const txForMath = allTransactions.map((tx) => ({
    type: tx.type,
    amountMinor: Number(tx.amountMinor),
    accountId: tx.accountId,
    toAccountId: tx.toAccountId,
    categoryId: tx.categoryId,
    date: tx.date,
  }));
  const monthTxs = txForMath.filter((tx) => tx.date.startsWith(month));

  const banknoteAccounts: BanknoteAccount[] = userAccounts.map((account, index) => {
    const gradient = getAccountGradient(account, index);
    let monthInMinor = 0;
    let monthOutMinor = 0;

    for (const tx of monthTxs) {
      if (tx.type === "income" && tx.accountId === account.id) {
        monthInMinor += tx.amountMinor;
      } else if (tx.type === "expense" && tx.accountId === account.id) {
        monthOutMinor += tx.amountMinor;
      } else if (tx.type === "transfer") {
        if (tx.accountId === account.id) monthOutMinor += tx.amountMinor;
        if (tx.toAccountId === account.id) monthInMinor += tx.amountMinor;
      }
    }

    return {
      id: account.id,
      name: account.name,
      type: account.type,
      balanceMinor: accountBalance(
        account.id,
        Number(account.openingBalanceMinor),
        txForMath
      ),
      monthInMinor,
      monthOutMinor,
      from: gradient.from,
      to: gradient.to,
    };
  });

  return (
    <DashboardPage
      month={month}
      monthLabel={formatMonthHeading(month)}
      todayStr={todayStr}
      monthTxs={monthTxs.map(({ type, amountMinor, categoryId, date }) => ({
        type,
        amountMinor,
        categoryId,
        date,
      }))}
      accounts={banknoteAccounts}
      categories={userCategories}
    />
  );
}
