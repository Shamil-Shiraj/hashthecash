import { headers } from "next/headers";
import { NextResponse } from "next/server";
import { and, desc, eq, inArray, isNull } from "drizzle-orm";
import { auth } from "@/lib/auth";
import { db } from "@/db";
import { accounts, categories, transactions } from "@/db/schema";
import { createTransactionSchema } from "@hashthecash/shared-validation";

async function getUserId() {
  const session = await auth.api.getSession({ headers: await headers() });
  return session?.user.id ?? null;
}

export async function GET() {
  const userId = await getUserId();
  if (!userId) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const rows = await db
    .select()
    .from(transactions)
    .where(and(eq(transactions.userId, userId), isNull(transactions.deletedAt)))
    .orderBy(desc(transactions.date), desc(transactions.createdAt));

  return NextResponse.json(rows);
}

export async function POST(req: Request) {
  const userId = await getUserId();
  if (!userId) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const body = await req.json().catch(() => null);
  const parsed = createTransactionSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues.map((i) => i.message) },
      { status: 400 }
    );
  }

  const data = parsed.data;

  // 1. Verify account ownership (both accountId and toAccountId if transfer)
  const accountIdsToCheck =
    data.type === "transfer" ? [data.accountId, data.toAccountId] : [data.accountId];

  const ownedAccounts = await db
    .select({ id: accounts.id })
    .from(accounts)
    .where(
      and(
        eq(accounts.userId, userId),
        inArray(accounts.id, accountIdsToCheck),
        isNull(accounts.deletedAt)
      )
    );

  if (ownedAccounts.length !== accountIdsToCheck.length) {
    return NextResponse.json(
      { error: ["One or more selected accounts were not found"] },
      { status: 400 }
    );
  }

  // 2. For income/expense, verify category ownership and matching type
  if (data.type !== "transfer") {
    const [category] = await db
      .select({ id: categories.id, type: categories.type })
      .from(categories)
      .where(
        and(
          eq(categories.id, data.categoryId),
          eq(categories.userId, userId),
          isNull(categories.deletedAt)
        )
      );

    if (!category) {
      return NextResponse.json(
        { error: ["Category not found"] },
        { status: 400 }
      );
    }

    if (category.type !== data.type) {
      return NextResponse.json(
        { error: [`Category type (${category.type}) does not match transaction type (${data.type})`] },
        { status: 400 }
      );
    }
  }

  // 3. Insert with server-enforced userId and explicit nulls for unused fields
  const [row] = await db
    .insert(transactions)
    .values({
      userId,
      type: data.type,
      amountMinor: data.amountMinor,
      accountId: data.accountId,
      toAccountId: data.type === "transfer" ? data.toAccountId : null,
      categoryId: data.type !== "transfer" ? data.categoryId : null,
      date: data.date,
      payee: data.payee ?? null,
      note: data.note ?? null,
    })
    .returning();

  return NextResponse.json(row, { status: 201 });
}