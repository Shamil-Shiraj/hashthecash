import { NextRequest, NextResponse } from "next/server";
import { and, eq, isNull, sql } from "drizzle-orm";
import { db } from "@/db";
import { goals } from "@/db/schema";
import { auth } from "@/lib/auth";
import { contributeGoalSchema } from "@hashthecash/shared-validation";

export async function POST(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const session = await auth.api.getSession({ headers: req.headers });
  if (!session?.user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const { id } = await context.params;
  const body = await req.json();
  const parsed = contributeGoalSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: "Invalid amount", details: parsed.error.flatten() },
      { status: 400 }
    );
  }

  const [updated] = await db
    .update(goals)
    .set({
      currentAmountMinor: sql`${goals.currentAmountMinor} + ${parsed.data.amountMinor}`,
      updatedAt: new Date(),
    })
    .where(
      and(
        eq(goals.id, id),
        eq(goals.userId, session.user.id),
        isNull(goals.deletedAt)
      )
    )
    .returning();

  if (!updated) {
    return NextResponse.json({ error: "Goal not found" }, { status: 404 });
  }

  return NextResponse.json(updated);
}