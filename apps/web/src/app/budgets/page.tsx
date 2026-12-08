import { headers } from "next/headers";
import { redirect } from "next/navigation";
import Link from "next/link";
import { and, asc, eq, isNull } from "drizzle-orm";
import { auth } from "@/lib/auth";
import { db } from "@/db";
import { budgets, categories, transactions } from "@/db/schema";
import { budgetSummary, formatLKR } from "@hashthecash/shared-finance";
import { BudgetForm } from "@/app/budgets/budget-form";
import { DeleteBudgetButton } from "@/app/budgets/delete-budget-button";

export default async function BudgetsPage() {
  const session = await auth.api.getSession({ headers: await headers() });
  if (!session) redirect("/login");

  const userId = session.user.id;
  const today = new Date().toISOString().slice(0, 10);
  const currentMonth = today.slice(0, 7);

  const [expenseCategories, activeBudgets, userTxs] = await Promise.all([
    db
      .select({ id: categories.id, name: categories.name })
      .from(categories)
      .where(
        and(
          eq(categories.userId, userId),
          eq(categories.type, "expense"),
          isNull(categories.deletedAt)
        )
      )
      .orderBy(asc(categories.name)),
    db
      .select()
      .from(budgets)
      .where(
        and(
          eq(budgets.userId, userId),
          eq(budgets.month, currentMonth),
          isNull(budgets.deletedAt)
        )
      )
      .orderBy(asc(budgets.createdAt)),
    db
      .select({
        type: transactions.type,
        amountMinor: transactions.amountMinor,
        accountId: transactions.accountId,
        categoryId: transactions.categoryId,
        date: transactions.date,
      })
      .from(transactions)
      .where(and(eq(transactions.userId, userId), isNull(transactions.deletedAt))),
  ]);

  const categoryMap = new Map(expenseCategories.map((c) => [c.id, c.name]));
  const budgetIdByCategory = new Map(activeBudgets.map((b) => [b.categoryId, b.id]));
  const summary = budgetSummary(currentMonth, today, activeBudgets, userTxs);

  return (
    <main className="mx-auto mt-12 max-w-xl p-4">
      <Link href="/" className="text-sm underline">
        Home
      </Link>
      <h1 className="mt-4 text-2xl font-semibold">Budgets ({currentMonth})</h1>

      <section className="mt-6 rounded border p-4">
        <div className="text-xs uppercase opacity-60">
          Safe to Spend Today ({summary.daysRemaining} days left)
        </div>
        <div className="mt-1 font-mono text-2xl font-semibold">
          {formatLKR(summary.safeToSpendTodayMinor)}
        </div>
        <div className="mt-1 text-xs opacity-60">
          Remaining: {formatLKR(summary.totalRemainingMinor)} of{" "}
          {formatLKR(summary.totalLimitMinor)} budgeted
        </div>
      </section>

      <ul className="mt-6 flex flex-col gap-2">
        {summary.categories.length === 0 && (
          <li className="text-sm opacity-60">No budgets set for {currentMonth}.</li>
        )}
        {summary.categories.map((item) => {
          const budgetId = budgetIdByCategory.get(item.categoryId);
          return (
            <li
              key={item.categoryId}
              className="flex items-center justify-between rounded border p-3"
            >
              <div>
                <div className="font-medium">
                  {categoryMap.get(item.categoryId) ?? "Unknown"}
                </div>
                <div className="text-xs opacity-60">
                  Spent {formatLKR(item.spentMinor)} / {formatLKR(item.limitMinor)} (
                  {item.percentUsed}%) • Remaining {formatLKR(item.remainingMinor)}
                </div>
              </div>
              {budgetId && <DeleteBudgetButton id={budgetId} />}
            </li>
          );
        })}
      </ul>

      <BudgetForm categories={expenseCategories} defaultMonth={currentMonth} />
    </main>
  );
}