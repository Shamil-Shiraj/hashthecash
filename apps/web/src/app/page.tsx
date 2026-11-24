import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { auth } from "@/lib/auth";
import { SignOutButton } from "./sign-out-button";

export default async function Home() {
  const session = await auth.api.getSession({ headers: await headers() });
  if (!session) redirect("/login");

  return (
    <main className="mx-auto mt-24 max-w-xl p-4">
      <h1 className="text-2xl font-semibold">HashTheCash</h1>
      <p className="mt-2">Signed in as {session.user.email}</p>
      <div className="mt-4"><SignOutButton /></div>
    </main>
  );
}