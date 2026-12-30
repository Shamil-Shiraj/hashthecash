import { NextRequest, NextResponse } from "next/server";
import { and, desc, eq, gte, isNull, lt } from "drizzle-orm";
import { db } from "@/db"; // adjust to your Drizzle db import
import { accounts, categories, transactions } from "@/db/schema"; // adjust path if needed
import { auth } from "@/lib/auth"; // adjust to your Better Auth import

function escapeCsv(value: unknown): string {
  const str = String(value ?? "");
  if (/[",\n\r]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

export async function GET(req: NextRequest) {
  const session = await auth.api.getSession({ headers: req.headers });
  if (!session?.user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const { searchParams } = new URL(req.url);
  const month = searchParams.get("month"); // expected format: YYYY-MM

  const conditions = [
    eq(transactions.userId, session.user.id),
    isNull(transactions.deletedAt),
  ];

  if (month && /^\d{4}-\d{2}$/.test(month)) {
    const [year, m] = month.split("-").map(Number);
    const startDate = `${year}-${String(m).padStart(2, "0")}-01`;
    const nextMonth = m === 12 ? 1 : m + 1;
    const nextYear = m === 12 ? year + 1 : year;
    const endDate = `${nextYear}-${String(nextMonth).padStart(2, "0")}-01`;

    conditions.push(gte(transactions.date, startDate));
    conditions.push(lt(transactions.date, endDate));
  }

  const rows = await db
    .select({
      date: transactions.date,
      type: transactions.type,
      amountMinor: transactions.amountMinor,
      accountName: accounts.name,
      categoryName: categories.name,
      note: transactions.note,
    })
    .from(transactions)
    .leftJoin(accounts, eq(transactions.accountId, accounts.id))
    .leftJoin(categories, eq(transactions.categoryId, categories.id))
    .where(and(...conditions))
    .orderBy(desc(transactions.date));

  const header = ["Date", "Type", "Amount (LKR)", "Account", "Category", "Note"];
  const lines = rows.map((r) =>
    [
      r.date,
      r.type,
      (r.amountMinor / 100).toFixed(2),
      r.accountName ?? "",
      r.categoryName ?? "",
      r.note ?? "",
    ]
      .map(escapeCsv)
      .join(",")
  );

  // UTF-8 BOM (\uFEFF) ensures Excel opens it cleanly
  const csv = "\uFEFF" + [header.join(","), ...lines].join("\r\n");
  const filename = month
    ? `hashthecash-transactions-${month}.csv`
    : "hashthecash-transactions-all.csv";

  return new NextResponse(csv, {
    status: 200,
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="${filename}"`,
      "Cache-Control": "no-store",
    },
  });
}