import { NextRequest, NextResponse } from "next/server";
import { and, eq, isNull, sql } from "drizzle-orm";
import { db } from "@/db";
import { accounts, debts, transactions } from "@/db/schema";
import { auth } from "@/lib/auth";
import { payDebtSchema } from "@hashthecash/shared-validation";

export async function POST(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const session = await auth.api.getSession({ headers: req.headers });
  if (!session?.user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const { id } = await context.params;
  const body = await req.json().catch(() => null);
  const parsed = payDebtSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: "Invalid debt payment", details: parsed.error.flatten() },
      { status: 400 }
    );
  }

  const [debt] = await db
    .select()
    .from(debts)
    .where(
      and(
        eq(debts.id, id),
        eq(debts.userId, session.user.id),
        isNull(debts.deletedAt)
      )
    );
  if (!debt) {
    return NextResponse.json({ error: "Debt not found" }, { status: 404 });
  }
  if (parsed.data.amountMinor > debt.principalMinor - debt.paidMinor) {
    return NextResponse.json(
      { error: "Payment exceeds the remaining debt balance" },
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

  const [updated] = await db
    .update(debts)
    .set({
      paidMinor: sql`${debts.paidMinor} + ${parsed.data.amountMinor}`,
      updatedAt: new Date(),
    })
    .where(
      and(
        eq(debts.id, id),
        eq(debts.userId, session.user.id),
        isNull(debts.deletedAt),
        sql`${debts.paidMinor} + ${parsed.data.amountMinor} <= ${debts.principalMinor}`
      )
    )
    .returning();

  if (!updated) {
    return NextResponse.json(
      { error: "Debt balance changed; refresh and try again" },
      { status: 409 }
    );
  }

  if (parsed.data.accountId) {
    try {
      await db.insert(transactions).values({
        userId: session.user.id,
        type: debt.direction === "owed_by_me" ? "expense" : "income",
        amountMinor: parsed.data.amountMinor,
        accountId: parsed.data.accountId,
        toAccountId: null,
        categoryId: null,
        date: parsed.data.date ?? new Date().toISOString().slice(0, 10),
        payee: debt.personOrLender,
        note: "Debt payment",
      });
    } catch (error) {
      await db
        .update(debts)
        .set({
          paidMinor: sql`${debts.paidMinor} - ${parsed.data.amountMinor}`,
          updatedAt: new Date(),
        })
        .where(
          and(
            eq(debts.id, id),
            eq(debts.userId, session.user.id),
            sql`${debts.paidMinor} >= ${parsed.data.amountMinor}`
          )
        );
      throw error;
    }
  }

  return NextResponse.json(updated);
}
