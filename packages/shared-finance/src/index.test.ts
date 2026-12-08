import { describe, it, expect } from "vitest";
import {
  accountBalance,
  formatLKR,
  monthlySummary,
  topExpenseCategories,
  type Tx,
} from "./index";

const CASH = "cash-id";
const BANK = "bank-id";
const OTHER = "other-id";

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