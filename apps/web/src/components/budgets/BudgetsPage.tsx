"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { BottomNavBar, TopHeader } from "@/components/thecash/AppChrome";
import type { BanknoteAccount } from "@/components/thecash/BanknoteCard";
import {
  AddTransactionSheet,
  type CategoryOption,
} from "@/components/thecash/AddTransactionSheet";
import { formatMinorLK } from "@/lib/ui/thecash";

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
  const [editingCategoryId, setEditingCategoryId] = useState<string | null>(null);
  const [limitInput, setLimitInput] = useState("");
  const [savingLimit, setSavingLimit] = useState(false);

  useEffect(() => {
    if (!toast) return;
    const timer = window.setTimeout(() => setToast(null), 1700);
    return () => window.clearTimeout(timer);
  }, [toast]);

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
    <div className="tc-app tc-laptop-app">
      <TopHeader
        month={month}
        monthLabel={monthLabel}
        active="budgets"
        onMonthChange={(nextMonth) => router.push(`/budgets?month=${nextMonth}`)}
        onAdd={() => setAddOpen(true)}
      />

      <main className="mt-10 md:mt-12">
        <div className="mx-auto w-full max-w-110 md:max-w-none">
          <div className="flex items-center justify-between gap-4">
            <h1 className="text-[19px] font-semibold tracking-[-0.01em]">
              Budgets this month
            </h1>
            <a
              href="/categories"
              className="rounded-full border border-line px-3.5 py-1 text-[13px] font-medium text-muted-ink hover:border-ink hover:text-ink"
            >
              Categories
            </a>
          </div>

          {rows.length === 0 ? (
            <p className="tc-empty">No expense categories found.</p>
          ) : (
            <ul className="mt-6 grid gap-6 md:grid-cols-2 md:gap-x-14 md:gap-y-8">
              {rows.map((row) => {
                const hasLimit = row.limitMinor > 0;
                const isOver = hasLimit && row.usedMinor > row.limitMinor;
                const overByMinor = row.usedMinor - row.limitMinor;
                const percent = hasLimit
                  ? Math.min(100, (row.usedMinor / row.limitMinor) * 100)
                  : 0;
                const isEditing = editingCategoryId === row.categoryId;

                return (
                  <li key={row.categoryId} className="flex flex-col gap-2">
                    <div className="flex items-baseline justify-between gap-3">
                      <button
                        type="button"
                        onClick={() =>
                          isEditing
                            ? setEditingCategoryId(null)
                            : openLimitEditor(row)
                        }
                        className="text-left text-[15px] font-medium hover:underline"
                        aria-label={`Set monthly budget for ${row.categoryName}`}
                      >
                        {row.categoryName}
                      </button>

                      {isOver ? (
                        <span className="text-[14px] font-medium text-over">
                          Rs {formatMinorLK(overByMinor)} over
                        </span>
                      ) : hasLimit ? (
                        <span className="text-[14px] text-muted-ink">
                          Rs {formatMinorLK(row.usedMinor)} of{" "}
                          {formatMinorLK(row.limitMinor)}
                        </span>
                      ) : (
                        <button
                          type="button"
                          onClick={() => openLimitEditor(row)}
                          className="text-[13px] text-muted-ink underline hover:text-ink"
                        >
                          {row.usedMinor > 0
                            ? `Rs ${formatMinorLK(row.usedMinor)} spent · Set limit`
                            : "Set limit"}
                        </button>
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

                    {isEditing && (
                      <form
                        onSubmit={(e) => handleSaveLimit(e, row)}
                        className="mt-1 flex items-center gap-2"
                      >
                        <span className="text-[13px] text-muted-ink">Rs</span>
                        <input
                          type="number"
                          inputMode="decimal"
                          step="1"
                          min="0"
                          placeholder="0 to clear"
                          value={limitInput}
                          onChange={(e) => setLimitInput(e.target.value)}
                          autoFocus
                          className="tc-num w-32 rounded-full border border-line bg-transparent px-3 py-1 text-[14px] outline-none"
                        />
                        <button
                          type="submit"
                          disabled={savingLimit}
                          className="rounded-full bg-ink px-3.5 py-1 text-[13px] font-medium text-paper disabled:opacity-50"
                        >
                          {savingLimit ? "Saving..." : "Save"}
                        </button>
                        <button
                          type="button"
                          onClick={() => setEditingCategoryId(null)}
                          className="px-2 py-1 text-[13px] text-muted-ink"
                        >
                          Cancel
                        </button>
                      </form>
                    )}
                  </li>
                );
              })}
            </ul>
          )}
        </div>
      </main>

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