import { headers } from "next/headers";
import { NextResponse } from "next/server";
import { and, asc, eq, isNull } from "drizzle-orm";
import { auth } from "@/lib/auth";
import { db } from "@/db";
import { categories } from "@/db/schema";
import { createCategorySchema } from "@hashthecash/shared-validation";

async function getUserId() {
  const session = await auth.api.getSession({ headers: await headers() });
  return session?.user.id ?? null;
}

export async function GET() {
  const userId = await getUserId();
  if (!userId) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const rows = await db
    .select()
    .from(categories)
    .where(and(eq(categories.userId, userId), isNull(categories.deletedAt)))
    .orderBy(asc(categories.type), asc(categories.name));

  return NextResponse.json(rows);
}

export async function POST(req: Request) {
  const userId = await getUserId();
  if (!userId) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const body = await req.json().catch(() => null);
  const parsed = createCategorySchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues.map((i) => i.message) },
      { status: 400 }
    );
  }

  // If parentId is provided, ensure it belongs to this user and matches the category type
  if (parsed.data.parentId) {
    const [parent] = await db
      .select({ id: categories.id, type: categories.type })
      .from(categories)
      .where(
        and(
          eq(categories.id, parsed.data.parentId),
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

    if (parent.type !== parsed.data.type) {
      return NextResponse.json(
        { error: ["Subcategory type must match parent category type"] },
        { status: 400 }
      );
    }
  }

  const [row] = await db
    .insert(categories)
    .values({ ...parsed.data, userId })
    .returning();

  return NextResponse.json(row, { status: 201 });
}