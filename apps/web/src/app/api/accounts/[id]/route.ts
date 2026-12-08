import { headers } from "next/headers";
import { NextResponse } from "next/server";
import { and, eq, isNull, or } from "drizzle-orm";
import { z } from "zod";
import { auth } from "@/lib/auth";
import { db } from "@/db";
import { accounts, transactions } from "@/db/schema";
import { updateAccountSchema } from "@hashthecash/shared-validation";

const uuidSchema = z.string().uuid();

async function getUserId() {
  const session = await auth.api.getSession({ headers: await headers() });
  return session?.user.id ?? null;
}

export async function PATCH(
  req: Request,
  context: { params: Promise<{ id: string }> }
) {
  const userId = await getUserId();
  if (!userId) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const { id } = await context.params;
  if (!uuidSchema.safeParse(id).success) {
    return NextResponse.json({ error: ["Invalid account ID"] }, { status: 400 });
  }

  const body = await req.json().catch(() => null);
  const parsed = updateAccountSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues.map((i) => i.message) },
      { status: 400 }
    );
  }

  const [updated] = await db
    .update(accounts)
    .set({
      ...parsed.data,
      updatedAt: new Date(),
    })
    .where(
      and(
        eq(accounts.id, id),
        eq(accounts.userId, userId),
        isNull(accounts.deletedAt)
      )
    )
    .returning();

  if (!updated) {
    return NextResponse.json({ error: ["Account not found"] }, { status: 404 });
  }

  return NextResponse.json(updated);
}

export async function DELETE(
  _req: Request,
  context: { params: Promise<{ id: string }> }
) {
  const userId = await getUserId();
  if (!userId) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const { id } = await context.params;
  if (!uuidSchema.safeParse(id).success) {
    return NextResponse.json({ error: ["Invalid account ID"] }, { status: 400 });
  }

  // Block soft-delete if any active transaction references this account
  const [linkedTx] = await db
    .select({ id: transactions.id })
    .from(transactions)
    .where(
      and(
        eq(transactions.userId, userId),
        isNull(transactions.deletedAt),
        or(eq(transactions.accountId, id), eq(transactions.toAccountId, id))
      )
    )
    .limit(1);

  if (linkedTx) {
    return NextResponse.json(
      {
        error: [
          "Cannot delete an account that still has active transactions. Delete or reassign those transactions first.",
        ],
      },
      { status: 409 }
    );
  }

  const now = new Date();
  const [deleted] = await db
    .update(accounts)
    .set({ deletedAt: now, updatedAt: now })
    .where(
      and(
        eq(accounts.id, id),
        eq(accounts.userId, userId),
        isNull(accounts.deletedAt)
      )
    )
    .returning({ id: accounts.id });

  if (!deleted) {
    return NextResponse.json({ error: ["Account not found"] }, { status: 404 });
  }

  return NextResponse.json({ deleted: true, id: deleted.id });
}