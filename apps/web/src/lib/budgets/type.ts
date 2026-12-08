/**
 * Money is always an integer count of LKR cents: 1 rupee = 100 minor units.
 * Never a float, never a rupee decimal.
 */

export type TxType = "expense" | "income" | "transfer";

/** The six categories that carry a monthly budget. */
export type BudgetCategory =
  | "Food"
  | "Transport"
  | "Bills"
  | "Shopping"
  | "Education"
  | "Fun";

export interface Transaction {
  id: string;
  type: TxType;
  /** Non-negative integer, in LKR minor units (cents). */
  amountMinor: number;
  accountId: number;
  /** Destination account, only set on a transfer. */
  toAccountId?: number;
  /** Expense category (e.g. "Food") or income category (e.g. "Freelance"). */
  category?: string;
  note: string;
  /** ISO calendar date, YYYY-MM-DD. */
  date: string;
}

/** Monthly limit for every budget category, in LKR minor units. */
export type Budgets = Record<BudgetCategory, number>;

export interface BudgetUsage {
  category: BudgetCategory;
  usedMinor: number;
  limitMinor: number;
  over: boolean;
  /** How far spend has passed the limit, in minor units. Negative when under. */
  overByMinor: number;
  /** 0–100, capped at 100: the ruler's fill width. */
  percent: number;
}
