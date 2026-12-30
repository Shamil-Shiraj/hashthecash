import { NextRequest, NextResponse } from "next/server";
import { and, asc, eq, isNull } from "drizzle-orm";
import { db } from "@/db";
import { recurringRules } from "@/db/schema";
import { auth } from "@/lib/auth";
import { createRecurringRuleSchema } from "@hashthecash/shared-validation";

export async function GET(req: NextRequest) {
  const session = await auth.api.getSession({ headers: req.headers });
  if (!session?.user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const rows = await db
    .select()
    .from(recurringRules)
    .where(
      and(
        eq(recurringRules.userId, session.user.id),
        isNull(recurringRules.deletedAt)
      )
    )
    .orderBy(asc(recurringRules.nextRunDate));

  return NextResponse.json({ items: rows });
}

export async function POST(req: NextRequest) {
  const session = await auth.api.getSession({ headers: req.headers });
  if (!session?.user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const body = await req.json();
  const parsed = createRecurringRuleSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: "Invalid recurring rule", details: parsed.error.flatten() },
      { status: 400 }
    );
  }

  const data = parsed.data;
  const [created] = await db
    .insert(recurringRules)
    .values({
      userId: session.user.id,
      type: data.type,
      amountMinor: data.amountMinor,
      accountId: data.accountId,
      toAccountId: data.type === "transfer" ? data.toAccountId ?? null : null,
      categoryId: data.type === "transfer" ? null : data.categoryId ?? null,
      payee: data.payee ?? null,
      note: data.note ?? null,
      frequency: data.frequency,
      nextRunDate: data.nextRunDate,
      isActive: true,
    })
    .returning();

  return NextResponse.json(created, { status: 201 });
}