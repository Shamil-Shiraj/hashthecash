export type Tx = {
  type: "income" | "expense" | "transfer";
  amountMinor: number;
  accountId: string;
  toAccountId?: string | null;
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

export const formatLKR = (minor: number) =>
  `Rs. ${(minor / 100).toLocaleString("en-LK", { minimumFractionDigits: 2 })}`;