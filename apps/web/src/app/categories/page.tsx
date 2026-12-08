import { headers } from "next/headers";
import { redirect } from "next/navigation";
import Link from "next/link";
import { and, asc, eq, isNull } from "drizzle-orm";
import { auth } from "@/lib/auth";
import { db } from "@/db";
import { categories } from "@/db/schema";
import { CreateCategoryForm } from "@/app/categories/create-category-form";
import { CategoryRow } from "@/app/categories/category-row";

export default async function CategoriesPage() {
  const session = await auth.api.getSession({ headers: await headers() });
  if (!session) redirect("/login");

  const rows = await db
    .select()
    .from(categories)
    .where(and(eq(categories.userId, session.user.id), isNull(categories.deletedAt)))
    .orderBy(asc(categories.name));

  const expenseCategories = rows.filter((c) => c.type === "expense");
  const incomeCategories = rows.filter((c) => c.type === "income");

  return (
    <main className="mx-auto mt-12 max-w-xl p-4">
      <Link href="/" className="text-sm underline">
        Home
      </Link>
      <h1 className="mt-4 text-2xl font-semibold">Categories</h1>

      <section className="mt-6">
        <h2 className="text-sm font-medium uppercase tracking-wide opacity-60">
          Expense
        </h2>
        <ul className="mt-2 flex flex-col gap-2">
          {expenseCategories.length === 0 && (
            <li className="text-sm">No expense categories yet.</li>
          )}
          {expenseCategories.map((c) => (
            <CategoryRow
              key={c.id}
              category={{ id: c.id, name: c.name, type: c.type }}
            />
          ))}
        </ul>
      </section>

      <section className="mt-6">
        <h2 className="text-sm font-medium uppercase tracking-wide opacity-60">
          Income
        </h2>
        <ul className="mt-2 flex flex-col gap-2">
          {incomeCategories.length === 0 && (
            <li className="text-sm">No income categories yet.</li>
          )}
          {incomeCategories.map((c) => (
            <CategoryRow
              key={c.id}
              category={{ id: c.id, name: c.name, type: c.type }}
            />
          ))}
        </ul>
      </section>

      <CreateCategoryForm />
    </main>
  );
}