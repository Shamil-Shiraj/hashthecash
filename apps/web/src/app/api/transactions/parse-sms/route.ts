import { headers } from "next/headers";
import { NextResponse } from "next/server";
import { and, asc, eq, isNull } from "drizzle-orm";
import { auth } from "@/lib/auth";
import { db } from "@/db";
import { accounts, categories } from "@/db/schema";
import { parseBankSms } from "@hashthecash/shared-finance";
import { parseSmsSchema } from "@hashthecash/shared-validation";

const CATEGORY_KEYWORDS: Array<{ keywords: RegExp; categoryHint: RegExp }> = [
  {
    keywords: /\b(keells|cargills|glomark|arpico|laugfs\s*super|spar)\b/i,
    categoryHint: /grocer|food|supermarket/i,
  },
  {
    keywords: /\b(pickme\s*food|uber\s*eats|kfc|mcdonald|pizza\s*hut|domino|cafe|restaurant|bakery)\b/i,
    categoryHint: /food|dining|restaurant/i,
  },
  {
    keywords: /\b(pickme|uber|fuel|ceypetco|ioc|lanka\s*ioc|expressway)\b/i,
    categoryHint: /transport|fuel|travel/i,
  },
  {
    keywords: /\b(dialog|mobitel|slt|hutch|airtel|ceb|leco|water\s*board)\b/i,
    categoryHint: /bill|utilit|telecom|internet/i,
  },
  {
    keywords: /\b(salary|payroll|allowance|stipend)\b/i,
    categoryHint: /salary|income|wage/i,
  },
];

function suggestCategoryId(
  payee: string | null,
  rawText: string,
  userCategories: Array<{ id: string; name: string; type: "income" | "expense" }>,
  txType: "income" | "expense"
): string | null {
  const matchingType = userCategories.filter((c) => c.type === txType);
  if (matchingType.length === 0) return null;

  const haystack = `${payee ?? ""} ${rawText}`;
  for (const rule of CATEGORY_KEYWORDS) {
    if (rule.keywords.test(haystack)) {
      const hit = matchingType.find((c) => rule.categoryHint.test(c.name));
      if (hit) return hit.id;
    }
  }

  return matchingType[0].id;
}

export async function POST(req: Request) {
  const session = await auth.api.getSession({ headers: await headers() });
  const userId = session?.user.id;
  if (!userId) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const body = await req.json().catch(() => null);
  const parsedBody = parseSmsSchema.safeParse(body);
  if (!parsedBody.success) {
    return NextResponse.json(
      { error: parsedBody.error.issues.map((i) => i.message) },
      { status: 400 }
    );
  }

  const sms = parseBankSms(parsedBody.data.rawText, {
    sender: parsedBody.data.sender,
    fallbackDate: parsedBody.data.fallbackDate,
  });

  if (!sms) {
    return NextResponse.json(
      { error: ["Could not recognize a debit or credit transaction in this SMS."] },
      { status: 422 }
    );
  }

  const [userAccounts, userCategories] = await Promise.all([
    db
      .select({ id: accounts.id, name: accounts.name })
      .from(accounts)
      .where(and(eq(accounts.userId, userId), isNull(accounts.deletedAt)))
      .orderBy(asc(accounts.createdAt)),
    db
      .select({ id: categories.id, name: categories.name, type: categories.type })
      .from(categories)
      .where(and(eq(categories.userId, userId), isNull(categories.deletedAt)))
      .orderBy(asc(categories.name)),
  ]);

  const matchedAccount =
    (sms.accountHint
      ? userAccounts.find((a) => a.name.includes(sms.accountHint!))
      : undefined) ??
    (sms.bank !== "Unknown"
      ? userAccounts.find((a) =>
          a.name.toLowerCase().includes(sms.bank.toLowerCase().split(" ")[0])
        )
      : undefined) ??
    userAccounts[0] ??
    null;

  const suggestedCategoryId = suggestCategoryId(
    sms.payee,
    sms.rawText,
    userCategories,
    sms.type
  );

  return NextResponse.json({
    parsed: sms,
    suggestedAccountId: matchedAccount?.id ?? null,
    suggestedCategoryId,
  });
}