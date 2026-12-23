export type Tx = {
  type: "income" | "expense" | "transfer";
  amountMinor: number;
  accountId: string;
  toAccountId?: string | null;
  categoryId?: string | null;
  date?: string;
};

export function getUniqueCategoryColor(index: number): string {
  const hue = Math.round((index * 137.508 + 18) % 360);
  const sat = index % 2 === 0 ? 82 : 72;
  const light = index % 3 === 0 ? 58 : index % 3 === 1 ? 52 : 64;
  return `hsl(${hue}, ${sat}%, ${light}%)`;
}

export function buildCategoryColorMap(
  categories: Array<{ id: string }>
): Map<string, string> {
  const sorted = [...categories].sort((a, b) => a.id.localeCompare(b.id));
  return new Map(sorted.map((cat, idx) => [cat.id, getUniqueCategoryColor(idx)]));
}

export function buildDailySpendingSeries(
  month: string,
  monthTxs: Array<{ type: string; amountMinor: number; date: string }>
) {
  const [yearStr, monStr] = month.split("-");
  const year = Number(yearStr);
  const mon = Number(monStr);
  const daysInMonth = new Date(year, mon, 0).getDate();

  const totals = Array.from({ length: daysInMonth }, () => 0);
  for (const tx of monthTxs) {
    if (tx.type !== "expense") continue;
    const day = Number(tx.date.slice(8, 10));
    if (day >= 1 && day <= daysInMonth) {
      totals[day - 1] += tx.amountMinor;
    }
  }
  const maxMinor = Math.max(...totals, 1);
  return { daysInMonth, totals, maxMinor };
}

export function canCoverDebit(
  accountType: string,
  currentBalanceMinor: number,
  debitMinor: number
): boolean {
  if (accountType === "credit_card") return true;
  return debitMinor <= currentBalanceMinor;
}

export function accountBalance(
  accountId: string,
  openingMinor: number,
  txs: Tx[]
): number {
  return txs.reduce((bal, t) => {
    if (t.type === "income" && t.accountId === accountId) return bal + t.amountMinor;
    if (t.type === "expense" && t.accountId === accountId) return bal - t.amountMinor;
    if (t.type === "transfer") {
      if (t.accountId === accountId) return bal - t.amountMinor;
      if (t.toAccountId === accountId) return bal + t.amountMinor;
    }
    return bal;
  }, openingMinor);
}

export type MonthlySummary = {
  incomeMinor: number;
  expenseMinor: number;
  netMinor: number;
  savingsRatePct: number;
};

export function monthlySummary(monthYYYYMM: string, txs: Tx[]): MonthlySummary {
  let incomeMinor = 0;
  let expenseMinor = 0;

  for (const t of txs) {
    if (!t.date?.startsWith(monthYYYYMM)) continue;
    if (t.type === "income") incomeMinor += t.amountMinor;
    if (t.type === "expense") expenseMinor += t.amountMinor;
  }

  const netMinor = incomeMinor - expenseMinor;
  const savingsRatePct =
    incomeMinor > 0 ? Math.round((netMinor / incomeMinor) * 1000) / 10 : 0;

  return { incomeMinor, expenseMinor, netMinor, savingsRatePct };
}

export type CategorySpend = {
  categoryId: string;
  totalMinor: number;
};

export function topExpenseCategories(
  monthYYYYMM: string,
  txs: Tx[]
): CategorySpend[] {
  const totals = new Map<string, number>();

  for (const t of txs) {
    if (t.type !== "expense") continue;
    if (!t.date?.startsWith(monthYYYYMM)) continue;
    if (!t.categoryId) continue;
    totals.set(t.categoryId, (totals.get(t.categoryId) ?? 0) + t.amountMinor);
  }

  return Array.from(totals.entries())
    .map(([categoryId, totalMinor]) => ({ categoryId, totalMinor }))
    .sort((a, b) => b.totalMinor - a.totalMinor);
}

export const formatLKR = (minor: number) =>
  `Rs. ${(minor / 100).toLocaleString("en-LK", { minimumFractionDigits: 2 })}`;

export type BudgetItem = {
  categoryId: string;
  limitMinor: number;
};

export type CategoryBudgetStatus = {
  categoryId: string;
  limitMinor: number;
  spentMinor: number;
  remainingMinor: number;
  percentUsed: number;
};

export type BudgetSummary = {
  totalLimitMinor: number;
  totalSpentMinor: number;
  totalRemainingMinor: number;
  daysRemaining: number;
  safeToSpendTodayMinor: number;
  categories: CategoryBudgetStatus[];
};

export function daysRemainingInMonth(
  todayYYYYMMDD: string,
  monthYYYYMM: string
): number {
  const [yStr, mStr] = monthYYYYMM.split("-");
  const year = Number(yStr);
  const month = Number(mStr); // 1-12
  const totalDays = new Date(Date.UTC(year, month, 0)).getUTCDate();

  const todayMonth = todayYYYYMMDD.slice(0, 7);
  if (todayMonth < monthYYYYMM) return totalDays;
  if (todayMonth > monthYYYYMM) return 0;

  const dayOfMonth = Number(todayYYYYMMDD.slice(8, 10));
  return Math.max(0, totalDays - dayOfMonth + 1);
}

export function budgetSummary(
  monthYYYYMM: string,
  todayYYYYMMDD: string,
  budgets: BudgetItem[],
  txs: Tx[]
): BudgetSummary {
  const spentByCategory = new Map<string, number>();

  for (const t of txs) {
    if (t.type !== "expense") continue;
    if (!t.date?.startsWith(monthYYYYMM)) continue;
    if (!t.categoryId) continue;
    spentByCategory.set(
      t.categoryId,
      (spentByCategory.get(t.categoryId) ?? 0) + t.amountMinor
    );
  }

  let totalLimitMinor = 0;
  let totalSpentMinor = 0;

  const categories: CategoryBudgetStatus[] = budgets.map((b) => {
    const spentMinor = spentByCategory.get(b.categoryId) ?? 0;
    const remainingMinor = b.limitMinor - spentMinor;
    const percentUsed =
      b.limitMinor > 0 ? Math.round((spentMinor / b.limitMinor) * 1000) / 10 : 0;

    totalLimitMinor += b.limitMinor;
    totalSpentMinor += spentMinor;

    return {
      categoryId: b.categoryId,
      limitMinor: b.limitMinor,
      spentMinor,
      remainingMinor,
      percentUsed,
    };
  });

  const totalRemainingMinor = totalLimitMinor - totalSpentMinor;
  const daysRemaining = daysRemainingInMonth(todayYYYYMMDD, monthYYYYMM);
  const safeToSpendTodayMinor =
    daysRemaining > 0 && totalRemainingMinor > 0
      ? Math.floor(totalRemainingMinor / daysRemaining)
      : 0;

  return {
    totalLimitMinor,
    totalSpentMinor,
    totalRemainingMinor,
    daysRemaining,
    safeToSpendTodayMinor,
    categories,
  };
}

export { parseBankSms, type ParsedBankSms } from "./sms-parser";