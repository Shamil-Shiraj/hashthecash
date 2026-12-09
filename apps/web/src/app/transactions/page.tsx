import { headers } from "next/headers";
import { redirect } from "next/navigation";
import Link from "next/link";
import { and, asc, desc, eq, isNull } from "drizzle-orm";
import { auth } from "@/lib/auth";
import { db } from "@/db";
import { accounts, categories, transactions } from "@/db/schema";
import { CreateTransactionForm } from "@/app/transactions/create-transaction-form";
import { TransactionRow } from "@/app/transactions/transaction-row";
import { SmsImportForm } from "@/app/transactions/sms-import-form";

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
    <div className="tc-app tc-laptop-app">
      <main className="mt-4 md:mt-8">
        <div className="mx-auto w-full max-w-none">
          <Link href="/" className="text-sm underline">
            Home
          </Link>
          <h1 className="mt-4 text-2xl font-semibold">Transactions</h1>

          <div className="mt-6 grid gap-8 md:grid-cols-2">
            <section>
              <h2 className="font-medium">History</h2>
              <ul className="mt-4 flex flex-col gap-2">
                {userTxs.length === 0 && (
                  <li className="text-sm">No transactions yet.</li>
                )}
                {userTxs.map((tx) => {
                  const fromName = accountMap.get(tx.accountId) ?? "Unknown";
                  const label =
                    tx.type === "transfer"
                      ? `${fromName} → ${accountMap.get(tx.toAccountId ?? "") ?? "Unknown"}`
                      : `${categoryMap.get(tx.categoryId ?? "") ?? "Uncategorized"} (${fromName})`;

                  return (
                    <TransactionRow
                      key={tx.id}
                      tx={{
                        id: tx.id,
                        type: tx.type,
                        amountMinor: tx.amountMinor,
                        date: tx.date,
                        payee: tx.payee,
                        note: tx.note,
                      }}
                      label={label}
                    />
                  );
                })}
              </ul>
            </section>

            <div className="space-y-8">
              <CreateTransactionForm
                accounts={userAccounts}
                categories={userCategories}
              />
              <SmsImportForm
                accounts={userAccounts}
                categories={userCategories}
              />
            </div>
          </div>
        </div>
      </main>
    </div>
  );
}