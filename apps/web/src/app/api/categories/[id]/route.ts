import { headers } from "next/headers";
import { NextResponse } from "next/server";
import { and, eq, isNull } from "drizzle-orm";
import { z } from "zod";
import { auth } from "@/lib/auth";
import { db } from "@/db";
import { budgets, categories, transactions } from "@/db/schema";
import { updateCategorySchema } from "@hashthecash/shared-validation";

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
    return NextResponse.json({ error: ["Invalid category ID"] }, { status: 400 });
  }

  const body = await req.json().catch(() => null);
  const parsed = updateCategorySchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues.map((i) => i.message) },
      { status: 400 }
    );
  }

  const { parentId } = parsed.data;
  if (parentId === id) {
    return NextResponse.json(
      { error: ["Category cannot be its own parent"] },
      { status: 400 }
    );
  }

  if (parentId) {
    const [parent] = await db
      .select({ id: categories.id })
      .from(categories)
      .where(
        and(
          eq(categories.id, parentId),
          eq(categories.userId, userId),
          isNull(categories.deletedAt)
        )
      );

    if (!parent) {
      return NextResponse.json(
        { error: ["Parent category not found"] },
        { status: 400 }
      );
    }
  }

  const [updated] = await db
    .update(categories)
    .set({
      ...parsed.data,
      updatedAt: new Date(),
    })
    .where(
      and(
        eq(categories.id, id),
        eq(categories.userId, userId),
        isNull(categories.deletedAt)
      )
    )
    .returning();

  if (!updated) {
    return NextResponse.json({ error: ["Category not found"] }, { status: 404 });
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
    return NextResponse.json({ error: ["Invalid category ID"] }, { status: 400 });
  }

  const [[linkedTx], [linkedBudget]] = await Promise.all([
    db
      .select({ id: transactions.id })
      .from(transactions)
      .where(
        and(
          eq(transactions.userId, userId),
          eq(transactions.categoryId, id),
          isNull(transactions.deletedAt)
        )
      )
      .limit(1),
    db
      .select({ id: budgets.id })
      .from(budgets)
      .where(
        and(
          eq(budgets.userId, userId),
          eq(budgets.categoryId, id),
          isNull(budgets.deletedAt)
        )
      )
      .limit(1),
  ]);

  if (linkedTx || linkedBudget) {
    return NextResponse.json(
      {
        error: [
          "Cannot delete a category that still has active transactions or budgets.",
        ],
      },
      { status: 409 }
    );
  }

  const now = new Date();
  const [deleted] = await db
    .update(categories)
    .set({ deletedAt: now, updatedAt: now })
    .where(
      and(
        eq(categories.id, id),
        eq(categories.userId, userId),
        isNull(categories.deletedAt)
      )
    )
    .returning({ id: categories.id });

  if (!deleted) {
    return NextResponse.json({ error: ["Category not found"] }, { status: 404 });
  }

  return NextResponse.json({ deleted: true, id: deleted.id });
}