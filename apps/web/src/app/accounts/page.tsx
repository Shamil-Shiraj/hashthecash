import { headers } from "next/headers";
import { redirect } from "next/navigation";
import Link from "next/link";
import { and, eq, isNull } from "drizzle-orm";
import { auth } from "@/lib/auth";
import { db } from "@/db";
import { accounts, transactions } from "@/db/schema";
import { accountBalance } from "@hashthecash/shared-finance";
import { CreateAccountForm } from "@/app/accounts/create-account-form";
import { AccountRow } from "@/app/accounts/account-row";

export default async function AccountsPage() {
  const session = await auth.api.getSession({ headers: await headers() });
  if (!session) redirect("/login");

  const userId = session.user.id;

  const [userAccounts, userTxs] = await Promise.all([
    db
      .select()
      .from(accounts)
      .where(and(eq(accounts.userId, userId), isNull(accounts.deletedAt)))
      .orderBy(accounts.createdAt),
    db
      .select({
        type: transactions.type,
        amountMinor: transactions.amountMinor,
        accountId: transactions.accountId,
        toAccountId: transactions.toAccountId,
      })
      .from(transactions)
      .where(and(eq(transactions.userId, userId), isNull(transactions.deletedAt))),
  ]);

  return (
    <main className="mx-auto mt-12 max-w-xl p-4">
      <Link href="/" className="text-sm underline">
        Home
      </Link>
      <h1 className="mt-4 text-2xl font-semibold">Accounts</h1>

      <ul className="mt-6 flex flex-col gap-2">
        {userAccounts.length === 0 && <li className="text-sm">No accounts yet.</li>}
        {userAccounts.map((a) => {
          const currentMinor = accountBalance(a.id, a.openingBalanceMinor, userTxs);
          return (
            <AccountRow
              key={a.id}
              account={{
                id: a.id,
                name: a.name,
                type: a.type,
                openingBalanceMinor: a.openingBalanceMinor,
              }}
              currentMinor={currentMinor}
            />
          );
        })}
      </ul>

      <CreateAccountForm />
    </main>
  );
}