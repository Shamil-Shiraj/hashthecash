import { headers } from "next/headers";
import { redirect } from "next/navigation";
import Link from "next/link";
import { and, eq, isNull } from "drizzle-orm";
import { auth } from "@/lib/auth";
import { db } from "@/db";
import { accounts } from "@/db/schema";
import { formatLKR } from "@hashthecash/shared-finance";
import { CreateAccountForm } from "@/app/accounts/create-account-form";

export default async function AccountsPage() {
  const session = await auth.api.getSession({ headers: await headers() });
  if (!session) redirect("/login");

  const rows = await db
    .select()
    .from(accounts)
    .where(and(eq(accounts.userId, session.user.id), isNull(accounts.deletedAt)))
    .orderBy(accounts.createdAt);

  return (
    <main className="mx-auto mt-12 max-w-xl p-4">
      <Link href="/" className="text-sm underline">Home</Link>
      <h1 className="mt-4 text-2xl font-semibold">Accounts</h1>

      <ul className="mt-6 flex flex-col gap-2">
        {rows.length === 0 && <li className="text-sm">No accounts yet.</li>}
        {rows.map((a) => (
          <li key={a.id} className="flex justify-between rounded border p-3">
            <span>{a.name} <span className="text-sm opacity-60">({a.type})</span></span>
            <span>{formatLKR(a.openingBalanceMinor)}</span>
          </li>
        ))}
      </ul>

      <CreateAccountForm />
    </main>
  );
}