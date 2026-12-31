"use client";

import { useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { BottomNavBar, TopHeader } from "@/components/thecash/AppChrome";
import type { BanknoteAccount } from "@/components/thecash/BanknoteCard";
import {
  AddTransactionSheet,
  type CategoryOption,
} from "@/components/thecash/AddTransactionSheet";
import { RecurringBillsSection } from "@/components/thecash/RecurringBillsSection";
import { SavingsGoalsSection } from "@/components/thecash/SavingsGoalsSection";
import { DebtsSection } from "@/components/thecash/DebtsSection";
import { formatMinorLK } from "@/lib/ui/thecash";
import { buildCategoryColorMap } from "@hashthecash/shared-finance";

export type BudgetCategoryRow = {
  budgetId: string | null;
  categoryId: string;
  categoryName: string;
  usedMinor: number;
  limitMinor: number;
};

export type BudgetsPageProps = {
  month: string;
  monthLabel: string;
  todayStr: string;
  rows: readonly BudgetCategoryRow[];
  accounts: readonly BanknoteAccount[];
  categories: readonly CategoryOption[];
};

export default function BudgetsPage({
  month,
  monthLabel,
  todayStr,
  rows,
  accounts,
  categories,
}: BudgetsPageProps) {
  const router = useRouter();
  const [addOpen, setAddOpen] = useState(false);
  const [toast, setToast] = useState<string | null>(null);
  const [editingCategoryId, setEditingCategoryId] = useState<string | null>(
    null
  );
  const [limitInput, setLimitInput] = useState("");
  const [savingLimit, setSavingLimit] = useState(false);

  useEffect(() => {
    if (!toast) return;
    const timer = window.setTimeout(() => setToast(null), 1700);
    return () => window.clearTimeout(timer);
  }, [toast]);

  const categoryColorMap = useMemo(() => {
    return buildCategoryColorMap(
      categories.filter((category) => category.type === "expense")
    );
  }, [categories]);

  function openLimitEditor(row: BudgetCategoryRow) {
    setEditingCategoryId(row.categoryId);
    setLimitInput(row.limitMinor > 0 ? String(row.limitMinor / 100) : "");
  }

  async function handleSaveLimit(e: React.FormEvent, row: BudgetCategoryRow) {
    e.preventDefault();
    const parsed = Number.parseFloat(limitInput);
    const limitMinor = Math.round((Number.isFinite(parsed) ? parsed : 0) * 100);

    setSavingLimit(true);
    if (limitMinor <= 0 && row.budgetId) {
      const res = await fetch(`/api/budgets/${row.budgetId}`, {
        method: "DELETE",
      });
      setSavingLimit(false);
      if (res.ok) {
        setEditingCategoryId(null);
        setToast("Budget removed");
        router.refresh();
      }
      return;
    }

    if (limitMinor <= 0) {
      setSavingLimit(false);
      setEditingCategoryId(null);
      return;
    }

    const res = await fetch("/api/budgets", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        categoryId: row.categoryId,
        month,
        limitMinor,
      }),
    });
    setSavingLimit(false);

    if (res.ok) {
      setEditingCategoryId(null);
      setToast("Budget saved");
      router.refresh();
    }
  }

  return (
    <div className="tc-app tc-laptop-app pb-28 md:pb-12">
      <TopHeader
        month={month}
        monthLabel={monthLabel}
        active="budgets"
        onMonthChange={(nextMonth) =>
          router.push(`/budgets?month=${nextMonth}`)
        }
        onAdd={() => setAddOpen(true)}
      />

      <main className="mt-6 px-4 md:mt-12 md:px-0">
        <div className="mx-auto w-full max-w-xl md:max-w-none">
          <div className="flex items-center justify-between gap-4">
            <h1 className="text-[19px] font-semibold tracking-[-0.01em]">
              Budgets · {monthLabel}
            </h1>
            <a
              href="/categories"
              className="shrink-0 rounded-full border border-line px-3.5 py-1 text-[13px] font-medium text-muted-ink hover:border-ink hover:text-ink"
            >
              Categories
            </a>
          </div>

          {rows.length === 0 ? (
            <p className="tc-empty">No expense categories found.</p>
          ) : (
            <ul className="mt-7 grid gap-6 md:grid-cols-2 md:gap-x-14 md:gap-y-8">
              {rows.map((row) => {
                const hasLimit = row.limitMinor > 0;
                const isOver = hasLimit && row.usedMinor > row.limitMinor;
                const overByMinor = row.usedMinor - row.limitMinor;
                const percent = hasLimit
                  ? Math.min(100, (row.usedMinor / row.limitMinor) * 100)
                  : 0;
                const catColor =
                  categoryColorMap.get(row.categoryId) ?? "#F97316";

                return (
                  <li key={row.categoryId} className="flex flex-col gap-2">
                    <div className="flex items-baseline justify-between gap-3">
                      <button
                        type="button"
                        onClick={() => openLimitEditor(row)}
                        className="flex min-w-0 items-center gap-2 text-left text-[15px] font-medium hover:underline"
                        aria-label={`Set monthly budget for ${row.categoryName}`}
                      >
                        <span
                          className="h-2.5 w-2.5 shrink-0 rounded-full"
                          style={{ backgroundColor: catColor }}
                        />
                        <span className="truncate">{row.categoryName}</span>
                      </button>

                      {isOver ? (
                        <span className="shrink-0 text-[13px] font-medium text-over sm:text-[14px]">
                          Rs {formatMinorLK(overByMinor)} over
                        </span>
                      ) : hasLimit ? (
                        <span className="shrink-0 text-[13px] text-muted-ink sm:text-[14px]">
                          Rs {formatMinorLK(row.usedMinor)} of{" "}
                          {formatMinorLK(row.limitMinor)}
                        </span>
                      ) : (
                        <div className="flex shrink-0 items-center gap-3">
                          {row.usedMinor > 0 && (
                            <span className="whitespace-nowrap text-[13px] text-muted-ink sm:text-[14px]">
                              Rs {formatMinorLK(row.usedMinor)} spent
                            </span>
                          )}
                          <button
                            type="button"
                            onClick={() => openLimitEditor(row)}
                            className="whitespace-nowrap rounded-full border border-line px-3.5 py-1.5 text-[12px] font-medium text-ink transition-colors hover:border-ink/40"
                          >
                            Set limit
                          </button>
                        </div>
                      )}
                    </div>

                    <div
                      className="tc-rl"
                      role="img"
                      aria-label={`${row.categoryName} budget progress`}
                    >
                      <i
                        className={isOver ? "tc-over" : undefined}
                        style={{ width: `${percent}%` }}
                      />
                    </div>

                  </li>
                );
              })}
            </ul>
          )}

          <RecurringBillsSection
            accounts={accounts}
            categories={categories}
            todayStr={todayStr}
          />
          <SavingsGoalsSection accounts={accounts} />
          <DebtsSection accounts={accounts} todayStr={todayStr} />
        </div>
      </main>

      {editingCategoryId &&
        (() => {
          const row = rows.find(
            (item) => item.categoryId === editingCategoryId
          );
          if (!row) return null;
          return (
            <div
              className="fixed inset-0 z-50 flex items-end justify-center bg-black/50 p-0 sm:items-center sm:p-4"
              onClick={() => setEditingCategoryId(null)}
            >
              <form
                onSubmit={(event) => handleSaveLimit(event, row)}
                onClick={(event) => event.stopPropagation()}
                className="w-full max-w-md rounded-t-3xl border border-line bg-surface p-5 text-ink shadow-xl sm:rounded-3xl"
              >
                <div className="mb-4 flex items-center justify-between">
                  <h2 className="text-[17px] font-semibold">
                    {row.categoryName} budget · {monthLabel}
                  </h2>
                  <button
                    type="button"
                    onClick={() => setEditingCategoryId(null)}
                    className="rounded-full border border-line px-3 py-1 text-[12px] text-muted-ink hover:text-ink"
                  >
                    Close
                  </button>
                </div>
                <label className="flex items-center gap-2 text-[13px] text-muted-ink">
                  Rs
                  <input
                    type="number"
                    inputMode="decimal"
                    step="1"
                    min="0"
                    placeholder="0 to clear"
                    value={limitInput}
                    onChange={(event) => setLimitInput(event.target.value)}
                    autoFocus
                    className="tc-num w-full rounded-xl border border-line bg-transparent px-3 py-2.5 text-[14px] text-ink"
                  />
                </label>
                <div className="mt-5 flex gap-2.5">
                  <button
                    type="button"
                    onClick={() => setEditingCategoryId(null)}
                    className="flex-1 rounded-2xl border border-line py-2.5 text-[14px] font-medium text-muted-ink"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={savingLimit}
                    className="flex-2 rounded-2xl bg-ink py-2.5 text-[14px] font-medium text-paper disabled:opacity-50"
                  >
                    {savingLimit ? "Saving..." : "Save budget"}
                  </button>
                </div>
              </form>
            </div>
          );
        })()}

      <BottomNavBar active="budgets" onAdd={() => setAddOpen(true)} />

      <AddTransactionSheet
        open={addOpen}
        onClose={() => setAddOpen(false)}
        accounts={accounts}
        categories={categories}
        todayStr={todayStr}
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