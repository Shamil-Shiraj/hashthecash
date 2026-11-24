import { describe, it, expect } from "vitest";
import { accountBalance, formatLKR, type Tx } from "./index";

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