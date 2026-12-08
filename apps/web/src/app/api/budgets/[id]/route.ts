import { headers } from "next/headers";
import { NextResponse } from "next/server";
import { and, eq, isNull } from "drizzle-orm";
import { z } from "zod";
import { auth } from "@/lib/auth";
import { db } from "@/db";
import { budgets } from "@/db/schema";

const uuidSchema = z.string().uuid();

export async function DELETE(
  _req: Request,
  context: { params: Promise<{ id: string }> }
) {
  const session = await auth.api.getSession({ headers: await headers() });
  const userId = session?.user.id;
  if (!userId) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const { id } = await context.params;
  if (!uuidSchema.safeParse(id).success) {
    return NextResponse.json({ error: ["Invalid budget ID"] }, { status: 400 });
  }

  const now = new Date();
  const [deleted] = await db
    .update(budgets)
    .set({ deletedAt: now, updatedAt: now })
    .where(
      and(
        eq(budgets.id, id),
        eq(budgets.userId, userId),
        isNull(budgets.deletedAt)
      )
    )
    .returning({ id: budgets.id });

  if (!deleted) {
    return NextResponse.json({ error: ["Budget not found"] }, { status: 404 });
  }

  return NextResponse.json({ deleted: true, id: deleted.id });
}