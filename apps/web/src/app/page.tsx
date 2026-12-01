import { headers } from "next/headers";
import { redirect } from "next/navigation";
import Link from "next/link";
import { auth } from "@/lib/auth";
import { SignOutButton } from "./sign-out-button";

export default async function Home() {
  const session = await auth.api.getSession({ headers: await headers() });
  if (!session) redirect("/login");

  return (
    <main className="mx-auto mt-24 max-w-xl p-4">
      <h1 className="text-2xl font-semibold">HashTheCash</h1>
      <p className="mt-2">Signed in as {session.user.email}</p>

      <nav className="mt-6 flex gap-4">
        <Link href="/accounts" className="rounded border px-4 py-2 text-sm hover:bg-neutral-50">
          Accounts
        </Link>
        <Link href="/categories" className="rounded border px-4 py-2 text-sm hover:bg-neutral-50">
          Categories
        </Link>
        <Link href="/transactions" className="rounded border px-4 py-2 text-sm hover:bg-neutral-50">
          Transactions
        </Link>
      </nav>

      <div className="mt-6">
        <SignOutButton />
      </div>
    </main>
  );
}