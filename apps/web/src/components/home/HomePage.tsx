"use client";

import { useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import {
  BanknoteCard,
  type BanknoteAccount,
} from "@/components/thecash/BanknoteCard";
import { BottomNavBar, TopHeader } from "@/components/thecash/AppChrome";
import {
  AddTransactionSheet,
  type CategoryOption,
} from "@/components/thecash/AddTransactionSheet";
import {
  EditTransactionSheet,
  type EditableTransaction,
} from "@/components/thecash/EditTransactionSheet";
import { formatDayHeading, formatMinorLK } from "@/lib/ui/thecash";

export type HomeTransactionRow = {
  id: string;
  type: "income" | "expense" | "transfer";
  amountMinor: number;
  accountId: string;
  toAccountId: string | null;
  categoryId: string | null;
  categoryName: string | null;
  note: string | null;
  title: string;
  date: string; // YYYY-MM-DD
};

export type HomePageProps = {
  month: string;
  monthLabel: string;
  todayStr: string;
  totalBalanceMinor: number;
  monthIncomeMinor: number;
  monthExpenseMinor: number;
  monthBudgetLimitMinor: number;
  accounts: readonly BanknoteAccount[];
  categories: readonly CategoryOption[];
  transactions: readonly HomeTransactionRow[];
};

export default function HomePage({
  month,
  monthLabel,
  todayStr,
  totalBalanceMinor,
  monthIncomeMinor,
  monthExpenseMinor,
  monthBudgetLimitMinor,
  accounts,
  categories,
  transactions,
}: HomePageProps) {
  const router = useRouter();
  const [selectedAccountId, setSelectedAccountId] = useState<string | null>(null);
  const [addOpen, setAddOpen] = useState(false);
  const [editingTx, setEditingTx] = useState<EditableTransaction | null>(null);
  const [toast, setToast] = useState<string | null>(null);

  useEffect(() => {
    if (!toast) return;
    const timer = window.setTimeout(() => setToast(null), 1700);
    return () => window.clearTimeout(timer);
  }, [toast]);

  const accountById = useMemo(() => {
    const map = new Map<string, BanknoteAccount>();
    for (const acc of accounts) map.set(acc.id, acc);
    return map;
  }, [accounts]);

  const selectedAccount = selectedAccountId
    ? accountById.get(selectedAccountId) ?? null
    : null;

  const visibleTransactions = useMemo(() => {
    if (!selectedAccountId) return transactions;
    return transactions.filter(
      (tx) =>
        tx.accountId === selectedAccountId ||
        tx.toAccountId === selectedAccountId
    );
  }, [transactions, selectedAccountId]);

  const groupedByDay = useMemo(() => {
    const groups: Array<{
      date: string;
      label: string;
      items: HomeTransactionRow[];
    }> = [];
    for (const tx of visibleTransactions) {
      const last = groups[groups.length - 1];
      if (last && last.date === tx.date) {
        last.items.push(tx);
      } else {
        groups.push({
          date: tx.date,
          label: formatDayHeading(tx.date, todayStr),
          items: [tx],
        });
      }
    }
    return groups;
  }, [visibleTransactions, todayStr]);

  const budgetPercent =
    monthBudgetLimitMinor > 0
      ? Math.min(100, (monthExpenseMinor / monthBudgetLimitMinor) * 100)
      : 0;
  const isOverBudget =
    monthBudgetLimitMinor > 0 && monthExpenseMinor > monthBudgetLimitMinor;

  return (
    <div className="tc-app tc-laptop-app tc-home-app pb-28 md:pb-12">
      <TopHeader
        month={month}
        monthLabel={monthLabel}
        active="home"
        onMonthChange={(nextMonth) => router.push(`/?month=${nextMonth}`)}
        onAdd={() => setAddOpen(true)}
      />

      <main className="tc-grid px-4 md:px-0">
        <section className="tc-left min-w-0" aria-label="Overview">
          <div className="tc-bal mt-4 md:mt-0">
            <small>Rs</small>
            <span className="tc-num break-all text-[38px] leading-tight sm:text-[48px] md:text-[52px]">
              {totalBalanceMinor < 0 ? "−" : ""}
              {formatMinorLK(totalBalanceMinor)}
            </span>
          </div>

          <div className="tc-flow flex flex-wrap gap-x-5 gap-y-1">
            <span className="tc-flow-in">
              +{formatMinorLK(monthIncomeMinor)} in
            </span>
            <span className="tc-flow-out">
              −{formatMinorLK(monthExpenseMinor)} out
            </span>
          </div>

          <div className="tc-ruler">
            <p className="text-[14px] sm:text-[15px]">
              <b>Rs {formatMinorLK(monthExpenseMinor)}</b> of{" "}
              {formatMinorLK(monthBudgetLimitMinor)} budget used this month
            </p>
            <div className="tc-rl" role="img" aria-label="Monthly budget progress">
              <i
                className={isOverBudget ? "tc-over" : undefined}
                style={{ width: `${budgetPercent}%` }}
              />
            </div>
          </div>

          {accounts.length > 0 && (
            <div
              className="tc-stack w-full"
              aria-label="Accounts wallet stack"
            >
              {[...accounts].reverse().map((acc, index) => {
                const isSelected = selectedAccountId === acc.id;
                const isDimmed = Boolean(selectedAccountId && !isSelected);
                return (
                  <div
                    key={acc.id}
                    style={{
                      zIndex: isSelected ? 30 : index + 1,
                      transform: isSelected
                        ? "translateY(-14px)"
                        : isDimmed
                          ? "scale(0.985)"
                          : "translateY(0) scale(1)",
                      transition:
                        "transform 320ms cubic-bezier(0.22, 1, 0.36, 1), opacity 240ms ease",
                    }}
                    className="tc-stack-card relative rounded-[22px]"
                  >
                    <BanknoteCard
                      account={acc}
                      selected={isSelected}
                      dimmed={isDimmed}
                      onClick={() =>
                        setSelectedAccountId((prev) =>
                          prev === acc.id ? null : acc.id
                        )
                      }
                    />
                  </div>
                );
              })}
            </div>
          )}
        </section>

        <section className="min-w-0" aria-label="Activity">
          <div className="tc-head flex items-center justify-between gap-2">
            <h2>Activity</h2>
            <div className="flex items-center gap-2">
              {selectedAccount && (
                <button
                  type="button"
                  className="tc-filter max-w-45 truncate"
                  onClick={() => setSelectedAccountId(null)}
                  aria-label={`Clear filter ${selectedAccount.name}`}
                >
                  {selectedAccount.name} ✕
                </button>
              )}
              <a
                href={`/api/transactions/export?month=${encodeURIComponent(month)}`}
                className="rounded-full border border-line px-3 py-1 text-[12px] font-medium text-muted-ink transition hover:border-ink/40 hover:text-ink"
              >
                Export CSV
              </a>
            </div>
          </div>

          {groupedByDay.length === 0 ? (
            <p className="tc-empty">
              No transactions yet. Tap + to record your first one.
            </p>
          ) : (
            groupedByDay.map((group) => (
              <div key={group.date} className="mt-6">
                <div className="flex items-center justify-between border-b border-line pb-1.5">
                  <h3 className="text-[13px] font-semibold text-muted-ink">
                    {group.label}
                  </h3>
                  <span className="text-[12px] text-muted-ink/70">
                    {group.date}
                  </span>
                </div>
                <div className="divide-y divide-line/60">
                  {group.items.map((tx) => {
                    const sourceAcc = accountById.get(tx.accountId);
                    const destAcc = tx.toAccountId
                      ? accountById.get(tx.toAccountId)
                      : undefined;
                    const stripeColor = sourceAcc?.from ?? "#3E5BD8";

                    const subline =
                      tx.type === "transfer"
                        ? `${sourceAcc?.name ?? "Account"} to ${destAcc?.name ?? "Account"}`
                        : [tx.categoryName, sourceAcc?.name]
                            .filter(Boolean)
                            .join(", ");

                    const amountDisplay =
                      tx.type === "income"
                        ? `+${formatMinorLK(tx.amountMinor)}`
                        : tx.type === "expense"
                          ? `−${formatMinorLK(tx.amountMinor)}`
                          : formatMinorLK(tx.amountMinor);

                    const amountClass =
                      tx.type === "income"
                        ? "tc-num tc-amt tc-income"
                        : tx.type === "transfer"
                          ? "tc-num tc-amt tc-transfer"
                          : "tc-num tc-amt";

                    return (
                      <button
                        key={tx.id}
                        type="button"
                        onClick={() =>
                          setEditingTx({
                            id: tx.id,
                            type: tx.type,
                            amountMinor: tx.amountMinor,
                            accountId: tx.accountId,
                            toAccountId: tx.toAccountId,
                            categoryId: tx.categoryId,
                            note: tx.note,
                            date: tx.date,
                          })
                        }
                        className="tc-row flex w-full items-center gap-3 text-left transition-opacity hover:opacity-80"
                        aria-label={`Edit ${tx.title}`}
                      >
                        <span
                          className="tc-stripe shrink-0"
                          style={{ "--c": stripeColor } as React.CSSProperties}
                          aria-hidden="true"
                        />
                        <div className="tc-row-main min-w-0 flex-1">
                          <div className="tc-row-title truncate">{tx.title}</div>
                          <div className="tc-muted truncate">{subline}</div>
                        </div>
                        <span className={`${amountClass} shrink-0 text-[15px] sm:text-[17px]`}>
                          {amountDisplay}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>
            ))
          )}
        </section>
      </main>

      <BottomNavBar active="home" onAdd={() => setAddOpen(true)} />

      <AddTransactionSheet
        open={addOpen}
        onClose={() => setAddOpen(false)}
        accounts={accounts}
        categories={categories}
        defaultAccountId={selectedAccountId}
        todayStr={todayStr}
        onSaved={(msg) => setToast(msg)}
      />

      <EditTransactionSheet
        transaction={editingTx}
        onClose={() => setEditingTx(null)}
        accounts={accounts}
        categories={categories}
        onSaved={(msg) => setToast(msg)}
      />

      {toast && (
        <div
          role="status"
          aria-live="polite"
          className="fixed bottom-24 left-1/2 z-50 -translate-x-1/2 rounded-full bg-ink px-4 py-2 text-[14px] font-medium text-paper shadow-lg md:bottom-8"
        >
          {toast}
        </div>
      )}
    </div>
  );
}