import { describe, it, expect } from "vitest";
import {
  accountBalance,
  buildCategoryColorMap,
  buildDailySpendingSeries,
  budgetSummary,
  daysRemainingInMonth,
  formatLKR,
  getUniqueCategoryColor,
  getNextRunDate,
  monthlySummary,
  topExpenseCategories,
  type Tx,
} from "./index";

const CASH = "cash-id";
const BANK = "bank-id";
const OTHER = "other-id";

describe("getNextRunDate", () => {
  it("adds fixed 30-day and 31-day intervals across month boundaries", () => {
    expect(getNextRunDate("2026-01-01", "every_30_days")).toBe("2026-01-31");
    expect(getNextRunDate("2026-01-01", "every_31_days")).toBe("2026-02-01");
  });

  it("keeps monthly recurrence anchored to the current day when possible", () => {
    expect(getNextRunDate("2026-01-31", "monthly")).toBe("2026-02-28");
  });
});

describe("category colors", () => {
  it("uses the distinct shared palette before generating fallback colors", () => {
    expect(
      Array.from({ length: 16 }, (_, index) => getUniqueCategoryColor(index))
    ).toEqual([
      "#8B5CF6",
      "#F97316",
      "#06B6D4",
      "#FACC15",
      "#EC4899",
      "#22C55E",
      "#3B82F6",
      "#EF4444",
      "#A3E635",
      "#E879F9",
      "#0EA5E9",
      "#FB923C",
      "#14B8A6",
      "#F43F5E",
      "#6366F1",
      "#84CC16",
    ]);
    expect(getUniqueCategoryColor(16)).toBe("hsl(25, 82%, 58%)");
  });

  it("assigns colors by sorted category ID regardless of input order", () => {
    const forward = buildCategoryColorMap([{ id: "food" }, { id: "transport" }]);
    const reversed = buildCategoryColorMap([{ id: "transport" }, { id: "food" }]);

    expect(reversed).toEqual(forward);
  });
});

describe("buildDailySpendingSeries", () => {
  it("groups expenses by actual date in chronological order", () => {
    expect(
      buildDailySpendingSeries([
        { type: "expense", amountMinor: 300, date: "2024-02-29" },
        { type: "expense", amountMinor: 1200, date: "2024-02-01" },
        { type: "expense", amountMinor: 800, date: "2024-02-01" },
        { type: "income", amountMinor: 5000, date: "2024-02-02" },
      ])
    ).toEqual({
      points: [
        { date: "2024-02-01", label: "Feb 1", spentMinor: 2000 },
        { date: "2024-02-29", label: "Feb 29", spentMinor: 300 },
      ],
      maxMinor: 2000,
    });
  });

  it("keeps the scale above zero when there are no expenses", () => {
    expect(buildDailySpendingSeries([])).toEqual({
      points: [],
      maxMinor: 1,
    });
  });
});

describe("accountBalance", () => {
  it("returns the opening balance when there are no transactions", () => {
    expect(accountBalance(CASH, 100000, [])).toBe(100000);
  });

  it("adds income and subtracts expenses", () => {
    const txs: Tx[] = [
      { type: "income", amountMinor: 500000, accountId: CASH },
      { type: "expense", amountMinor: 85000, accountId: CASH },
    ];
    expect(accountBalance(CASH, 0, txs)).toBe(415000);
  });

  it("ignores transactions that belong to other accounts", () => {
    const txs: Tx[] = [{ type: "expense", amountMinor: 85000, accountId: OTHER }];
    expect(accountBalance(CASH, 100000, txs)).toBe(100000);
  });

  it("moves money on a transfer: source down, destination up", () => {
    const txs: Tx[] = [
      { type: "transfer", amountMinor: 200000, accountId: BANK, toAccountId: CASH },
    ];
    expect(accountBalance(BANK, 1000000, txs)).toBe(800000);
    expect(accountBalance(CASH, 0, txs)).toBe(200000);
  });

  it("keeps total wealth unchanged by a transfer", () => {
    const txs: Tx[] = [
      { type: "transfer", amountMinor: 200000, accountId: BANK, toAccountId: CASH },
    ];
    const total = accountBalance(BANK, 1000000, txs) + accountBalance(CASH, 50000, txs);
    expect(total).toBe(1050000);
  });

  it("does not affect an uninvolved account on a transfer", () => {
    const txs: Tx[] = [
      { type: "transfer", amountMinor: 200000, accountId: BANK, toAccountId: CASH },
    ];
    expect(accountBalance(OTHER, 75000, txs)).toBe(75000);
  });
});

describe("formatLKR", () => {
  it("formats minor units as rupees with two decimals", () => {
    expect(formatLKR(85000)).toBe("Rs. 850.00");
  });

  it("adds thousands separators", () => {
    expect(formatLKR(123456789)).toBe("Rs. 1,234,567.89");
  });
});

