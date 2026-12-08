export type Tx = {
  type: "income" | "expense" | "transfer";
  amountMinor: number;
  accountId: string;
  toAccountId?: string | null;
  categoryId?: string | null;
  date?: string;
};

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