import { headers } from "next/headers";
import { redirect } from "next/navigation";
import Link from "next/link";
import { and, asc, eq, isNull } from "drizzle-orm";
import { auth } from "@/lib/auth";
import { db } from "@/db";
import { accounts, categories, transactions } from "@/db/schema";
import {
  accountBalance,
  formatLKR,
  monthlySummary,
  topExpenseCategories,
} from "@hashthecash/shared-finance";
import { SignOutButton } from "./sign-out-button";

export default async function Home() {
  const session = await auth.api.getSession({ headers: await headers() });
  if (!session) redirect("/login");

  const userId = session.user.id;
  const currentMonth = new Date().toISOString().slice(0, 7);

  const [userAccounts, userCategories, userTxs] = await Promise.all([
    db
      .select()
      .from(accounts)
      .where(and(eq(accounts.userId, userId), isNull(accounts.deletedAt)))
      .orderBy(asc(accounts.createdAt)),
    db
      .select({ id: categories.id, name: categories.name })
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

  const totalBalanceMinor = userAccounts.reduce(
    (sum, a) => sum + accountBalance(a.id, a.openingBalanceMinor, userTxs),
    0
  );

  const summary = monthlySummary(currentMonth, userTxs);
  const categoryMap = new Map(userCategories.map((c) => [c.id, c.name]));
  const topCategories = topExpenseCategories(currentMonth, userTxs);

  return (
    <main className="mx-auto mt-12 max-w-xl p-4">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-semibold">HashTheCash</h1>
          <p className="text-xs opacity-60">{session.user.email}</p>
        </div>
        <SignOutButton />
      </div>

      <nav className="mt-6 flex gap-3">
        <Link href="/accounts" className="rounded border px-3 py-1.5 text-sm hover:bg-neutral-50">
          Accounts
        </Link>
        <Link href="/categories" className="rounded border px-3 py-1.5 text-sm hover:bg-neutral-50">
          Categories
        </Link>
        <Link href="/transactions" className="rounded border px-3 py-1.5 text-sm hover:bg-neutral-50">
          Transactions
        </Link>
      </nav>

      <section className="mt-6 rounded border p-4">
        <div className="text-xs uppercase opacity-60">Total Balance</div>
        <div className="mt-1 font-mono text-2xl font-semibold">
          {formatLKR(totalBalanceMinor)}
        </div>
      </section>

      <section className="mt-4 rounded border p-4">
        <h2 className="text-sm font-medium uppercase opacity-60">
          Monthly Summary ({currentMonth})
        </h2>
        <div className="mt-3 grid grid-cols-2 gap-3 text-sm">
          <div>
            <div className="opacity-60">Income</div>
            <div className="font-mono font-medium">{formatLKR(summary.incomeMinor)}</div>
          </div>
          <div>
            <div className="opacity-60">Expenses</div>
            <div className="font-mono font-medium">{formatLKR(summary.expenseMinor)}</div>
          </div>
          <div>
            <div className="opacity-60">Net</div>
            <div className="font-mono font-medium">{formatLKR(summary.netMinor)}</div>
          </div>
          <div>
            <div className="opacity-60">Savings Rate</div>
            <div className="font-mono font-medium">{summary.savingsRatePct}%</div>
          </div>
        </div>
      </section>

      <section className="mt-4 rounded border p-4">
        <h2 className="text-sm font-medium uppercase opacity-60">
          Top Spending Categories ({currentMonth})
        </h2>
        <ul className="mt-2 flex flex-col gap-1.5 text-sm">
          {topCategories.length === 0 && (
            <li className="opacity-60">No expenses logged this month.</li>
          )}
          {topCategories.map((c) => (
            <li key={c.categoryId} className="flex justify-between">
              <span>{categoryMap.get(c.categoryId) ?? "Uncategorized"}</span>
              <span className="font-mono">{formatLKR(c.totalMinor)}</span>
            </li>
          ))}
        </ul>
      </section>
    </main>
  );
}