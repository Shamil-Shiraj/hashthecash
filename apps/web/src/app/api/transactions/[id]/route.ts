import { headers } from "next/headers";
import { NextResponse } from "next/server";
import { and, eq, inArray, isNull, ne } from "drizzle-orm";
import { z } from "zod";
import { auth } from "@/lib/auth";
import { db } from "@/db";
import { accounts, categories, transactions } from "@/db/schema";
import {
  createTransactionSchema,
  updateTransactionSchema,
} from "@hashthecash/shared-validation";
import { accountBalance } from "@hashthecash/shared-finance";
import { formatMinorLK } from "@/lib/ui/thecash";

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
    return NextResponse.json({ error: ["Invalid transaction ID"] }, { status: 400 });
  }

  const body = await req.json().catch(() => null);
  const parsedPatch = updateTransactionSchema.safeParse(body);
  if (!parsedPatch.success) {
    return NextResponse.json(
      { error: parsedPatch.error.issues.map((i) => i.message) },
      { status: 400 }
    );
  }

  // 1. Fetch existing active transaction owned by this user
  const [existing] = await db
    .select()
    .from(transactions)
    .where(
      and(
        eq(transactions.id, id),
        eq(transactions.userId, userId),
        isNull(transactions.deletedAt)
      )
    );

  if (!existing) {
    return NextResponse.json({ error: ["Transaction not found"] }, { status: 404 });
  }

  const patch = parsedPatch.data;
  const nextType = patch.type ?? existing.type;

  // 2. Merge existing state with incoming patch and validate complete invariants
  const mergedCandidate =
    nextType === "transfer"
      ? {
          type: "transfer" as const,
          amountMinor: patch.amountMinor ?? existing.amountMinor,
          accountId: patch.accountId ?? existing.accountId,
          toAccountId:
            patch.toAccountId !== undefined ? patch.toAccountId : existing.toAccountId,
          categoryId: null,
          date: patch.date ?? existing.date,
          payee: patch.payee !== undefined ? patch.payee : existing.payee,
          note: patch.note !== undefined ? patch.note : existing.note,
        }
      : {
          type: nextType,
          amountMinor: patch.amountMinor ?? existing.amountMinor,
          accountId: patch.accountId ?? existing.accountId,
          categoryId:
            patch.categoryId !== undefined ? patch.categoryId : existing.categoryId,
          toAccountId: null,
          date: patch.date ?? existing.date,
          payee: patch.payee !== undefined ? patch.payee : existing.payee,
          note: patch.note !== undefined ? patch.note : existing.note,
        };

  const validatedFull = createTransactionSchema.safeParse(mergedCandidate);
  if (!validatedFull.success) {
    return NextResponse.json(
      { error: validatedFull.error.issues.map((i) => i.message) },
      { status: 400 }
    );
  }

  const data = validatedFull.data;

  // 3. Verify account ownership
  const accountIdsToCheck =
    data.type === "transfer" ? [data.accountId, data.toAccountId] : [data.accountId];

  const ownedAccounts = await db
    .select({
      id: accounts.id,
      name: accounts.name,
      type: accounts.type,
      openingBalanceMinor: accounts.openingBalanceMinor,
    })
    .from(accounts)
    .where(
      and(
        eq(accounts.userId, userId),
        inArray(accounts.id, accountIdsToCheck),
        isNull(accounts.deletedAt)
      )
    );

  if (ownedAccounts.length !== accountIdsToCheck.length) {
    return NextResponse.json(
      { error: ["One or more selected accounts were not found"] },
      { status: 400 }
    );
  }

  // 4. Prevent expenses or outgoing transfers from overdrafting non-credit accounts
  if (data.type === "expense" || data.type === "transfer") {
    const sourceAcc = ownedAccounts.find((a) => a.id === data.accountId);
    if (sourceAcc && sourceAcc.type !== "credit_card") {
      const otherTxs = await db
        .select({
          type: transactions.type,
          amountMinor: transactions.amountMinor,
          accountId: transactions.accountId,
          toAccountId: transactions.toAccountId,
          date: transactions.date,
        })
        .from(transactions)
        .where(
          and(
            eq(transactions.userId, userId),
            isNull(transactions.deletedAt),
            ne(transactions.id, id)
          )
        );

      const availableBal = accountBalance(
        sourceAcc.id,
        Number(sourceAcc.openingBalanceMinor),
        otherTxs.map((t) => ({
          ...t,
          amountMinor: Number(t.amountMinor),
        }))
      );

      if (data.amountMinor > availableBal) {
        return NextResponse.json(
          {
            error: [
              `Insufficient balance in ${sourceAcc.name} (Rs ${formatMinorLK(Math.max(0, availableBal))} available).`,
            ],
          },
          { status: 400 }
        );
      }
    }
  }

  // 5. Verify category ownership and type match for income/expense
  if (data.type !== "transfer") {
    const [category] = await db
      .select({ id: categories.id, type: categories.type })
      .from(categories)
      .where(
        and(
          eq(categories.id, data.categoryId),
          eq(categories.userId, userId),
          isNull(categories.deletedAt)
        )
      );

    if (!category) {
      return NextResponse.json({ error: ["Category not found"] }, { status: 400 });
    }

    if (category.type !== data.type) {
      return NextResponse.json(
        {
          error: [
            `Category type (${category.type}) does not match transaction type (${data.type})`,
          ],
        },
        { status: 400 }
      );
    }
  }

  // 6. Persist update and bump updatedAt
  const [updated] = await db
    .update(transactions)
    .set({
      type: data.type,
      amountMinor: data.amountMinor,
      accountId: data.accountId,
      toAccountId: data.type === "transfer" ? data.toAccountId : null,
      categoryId: data.type !== "transfer" ? data.categoryId : null,
      date: data.date,
      payee: data.payee ?? null,
      note: data.note ?? null,
      updatedAt: new Date(),
    })
    .where(
      and(
        eq(transactions.id, id),
        eq(transactions.userId, userId),
        isNull(transactions.deletedAt)
      )
    )
    .returning();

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
    return NextResponse.json({ error: ["Invalid transaction ID"] }, { status: 400 });
  }

  const now = new Date();
  const [deleted] = await db
    .update(transactions)
    .set({ deletedAt: now, updatedAt: now })
    .where(
      and(
        eq(transactions.id, id),
        eq(transactions.userId, userId),
        isNull(transactions.deletedAt)
      )
    )
    .returning({ id: transactions.id });

  if (!deleted) {
    return NextResponse.json({ error: ["Transaction not found"] }, { status: 404 });
  }

  return NextResponse.json({ deleted: true, id: deleted.id });
}