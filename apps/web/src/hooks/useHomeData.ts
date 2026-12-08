"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import type { Account, AccountStats, DayGroup, Transaction } from "@/types";

type DashboardResponse = {
  month: string;
  totalBalanceMinor: number;
  accounts: Array<{
    id: string;
    name: string;
    type: string;
    balanceMinor: number;
  }>;
  summary: {
    incomeMinor: number;
    expenseMinor: number;
  };
  budget: {
    totalSpentMinor: number;
    totalLimitMinor: number;
  };
};

type TransactionResponse = {
  id: string;
  type: "income" | "expense" | "transfer";
  amountMinor: number;
  accountId: string;
  toAccountId: string | null;
  categoryId: string | null;
  date: string;
  payee: string | null;
  note: string | null;
};

const accountColors = [
  ["#E96A20", "#C64F0C"],
  ["#355BDB", "#2846B0"],
  ["#863DB5", "#642990"],
  ["#109A7D", "#08715D"],
];

export function useHomeData() {
  const router = useRouter();
  const [dashboard, setDashboard] = useState<DashboardResponse | null>(null);
  const [transactions, setTransactions] = useState<Transaction[]>([]);
  const [filterId, setFilterId] = useState<string | null>(null);
  const [fanned, setFanned] = useState(false);

  useEffect(() => {
    const controller = new AbortController();

    async function load() {
      try {
        const today = new Date();
        const month = `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, "0")}`;
        const [dashboardResponse, transactionsResponse] = await Promise.all([
          fetch(`/api/dashboard?month=${month}`, { signal: controller.signal }),
          fetch(`/api/transactions?month=${month}&limit=200`, { signal: controller.signal }),
        ]);

        if (!dashboardResponse.ok) throw new Error("Could not load home summary");
        if (!transactionsResponse.ok) throw new Error("Could not load transactions");

        const dashboardData = (await dashboardResponse.json()) as DashboardResponse;
        const transactionData = (await transactionsResponse.json()) as TransactionResponse[];

        setDashboard(dashboardData);
        setTransactions(
          transactionData.map((tx) => ({
            id: tx.id,
            type: tx.type,
            amount: tx.amountMinor,
            accountId: tx.accountId,
            toAccountId: tx.toAccountId ?? undefined,
            date: tx.date,
            payee: tx.payee,
            note: tx.note,
          }))
        );
      } catch (error) {
        if (!(error instanceof DOMException && error.name === "AbortError")) {
          setDashboard(null);
          setTransactions([]);
        }
      }
    }

    void load();
    return () => controller.abort();
  }, []);

  const accounts = useMemo<Account[]>(
    () =>
      dashboard?.accounts.map((account, index) => {
        const colors = accountColors[index % accountColors.length];
        return {
          id: account.id,
          name: account.name,
          balance: account.balanceMinor,
          from: colors[0],
          to: colors[1],
        };
      }) ?? [],
    [dashboard]
  );

  const stats = useMemo<Record<string, AccountStats>>(() => {
    const result: Record<string, AccountStats> = {};
    for (const account of accounts) result[account.id] = { inn: 0, out: 0 };

    for (const tx of transactions) {
      if (tx.type === "income" && result[tx.accountId]) {
        result[tx.accountId].inn += tx.amount;
      } else if (tx.type === "expense" && result[tx.accountId]) {
        result[tx.accountId].out += tx.amount;
      } else if (tx.type === "transfer") {
        if (result[tx.accountId]) result[tx.accountId].out += tx.amount;
        if (tx.toAccountId && result[tx.toAccountId]) {
          result[tx.toAccountId].inn += tx.amount;
        }
      }
    }
    return result;
  }, [accounts, transactions]);

  const filteredTransactions = useMemo(
    () =>
      filterId
        ? transactions.filter(
            (tx) => tx.accountId === filterId || tx.toAccountId === filterId
          )
        : transactions,
    [filterId, transactions]
  );

  const groups = useMemo<DayGroup[]>(() => {
    const byDate = new Map<string, Transaction[]>();
    for (const tx of filteredTransactions) {
      const items = byDate.get(tx.date) ?? [];
      items.push(tx);
      byDate.set(tx.date, items);
    }
    return Array.from(byDate.entries())
      .sort(([a], [b]) => b.localeCompare(a))
      .map(([date, items]) => ({ date, items }));
  }, [filteredTransactions]);

  const total = dashboard?.totalBalanceMinor ?? 0;
  const monthLabel = dashboard
    ? new Date(`${dashboard.month}-01T12:00:00`).toLocaleDateString("en-LK", {
        month: "long",
        year: "numeric",
      })
    : "";

  const used = dashboard?.budget.totalSpentMinor ?? 0;
  const limit = dashboard?.budget.totalLimitMinor ?? 0;

  const toggleFilter = useCallback((accountId: string) => {
    setFilterId((current) => {
      if (current === accountId) {
        setFanned(false);
        return null;
      }
      setFanned(true);
      return accountId;
    });
  }, []);

  const clearFilter = useCallback(() => {
    setFilterId(null);
    setFanned(false);
  }, []);

  const onAdd = useCallback(() => {
    router.push("/transactions");
  }, [router]);

  const filterName = accounts.find((account) => account.id === filterId)?.name ?? null;

  return {
    monthLabel,
    total,
    totals: {
      income: dashboard?.summary.incomeMinor ?? 0,
      expense: dashboard?.summary.expenseMinor ?? 0,
    },
    budget: {
      used,
      limit,
      percent: limit > 0 ? Math.min(100, (used / limit) * 100) : 0,
      over: used > limit,
    },
    accounts,
    stats,
    fanned,
    toggleFilter,
    filterName,
    clearFilter,
    groups,
    onAdd,
  };
}
