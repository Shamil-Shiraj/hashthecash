"use client";

import { useEffect, useMemo, useState } from "react";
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

const CATEGORY_CHART_COLORS = [
  "#F97316", // Tangerine
  "#06B6D4", // Cyan
  "#EC4899", // Magenta Pink
  "#8B5CF6", // Violet
  "#10B981", // Mint Emerald
  "#EAB308", // Amber Yellow
  "#F43F5E", // Coral Rose
  "#6366F1", // Indigo
  "#14B8A6", // Teal
  "#84CC16", // Lime
];

function getCategoryColor(categoryId: string, fallbackIndex: number): string {
  let hash = 0;
  for (let i = 0; i < categoryId.length; i++) {
    hash = (hash * 31 + categoryId.charCodeAt(i)) >>> 0;
  }
  return CATEGORY_CHART_COLORS[
    (hash + fallbackIndex) % CATEGORY_CHART_COLORS.length
  ];
}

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
    return new Map<string, string>(
      rows.map((row, idx) => [
        row.categoryId,
        getCategoryColor(row.categoryId, idx),
      ])
    );
  }, [rows]);

  const breakdown = useMemo(() => {
    return rows
      .filter((r) => r.usedMinor > 0)
      .map((r) => ({
        id: r.categoryId,
        name: r.categoryName,
        spent: r.usedMinor,
        color: categoryColorMap.get(r.categoryId) ?? "#F97316",
      }))
      .sort((a, b) => b.spent - a.spent);
  }, [rows, categoryColorMap]);

  const totalSpentMinor = useMemo(
    () => breakdown.reduce((sum, item) => sum + item.spent, 0),
    [breakdown]
  );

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

  // Doughnut geometry
  const size = 184;
  const strokeWidth = 24;
  const radius = (size - strokeWidth) / 2;
  const circumference = 2 * Math.PI * radius;
  let cumulativeRatio = 0;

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
              Budgets this month
            </h1>
            <a
              href="/categories"
              className="shrink-0 rounded-full border border-line px-3.5 py-1 text-[13px] font-medium text-muted-ink hover:border-ink hover:text-ink"
            >
              Categories
            </a>
          </div>

          {/* Category Spending Doughnut Chart */}
          <section
            aria-label="Category spending breakdown"
            style={{
              backgroundColor: "var(--surface)",
              borderColor: "var(--line)",
            }}
            className="mt-6 rounded-[22px] border p-4 sm:p-6"
          >
            <div className="flex items-center justify-between gap-2">
              <h2 className="text-[15px] font-semibold text-ink">
                Category Spending
              </h2>
              <span className="text-[13px] text-muted-ink tabular-nums">
                {monthLabel}
              </span>
            </div>

            {breakdown.length === 0 ? (
              <p className="mt-3 text-[13px] text-muted-ink">
                No expenses recorded for {monthLabel} yet.
              </p>
            ) : (
              <div className="mt-5 flex flex-col items-center gap-6 sm:flex-row sm:items-center sm:gap-10">
                {/* SVG Doughnut */}
                <div className="relative flex h-46 w-46 shrink-0 items-center justify-center">
                  <svg
                    width={size}
                    height={size}
                    viewBox={`0 0 ${size} ${size}`}
                    role="img"
                    aria-label="Category expense distribution chart"
                  >
                    <circle
                      cx={size / 2}
                      cy={size / 2}
                      r={radius}
                      fill="transparent"
                      stroke="var(--line)"
                      strokeWidth={strokeWidth}
                    />
                    {breakdown.map((item) => {
                      const ratio = item.spent / totalSpentMinor;
                      const gap = breakdown.length > 1 ? 3 : 0;
                      const dashArray = `${Math.max(0, ratio * circumference - gap)} ${circumference}`;
                      const rotation = cumulativeRatio * 360 - 90;
                      cumulativeRatio += ratio;

                      return (
                        <circle
                          key={item.id}
                          cx={size / 2}
                          cy={size / 2}
                          r={radius}
                          fill="transparent"
                          stroke={item.color}
                          strokeWidth={strokeWidth}
                          strokeDasharray={dashArray}
                          strokeLinecap="butt"
                          transform={`rotate(${rotation} ${size / 2} ${size / 2})`}
                        />
                      );
                    })}
                  </svg>

                  <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center px-4 text-center">
                    <span className="text-[11px] text-muted-ink">
                      Total Spent
                    </span>
                    <span className="tc-num mt-0.5 text-[15px] font-bold text-ink">
                      Rs {formatMinorLK(totalSpentMinor)}
                    </span>
                  </div>
                </div>

                {/* Color-coded Category Legend */}
                <div className="w-full flex-1 space-y-2.5">
                  {breakdown.map((item) => {
                    const sharePct =
                      totalSpentMinor > 0
                        ? Math.round((item.spent / totalSpentMinor) * 100)
                        : 0;
                    return (
                      <div
                        key={item.id}
                        className="flex items-center justify-between gap-3 text-[13px] sm:text-[14px]"
                      >
                        <div className="flex min-w-0 items-center gap-2.5">
                          <span
                            className="h-2.5 w-2.5 shrink-0 rounded-full"
                            style={{ backgroundColor: item.color }}
                          />
                          <span className="truncate font-medium text-ink">
                            {item.name}
                          </span>
                        </div>
                        <span className="tc-num shrink-0 text-muted-ink">
                          Rs {formatMinorLK(item.spent)} · {sharePct}%
                        </span>
                      </div>
                    );
                  })}
                </div>
              </div>
            )}
          </section>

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
                const isEditing = editingCategoryId === row.categoryId;
                const catColor =
                  categoryColorMap.get(row.categoryId) ?? "#F97316";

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
                        <button
                          type="button"
                          onClick={() => openLimitEditor(row)}
                          className="shrink-0 text-[13px] text-muted-ink underline hover:text-ink"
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
                        className="mt-1 flex flex-wrap items-center gap-2"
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