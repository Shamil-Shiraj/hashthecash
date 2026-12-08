export type Account = {
  id: string;
  name: string;
  balance: number;
  from: string;
  to: string;
};

export type AccountStats = {
  inn: number;
  out: number;
};

export type BudgetUsage = {
  used: number;
  limit: number;
  percent: number;
  over: boolean;
};

export type Transaction = {
  id: string;
  type: "income" | "expense" | "transfer";
  amount: number;
  accountId: string;
  toAccountId?: string;
  date: string;
  payee?: string | null;
  note?: string | null;
  category?: string;
};

export type DayGroup = {
  date: string;
  items: Transaction[];
};
