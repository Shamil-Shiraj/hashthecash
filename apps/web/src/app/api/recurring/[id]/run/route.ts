import { NextRequest, NextResponse } from "next/server";
import { and, eq, isNull } from "drizzle-orm";
import { db } from "@/db";
import { recurringRules, transactions } from "@/db/schema";
import { auth } from "@/lib/auth";
import { getNextRunDate } from "@hashthecash/shared-finance";

export async function POST(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const session = await auth.api.getSession({ headers: req.headers });
    if (!session?.user) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const { id } = await context.params;
    const body = await req.json().catch(() => ({}));
    const clientToday =
      typeof body?.today === "string" && /^\d{4}-\d{2}-\d{2}$/.test(body.today)
        ? body.today
        : new Date().toISOString().slice(0, 10);

    const [rule] = await db
      .select()
      .from(recurringRules)
      .where(
        and(
          eq(recurringRules.id, id),
          eq(recurringRules.userId, session.user.id),
          isNull(recurringRules.deletedAt)
        )
      )
      .limit(1);

    if (!rule) {
      return NextResponse.json(
        { error: "Recurring rule not found" },
        { status: 404 }
      );
    }

    if (rule.nextRunDate !== clientToday) {
      return NextResponse.json(
        {
          error: `The due date (${rule.nextRunDate}) is not today (${clientToday}).`,
        },
        { status: 400 }
      );
    }

    const [createdTx] = await db
      .insert(transactions)
      .values({
        userId: session.user.id,
        type: rule.type,
        amountMinor: rule.amountMinor,
        accountId: rule.accountId,
        toAccountId: rule.toAccountId,
        categoryId: rule.categoryId,
        date: clientToday,
        payee: rule.payee,
        note: rule.note,
      })
      .returning();

    const nextDate = getNextRunDate(rule.nextRunDate, rule.frequency);
    const [updatedRule] = await db
      .update(recurringRules)
      .set({ nextRunDate: nextDate, updatedAt: new Date() })
      .where(eq(recurringRules.id, rule.id))
      .returning();

    return NextResponse.json(
      { transaction: createdTx, rule: updatedRule },
      { status: 201 }
    );
  } catch (err) {
    console.error("POST /api/recurring/[id]/run failed:", err);
    return NextResponse.json(
      { error: "Failed to log recurring transaction" },
      { status: 500 }
    );
  }
}
