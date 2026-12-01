import { headers } from "next/headers";
import { redirect } from "next/navigation";
import Link from "next/link";
import { and, asc, desc, eq, isNull } from "drizzle-orm";
import { auth } from "@/lib/auth";
import { db } from "@/db";
import { accounts, categories, transactions } from "@/db/schema";
import { formatLKR } from "@hashthecash/shared-finance";
import { CreateTransactionForm } from "@/app/transactions/create-transaction-form";

export default async function TransactionsPage() {
  const session = await auth.api.getSession({ headers: await headers() });
  if (!session) redirect("/login");

  const userId = session.user.id;

  const [userAccounts, userCategories, userTxs] = await Promise.all([
    db
      .select({ id: accounts.id, name: accounts.name })
      .from(accounts)
      .where(and(eq(accounts.userId, userId), isNull(accounts.deletedAt)))
      .orderBy(asc(accounts.createdAt)),
    db
      .select({ id: categories.id, name: categories.name, type: categories.type })
      .from(categories)
      .where(and(eq(categories.userId, userId), isNull(categories.deletedAt)))
      .orderBy(asc(categories.name)),
    db
      .select()
      .from(transactions)
      .where(and(eq(transactions.userId, userId), isNull(transactions.deletedAt)))
      .orderBy(desc(transactions.date), desc(transactions.createdAt)),
  ]);

  const accountMap = new Map(userAccounts.map((a) => [a.id, a.name]));
  const categoryMap = new Map(userCategories.map((c) => [c.id, c.name]));

  return (
    <main className="mx-auto mt-12 max-w-xl p-4">
      <Link href="/" className="text-sm underline">
        Home
      </Link>
      <h1 className="mt-4 text-2xl font-semibold">Transactions</h1>

      <ul className="mt-6 flex flex-col gap-2">
        {userTxs.length === 0 && <li className="text-sm">No transactions yet.</li>}
        {userTxs.map((tx) => {
          const fromName = accountMap.get(tx.accountId) ?? "Unknown";
          const label =
            tx.type === "transfer"
              ? `${fromName} → ${accountMap.get(tx.toAccountId ?? "") ?? "Unknown"}`
              : `${categoryMap.get(tx.categoryId ?? "") ?? "Uncategorized"} (${fromName})`;

          return (
            <li key={tx.id} className="flex justify-between rounded border p-3">
              <div>
                <div className="font-medium">
                  {label}{" "}
                  <span className="text-xs uppercase opacity-60">[{tx.type}]</span>
                </div>
                <div className="text-xs opacity-60">
                  {tx.date}
                  {tx.payee ? ` • ${tx.payee}` : ""}
                  {tx.note ? ` — ${tx.note}` : ""}
                </div>
              </div>
              <span className="font-mono">{formatLKR(tx.amountMinor)}</span>
            </li>
          );
        })}
      </ul>

      <CreateTransactionForm accounts={userAccounts} categories={userCategories} />
    </main>
  );
}