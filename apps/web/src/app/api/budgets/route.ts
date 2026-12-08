import { headers } from "next/headers";
import { NextResponse } from "next/server";
import { and, asc, eq, isNull } from "drizzle-orm";
import { z } from "zod";
import { auth } from "@/lib/auth";
import { db } from "@/db";
import { budgets, categories } from "@/db/schema";
import { upsertBudgetSchema } from "@hashthecash/shared-validation";

const monthSchema = z.string().regex(/^\d{4}-\d{2}$/, "Month must be YYYY-MM");

async function getUserId() {
  const session = await auth.api.getSession({ headers: await headers() });
  return session?.user.id ?? null;
}

export async function GET(req: Request) {
  const userId = await getUserId();
  if (!userId) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const { searchParams } = new URL(req.url);
  const rawMonth = searchParams.get("month") ?? new Date().toISOString().slice(0, 7);
  const parsedMonth = monthSchema.safeParse(rawMonth);
  if (!parsedMonth.success) {
    return NextResponse.json(
      { error: parsedMonth.error.issues.map((i) => i.message) },
      { status: 400 }
    );
  }

  const rows = await db
    .select()
    .from(budgets)
    .where(
      and(
        eq(budgets.userId, userId),
        eq(budgets.month, parsedMonth.data),
        isNull(budgets.deletedAt)
      )
    )
    .orderBy(asc(budgets.createdAt));

  return NextResponse.json(rows);
}

export async function POST(req: Request) {
  const userId = await getUserId();
  if (!userId) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const body = await req.json().catch(() => null);
  const parsed = upsertBudgetSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues.map((i) => i.message) },
      { status: 400 }
    );
  }

  const { categoryId, month, limitMinor } = parsed.data;

  // 1. Verify category ownership and ensure it is an expense category
  const [category] = await db
    .select({ id: categories.id, type: categories.type })
    .from(categories)
    .where(
      and(
        eq(categories.id, categoryId),
        eq(categories.userId, userId),
        isNull(categories.deletedAt)
      )
    );

  if (!category) {
    return NextResponse.json({ error: ["Category not found"] }, { status: 400 });
  }

  if (category.type !== "expense") {
    return NextResponse.json(
      { error: ["Budgets can only be set for expense categories"] },
      { status: 400 }
    );
  }

  // 2. Check if an active budget already exists for (userId, categoryId, month)
  const [existing] = await db
    .select({ id: budgets.id })
    .from(budgets)
    .where(
      and(
        eq(budgets.userId, userId),
        eq(budgets.categoryId, categoryId),
        eq(budgets.month, month),
        isNull(budgets.deletedAt)
      )
    );

  if (existing) {
    const [updated] = await db
      .update(budgets)
      .set({ limitMinor, updatedAt: new Date() })
      .where(eq(budgets.id, existing.id))
      .returning();

    return NextResponse.json(updated);
  }

  const [created] = await db
    .insert(budgets)
    .values({ userId, categoryId, month, limitMinor })
    .returning();

  return NextResponse.json(created, { status: 201 });
}