describe("monthlySummary", () => {
  it("sums income and expenses for the target month and ignores transfers and other months", () => {
    const txs: Tx[] = [
      { type: "income", amountMinor: 1000000, accountId: BANK, date: "2026-12-01" },
      { type: "expense", amountMinor: 250000, accountId: CASH, date: "2026-12-05" },
      { type: "expense", amountMinor: 150000, accountId: BANK, date: "2026-12-10" },
      { type: "transfer", amountMinor: 500000, accountId: BANK, toAccountId: CASH, date: "2026-12-12" },
      { type: "income", amountMinor: 999999, accountId: BANK, date: "2026-11-30" },
    ];

    expect(monthlySummary("2026-12", txs)).toEqual({
      incomeMinor: 1000000,
      expenseMinor: 400000,
      netMinor: 600000,
      savingsRatePct: 60,
    });
  });

  it("returns 0% savings rate when there is no income", () => {
    const txs: Tx[] = [
      { type: "expense", amountMinor: 50000, accountId: CASH, date: "2026-12-02" },
    ];

    expect(monthlySummary("2026-12", txs)).toEqual({
      incomeMinor: 0,
      expenseMinor: 50000,
      netMinor: -50000,
      savingsRatePct: 0,
    });
  });
});

describe("topExpenseCategories", () => {
  it("groups expenses by category for the month and sorts highest spend first", () => {
    const txs: Tx[] = [
      { type: "expense", amountMinor: 45000, accountId: CASH, categoryId: "cat-food", date: "2026-12-01" },
      { type: "expense", amountMinor: 120000, accountId: BANK, categoryId: "cat-rent", date: "2026-12-02" },
      { type: "expense", amountMinor: 30000, accountId: CASH, categoryId: "cat-food", date: "2026-12-03" },
      { type: "income", amountMinor: 500000, accountId: BANK, categoryId: "cat-salary", date: "2026-12-01" },
      { type: "expense", amountMinor: 90000, accountId: CASH, categoryId: "cat-food", date: "2026-11-15" },
    ];

    expect(topExpenseCategories("2026-12", txs)).toEqual([
      { categoryId: "cat-rent", totalMinor: 120000 },
      { categoryId: "cat-food", totalMinor: 75000 },
    ]);
  });
});

describe("daysRemainingInMonth", () => {
  it("calculates inclusive days left in the current month", () => {
    // Dec 8 in a 31-day month -> 31 - 8 + 1 = 24 days
    expect(daysRemainingInMonth("2026-12-08", "2026-12")).toBe(24);
    // Dec 31 -> 1 day left (today)
    expect(daysRemainingInMonth("2026-12-31", "2026-12")).toBe(1);
  });

  it("handles leap-year February and future/past months", () => {
    expect(daysRemainingInMonth("2028-02-28", "2028-02")).toBe(2);
    expect(daysRemainingInMonth("2026-11-20", "2026-12")).toBe(31);
    expect(daysRemainingInMonth("2027-01-01", "2026-12")).toBe(0);
  });
});

describe("budgetSummary", () => {
  it("computes remaining budget and safe-to-spend-today across budgeted categories", () => {
    const budgets = [
      { categoryId: "cat-food", limitMinor: 300000 }, // Rs. 3,000
      { categoryId: "cat-transport", limitMinor: 200000 }, // Rs. 2,000
    ];
    const txs: Tx[] = [
      { type: "expense", amountMinor: 100000, accountId: CASH, categoryId: "cat-food", date: "2026-12-02" },
      { type: "expense", amountMinor: 40000, accountId: CASH, categoryId: "cat-transport", date: "2026-12-05" },
      // Unbudgeted category expense should not reduce budgeted category remaining
      { type: "expense", amountMinor: 90000, accountId: CASH, categoryId: "cat-other", date: "2026-12-06" },
    ];

    // Total limit = 500,000; budgeted spent = 140,000; remaining = 360,000
    // On Dec 8 -> 24 days remaining -> 360,000 / 24 = 15,000 (Rs. 150.00/day)
    const res = budgetSummary("2026-12", "2026-12-08", budgets, txs);
    expect(res.totalLimitMinor).toBe(500000);
    expect(res.totalSpentMinor).toBe(140000);
    expect(res.totalRemainingMinor).toBe(360000);
    expect(res.daysRemaining).toBe(24);
    expect(res.safeToSpendTodayMinor).toBe(15000);
  });

  it("returns 0 safe-to-spend when budget is exceeded", () => {
    const budgets = [{ categoryId: "cat-food", limitMinor: 100000 }];
    const txs: Tx[] = [
      { type: "expense", amountMinor: 120000, accountId: CASH, categoryId: "cat-food", date: "2026-12-03" },
    ];

    const res = budgetSummary("2026-12", "2026-12-08", budgets, txs);
    expect(res.totalRemainingMinor).toBe(-20000);
    expect(res.safeToSpendTodayMinor).toBe(0);
  });
});