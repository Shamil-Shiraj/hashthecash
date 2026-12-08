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
import CategoriesPage from "@/components/categories/CategoriesPage";
import type { BanknoteAccount } from "@/components/thecash/BanknoteCard";

export default async function Page() {
  const session = await auth.api.getSession({ headers: await headers() });
  if (!session) redirect("/login");

  const userId = session.user.id;
  const now = new Date();
  const month = getCurrentMonthKey(now);
  const todayStr = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}-${String(now.getDate()).padStart(2, "0")}`;

  const [userCategories, userAccounts, allTransactions] = await Promise.all([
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
      .from(accounts)
      .where(and(eq(accounts.userId, userId), isNull(accounts.deletedAt)))
      .orderBy(asc(accounts.createdAt)),
    db
      .select({
        type: transactions.type,
        amountMinor: transactions.amountMinor,
        accountId: transactions.accountId,
        toAccountId: transactions.toAccountId,
        date: transactions.date,
      })
      .from(transactions)
      .where(
        and(eq(transactions.userId, userId), isNull(transactions.deletedAt))
      ),
  ]);

  const txForMath = allTransactions.map((t) => ({
    type: t.type,
    amountMinor: Number(t.amountMinor),
    accountId: t.accountId,
    toAccountId: t.toAccountId,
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

  return (
    <CategoriesPage
      monthLabel={formatMonthHeading(month)}
      todayStr={todayStr}
      categories={userCategories}
      accounts={banknoteAccounts}
    />
  );
}