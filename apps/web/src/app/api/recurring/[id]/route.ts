import { NextRequest, NextResponse } from "next/server";
import { and, eq, isNull } from "drizzle-orm";
import { db } from "@/db";
import { recurringRules, transactions } from "@/db/schema";
import { auth } from "@/lib/auth";
import { getNextRunDate } from "@hashthecash/shared-finance";
import { updateRecurringRuleSchema } from "@hashthecash/shared-validation";

export async function POST(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const session = await auth.api.getSession({ headers: req.headers });
  if (!session?.user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const { id } = await context.params;

  const result = await db.transaction(async (tx) => {
    const [rule] = await tx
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

    if (!rule) return null;

    const [createdTx] = await tx
      .insert(transactions)
      .values({
        userId: session.user.id,
        type: rule.type,
        amountMinor: rule.amountMinor,
        accountId: rule.accountId,
        toAccountId: rule.toAccountId,
        categoryId: rule.categoryId,
        date: rule.nextRunDate,
        payee: rule.payee,
        note: rule.note,
      })
      .returning();

    const nextDate = getNextRunDate(rule.nextRunDate, rule.frequency);
    const [updatedRule] = await tx
      .update(recurringRules)
      .set({ nextRunDate: nextDate, updatedAt: new Date() })
      .where(eq(recurringRules.id, rule.id))
      .returning();

    return { transaction: createdTx, rule: updatedRule };
  });

  if (!result) {
    return NextResponse.json({ error: "Recurring rule not found" }, { status: 404 });
  }

  return NextResponse.json(result, { status: 201 });
}

export async function PATCH(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const session = await auth.api.getSession({ headers: req.headers });
  if (!session?.user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const { id } = await context.params;
  const body = await req.json();
  const parsed = updateRecurringRuleSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: "Invalid update payload", details: parsed.error.flatten() },
      { status: 400 }
    );
  }

  const data = parsed.data;
  const [updated] = await db
    .update(recurringRules)
    .set({
      ...data,
      toAccountId:
        data.type && data.type !== "transfer" ? null : data.toAccountId,
      categoryId: data.type === "transfer" ? null : data.categoryId,
      updatedAt: new Date(),
    })
    .where(
      and(
        eq(recurringRules.id, id),
        eq(recurringRules.userId, session.user.id),
        isNull(recurringRules.deletedAt)
      )
    )
    .returning();

  if (!updated) {
    return NextResponse.json(
      { error: "Recurring rule not found" },
      { status: 404 }
    );
  }

  return NextResponse.json(updated);
}

export async function DELETE(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const session = await auth.api.getSession({ headers: req.headers });
  if (!session?.user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const { id } = await context.params;
  const [deleted] = await db
    .update(recurringRules)
    .set({ deletedAt: new Date(), isActive: false, updatedAt: new Date() })
    .where(
      and(
        eq(recurringRules.id, id),
        eq(recurringRules.userId, session.user.id),
        isNull(recurringRules.deletedAt)
      )
    )
    .returning({ id: recurringRules.id });

  if (!deleted) {
    return NextResponse.json(
      { error: "Recurring rule not found" },
      { status: 404 }
    );
  }

  return NextResponse.json({ deleted: true, id: deleted.id });
}