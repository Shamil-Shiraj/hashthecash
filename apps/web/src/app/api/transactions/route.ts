import { headers } from "next/headers";
import { NextResponse } from "next/server";
import {
  and,
  desc,
  eq,
  gte,
  ilike,
  inArray,
  isNull,
  lte,
  or,
  type SQL,
} from "drizzle-orm";
import { z } from "zod";
import { auth } from "@/lib/auth";
import { db } from "@/db";
import { accounts, categories, transactions } from "@/db/schema";
import {
  createTransactionSchema,
  TRANSACTION_TYPES,
} from "@hashthecash/shared-validation";
import { accountBalance } from "@hashthecash/shared-finance";
import { formatMinorLK } from "@/lib/ui/thecash";

const listTransactionsQuerySchema = z.object({
  month: z
    .string()
    .regex(/^\d{4}-\d{2}$/, "Month must be YYYY-MM")
    .optional(),
  accountId: z.string().uuid("Invalid accountId").optional(),
  categoryId: z.string().uuid("Invalid categoryId").optional(),
  type: z.enum(TRANSACTION_TYPES).optional(),
  q: z.string().trim().max(100).optional(),
  limit: z.coerce.number().int().min(1).max(200).default(100),
});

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
  const rawQuery = {
    month: searchParams.get("month") ?? undefined,
    accountId: searchParams.get("accountId") ?? undefined,
    categoryId: searchParams.get("categoryId") ?? undefined,
    type: searchParams.get("type") ?? undefined,
    q: searchParams.get("q") ?? undefined,
    limit: searchParams.get("limit") ?? undefined,
  };

  const parsedQuery = listTransactionsQuerySchema.safeParse(rawQuery);
  if (!parsedQuery.success) {
    return NextResponse.json(
      { error: parsedQuery.error.issues.map((i) => i.message) },
      { status: 400 }
    );
  }

  const { month, accountId, categoryId, type, q, limit } = parsedQuery.data;

  const filters: SQL[] = [
    eq(transactions.userId, userId),
    isNull(transactions.deletedAt),
  ];

  if (month) {
    filters.push(gte(transactions.date, `${month}-01`));
    filters.push(lte(transactions.date, `${month}-31`));
  }

  if (accountId) {
    const accountMatch = or(
      eq(transactions.accountId, accountId),
      eq(transactions.toAccountId, accountId)
    );
    if (accountMatch) filters.push(accountMatch);
  }

  if (categoryId) {
    filters.push(eq(transactions.categoryId, categoryId));
  }

  if (type) {
    filters.push(eq(transactions.type, type));
  }

  if (q && q.length > 0) {
    const escaped = q.replace(/[%_\\]/g, "\\$&");
    const searchMatch = or(
      ilike(transactions.payee, `%${escaped}%`),
      ilike(transactions.note, `%${escaped}%`)
    );
    if (searchMatch) filters.push(searchMatch);
  }

  const rows = await db
    .select()
    .from(transactions)
    .where(and(...filters))
    .orderBy(desc(transactions.date), desc(transactions.createdAt))
    .limit(limit);

  return NextResponse.json(rows);
}

export async function POST(req: Request) {
  const userId = await getUserId();
  if (!userId) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const body = await req.json().catch(() => null);
  const parsed = createTransactionSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues.map((i) => i.message) },
      { status: 400 }
    );
  }

  const data = parsed.data;

  // 1. Verify account ownership (both accountId and toAccountId if transfer)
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

  // 2. Prevent expenses or outgoing transfers from overdrafting non-credit accounts
  if (data.type === "expense" || data.type === "transfer") {
    const sourceAcc = ownedAccounts.find((a) => a.id === data.accountId);
    if (sourceAcc && sourceAcc.type !== "credit_card") {
      const existingTxs = await db
        .select({
          type: transactions.type,
          amountMinor: transactions.amountMinor,
          accountId: transactions.accountId,
          toAccountId: transactions.toAccountId,
          date: transactions.date,
        })
        .from(transactions)
        .where(
          and(eq(transactions.userId, userId), isNull(transactions.deletedAt))
        );

      const currentBal = accountBalance(
        sourceAcc.id,
        Number(sourceAcc.openingBalanceMinor),
        existingTxs.map((t) => ({
          ...t,
          amountMinor: Number(t.amountMinor),
        }))
      );

      if (data.amountMinor > currentBal) {
        return NextResponse.json(
          {
            error: [
              `Insufficient balance in ${sourceAcc.name} (Rs ${formatMinorLK(Math.max(0, currentBal))} available).`,
            ],
          },
          { status: 400 }
        );
      }
    }
  }

  // 3. For income/expense, verify category ownership and matching type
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
      return NextResponse.json(
        { error: ["Category not found"] },
        { status: 400 }
      );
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

  // 4. Insert with server-enforced userId and explicit nulls for unused fields
  const [row] = await db
    .insert(transactions)
    .values({
      userId,
      type: data.type,
      amountMinor: data.amountMinor,
      accountId: data.accountId,
      toAccountId: data.type === "transfer" ? data.toAccountId : null,
      categoryId: data.type !== "transfer" ? data.categoryId : null,
      date: data.date,
      payee: data.payee ?? null,
      note: data.note ?? null,
    })
    .returning();

  return NextResponse.json(row, { status: 201 });
}