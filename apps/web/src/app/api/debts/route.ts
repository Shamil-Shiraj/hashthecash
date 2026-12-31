import { NextRequest, NextResponse } from "next/server";
import { and, asc, eq, isNull } from "drizzle-orm";
import { db } from "@/db";
import { accounts, debts, transactions } from "@/db/schema";
import { auth } from "@/lib/auth";
import { createDebtSchema } from "@hashthecash/shared-validation";

export async function GET(req: NextRequest) {
  const session = await auth.api.getSession({ headers: req.headers });
  if (!session?.user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const rows = await db
    .select()
    .from(debts)
    .where(and(eq(debts.userId, session.user.id), isNull(debts.deletedAt)))
    .orderBy(asc(debts.createdAt));

  return NextResponse.json({ items: rows });
}

export async function POST(req: NextRequest) {
  const session = await auth.api.getSession({ headers: req.headers });
  if (!session?.user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const body = await req.json().catch(() => null);
  const parsed = createDebtSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: "Invalid debt", details: parsed.error.flatten() },
      { status: 400 }
    );
  }

  if (parsed.data.accountId) {
    const [account] = await db
      .select({ id: accounts.id })
      .from(accounts)
      .where(
        and(
          eq(accounts.id, parsed.data.accountId),
          eq(accounts.userId, session.user.id),
          isNull(accounts.deletedAt)
        )
      );
    if (!account) {
      return NextResponse.json({ error: "Account not found" }, { status: 400 });
    }
  }

  const startDate =
    parsed.data.startDate ?? new Date().toISOString().slice(0, 10);
  const [created] = await db
    .insert(debts)
    .values({
      userId: session.user.id,
      direction: parsed.data.direction,
      personOrLender: parsed.data.personOrLender,
      principalMinor: parsed.data.principalMinor,
      paidMinor: parsed.data.paidMinor ?? 0,
      accountId: parsed.data.accountId ?? null,
      startDate,
      dueDate: parsed.data.dueDate ?? null,
      note: parsed.data.note ?? null,
    })
    .returning();

  if (parsed.data.accountId) {
    const isLending = parsed.data.direction === "owed_to_me";
    try {
      await db.insert(transactions).values({
        userId: session.user.id,
        type: isLending ? "expense" : "income",
        amountMinor: parsed.data.principalMinor,
        accountId: parsed.data.accountId,
        toAccountId: null,
        categoryId: null,
        date: startDate,
        payee: parsed.data.personOrLender,
        note:
          parsed.data.note?.trim() ||
          (isLending
            ? `Lent to ${parsed.data.personOrLender}`
            : `Borrowed from ${parsed.data.personOrLender}`),
      });
    } catch (error) {
      await db
        .update(debts)
        .set({ deletedAt: new Date(), updatedAt: new Date() })
        .where(
          and(
            eq(debts.id, created.id),
            eq(debts.userId, session.user.id),
            isNull(debts.deletedAt)
          )
        );
      throw error;
    }
  }

  return NextResponse.json(created, { status: 201 });
}
