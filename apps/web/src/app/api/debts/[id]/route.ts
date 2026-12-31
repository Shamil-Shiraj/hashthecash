import { NextRequest, NextResponse } from "next/server";
import { and, eq, isNull } from "drizzle-orm";
import { db } from "@/db";
import { accounts, debts } from "@/db/schema";
import { auth } from "@/lib/auth";
import { updateDebtSchema } from "@hashthecash/shared-validation";

export async function PATCH(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const session = await auth.api.getSession({ headers: req.headers });
  if (!session?.user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const { id } = await context.params;
  const body = await req.json().catch(() => null);
  const parsed = updateDebtSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: "Invalid debt update", details: parsed.error.flatten() },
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
    .set({ ...parsed.data, updatedAt: new Date() })
    .where(
      and(
        eq(debts.id, id),
        eq(debts.userId, session.user.id),
        isNull(debts.deletedAt)
      )
    )
    .returning();

  if (!updated) {
    return NextResponse.json({ error: "Debt not found" }, { status: 404 });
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
    .update(debts)
    .set({ deletedAt: new Date(), updatedAt: new Date() })
    .where(
      and(
        eq(debts.id, id),
        eq(debts.userId, session.user.id),
        isNull(debts.deletedAt)
      )
    )
    .returning({ id: debts.id });

  if (!deleted) {
    return NextResponse.json({ error: "Debt not found" }, { status: 404 });
  }

  return NextResponse.json({ deleted: true, id: deleted.id });
}
