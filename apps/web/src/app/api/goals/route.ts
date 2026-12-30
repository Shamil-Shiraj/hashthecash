import { NextRequest, NextResponse } from "next/server";
import { and, asc, eq, isNull } from "drizzle-orm";
import { db } from "@/db";
import { goals } from "@/db/schema";
import { auth } from "@/lib/auth";
import { createGoalSchema } from "@hashthecash/shared-validation";

export async function GET(req: NextRequest) {
  const session = await auth.api.getSession({ headers: req.headers });
  if (!session?.user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const rows = await db
    .select()
    .from(goals)
    .where(and(eq(goals.userId, session.user.id), isNull(goals.deletedAt)))
    .orderBy(asc(goals.createdAt));

  return NextResponse.json({ items: rows });
}

export async function POST(req: NextRequest) {
  const session = await auth.api.getSession({ headers: req.headers });
  if (!session?.user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const body = await req.json();
  const parsed = createGoalSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: "Invalid goal", details: parsed.error.flatten() },
      { status: 400 }
    );
  }

  const [created] = await db
    .insert(goals)
    .values({
      userId: session.user.id,
      name: parsed.data.name,
      targetAmountMinor: parsed.data.targetAmountMinor,
      currentAmountMinor: parsed.data.currentAmountMinor ?? 0,
      accountId: parsed.data.accountId ?? null,
      targetDate: parsed.data.targetDate ?? null,
    })
    .returning();

  return NextResponse.json(created, { status: 201 });
}