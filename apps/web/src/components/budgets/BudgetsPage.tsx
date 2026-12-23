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
import {
  buildCategoryColorMap,
  buildDailySpendingSeries,
} from "@hashthecash/shared-finance";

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
  dailySpendingTransactions: Array<{
    type: string;
    amountMinor: number;
    date: string;
  }>;
};

function createDoughnutSlicePath(
  cx: number,
  cy: number,
  innerR: number,
  outerR: number,
  startDeg: number,
  endDeg: number
): string {
  const toRad = (deg: number) => ((deg - 90) * Math.PI) / 180;
  // Clamp full 360° single-category ring slightly below 360 so SVG arc commands render cleanly
  const sweep = Math.min(endDeg - startDeg, 359.95);
  const actualEnd = startDeg + sweep;
  const largeArc = sweep > 180 ? 1 : 0;

  const p1 = { x: cx + outerR * Math.cos(toRad(startDeg)), y: cy + outerR * Math.sin(toRad(startDeg)) };
  const p2 = { x: cx + outerR * Math.cos(toRad(actualEnd)), y: cy + outerR * Math.sin(toRad(actualEnd)) };
  const p3 = { x: cx + innerR * Math.cos(toRad(actualEnd)), y: cy + innerR * Math.sin(toRad(actualEnd)) };
  const p4 = { x: cx + innerR * Math.cos(toRad(startDeg)), y: cy + innerR * Math.sin(toRad(startDeg)) };

  return [
    `M ${p1.x.toFixed(2)} ${p1.y.toFixed(2)}`,
    `A ${outerR} ${outerR} 0 ${largeArc} 1 ${p2.x.toFixed(2)} ${p2.y.toFixed(2)}`,
    `L ${p3.x.toFixed(2)} ${p3.y.toFixed(2)}`,
    `A ${innerR} ${innerR} 0 ${largeArc} 0 ${p4.x.toFixed(2)} ${p4.y.toFixed(2)}`,
    "Z",
  ].join(" ");
}

export default function BudgetsPage({
  month,
  monthLabel,
  todayStr,
  rows,
  accounts,
  categories,
  dailySpendingTransactions,
}: BudgetsPageProps) {
  const router = useRouter();
  const [addOpen, setAddOpen] = useState(false);
  const [toast, setToast] = useState<string | null>(null);
  const [selectedCategoryId, setSelectedCategoryId] = useState<string | null>(
    null
  );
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

  const selectedItem = useMemo(
    () => breakdown.find((item) => item.id === selectedCategoryId) ?? null,
    [breakdown, selectedCategoryId]
  );

  const dailySeries = useMemo(
    () => buildDailySpendingSeries(month, dailySpendingTransactions),
    [month, dailySpendingTransactions]
  );
  const dailyChartPoints = dailySeries.totals
    .map((val, index) => {
      const x =
        8 +
        (dailySeries.daysInMonth > 1
          ? (index / (dailySeries.daysInMonth - 1)) * 584
          : 292);
      const y = 12 + 116 - (val / dailySeries.maxMinor) * 116;
      return `${x.toFixed(1)},${y.toFixed(1)}`;
    })
    .join(" ");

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

  // Doughnut wedge geometry (5px outer margin prevents clipping when a slice expands)
  const size = 200;
  const center = size / 2;
  const baseOuterR = center - 5;
  const innerR = baseOuterR - 26;
  const gapDeg = breakdown.length > 1 ? 1.8 : 0;
  let cumulativeDeg = 0;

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
              Dashboard · {monthLabel}
            </h1>
            <a
              href="/categories"
              className="shrink-0 rounded-full border border-line px-3.5 py-1 text-[13px] font-medium text-muted-ink hover:border-ink hover:text-ink"
            >
              Categories
            </a>
          </div>

          {/* Interactive Category Spending Doughnut Chart */}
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
              <span className="text-[12px] text-muted-ink">
                {selectedItem ? "Click slice to reset" : "Click slice for details"}
              </span>
            </div>

            {breakdown.length === 0 ? (
              <p className="mt-3 text-[13px] text-muted-ink">
                No expenses recorded for {monthLabel} yet.
              </p>
            ) : (
              <div className="mt-5 flex flex-col items-center gap-6 sm:flex-row sm:items-center sm:gap-10">
                {/* SVG Doughnut */}
                <div className="relative flex h-50 w-50 shrink-0 items-center justify-center">
                  <svg
                    width={size}
                    height={size}
                    viewBox={`0 0 ${size} ${size}`}
                    role="img"
                    aria-label="Category expense distribution chart"
                  >
                    <circle
                      cx={center}
                      cy={center}
                      r={(baseOuterR + innerR) / 2}
                      fill="transparent"
                      stroke="var(--line)"
                      strokeWidth={baseOuterR - innerR}
                    />
                    {breakdown.map((item) => {
                      const sweepDeg = (item.spent / totalSpentMinor) * 360;
                      const startDeg = cumulativeDeg + gapDeg / 2;
                      const endDeg =
                        cumulativeDeg +
                        Math.max(sweepDeg - gapDeg / 2, gapDeg / 2 + 1.5);
                      cumulativeDeg += sweepDeg;

                      const isSelected = selectedCategoryId === item.id;
                      const isDimmed =
                        Boolean(selectedCategoryId) && !isSelected;
                      const outerR = isSelected ? baseOuterR + 4 : baseOuterR;

                      return (
                        <path
                          key={item.id}
                          d={createDoughnutSlicePath(
                            center,
                            center,
                            innerR,
                            outerR,
                            startDeg,
                            endDeg
                          )}
                          fill={item.color}
                          fillOpacity={isDimmed ? 0.3 : 1}
                          className="cursor-pointer transition-opacity duration-200"
                          onClick={() =>
                            setSelectedCategoryId((prev) =>
                              prev === item.id ? null : item.id
                            )
                          }
                        />
                      );
                    })}
                  </svg>

                  <button
                    type="button"
                    onClick={() => setSelectedCategoryId(null)}
                    className="absolute inset-0 m-auto flex h-28 w-28 flex-col items-center justify-center rounded-full px-2 text-center"
                  >
                    <span
                      className="line-clamp-1 text-[11px] font-semibold"
                      style={{
                        color: selectedItem ? selectedItem.color : "var(--muted)",
                      }}
                    >
                      {selectedItem ? selectedItem.name : "Total Spent"}
                    </span>
                    <span className="tc-num mt-0.5 text-[15px] font-bold text-ink">
                      Rs{" "}
                      {formatMinorLK(
                        selectedItem ? selectedItem.spent : totalSpentMinor
                      )}
                    </span>
                    {selectedItem && totalSpentMinor > 0 && (
                      <span className="mt-0.5 text-[11px] text-muted-ink">
                        {Math.round(
                          (selectedItem.spent / totalSpentMinor) * 100
                        )}
                        % of total
                      </span>
                    )}
                  </button>
                </div>

                {/* Color-coded Category Legend */}
                <div className="w-full flex-1 space-y-1.5">
                  {breakdown.map((item) => {
                    const sharePct =
                      totalSpentMinor > 0
                        ? Math.round((item.spent / totalSpentMinor) * 100)
                        : 0;
                    const isSelected = selectedCategoryId === item.id;

                    return (
                      <button
                        key={item.id}
                        type="button"
                        onClick={() =>
                          setSelectedCategoryId((prev) =>
                            prev === item.id ? null : item.id
                          )
                        }
                        style={
                          isSelected
                            ? { backgroundColor: "var(--paper)" }
                            : undefined
                        }
                        className="flex w-full items-center justify-between gap-3 rounded-xl px-2.5 py-1.5 text-left text-[13px] transition-colors hover:opacity-90 sm:text-[14px]"
                      >
                        <div className="flex min-w-0 items-center gap-2.5">
                          <span
                            className="h-2.5 w-2.5 shrink-0 rounded-full"
                            style={{ backgroundColor: item.color }}
                          />
                          <span
                            className={`truncate text-ink ${
                              isSelected ? "font-bold" : "font-medium"
                            }`}
                          >
                            {item.name}
                          </span>
                        </div>
                        <span className="tc-num shrink-0 font-semibold text-ink">
                          Rs {formatMinorLK(item.spent)}{" "}
                          <span className="font-normal text-muted-ink">
                            · {sharePct}%
                          </span>
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>
            )}
          </section>

          <section
            aria-label="Daily spending"
            style={{
              backgroundColor: "var(--surface)",
              borderColor: "var(--line)",
            }}
            className="mt-5 rounded-[22px] border p-4 sm:p-6"
          >
            <div className="flex items-center justify-between gap-2">
              <h2 className="text-[15px] font-semibold text-ink">
                Daily Spending
              </h2>
              <span className="text-[12px] text-muted-ink">
                Peak: Rs {formatMinorLK(dailySeries.maxMinor)}
              </span>
            </div>
            <svg
              viewBox="0 0 600 140"
              className="w-full h-36"
              role="img"
              aria-label={`Daily spending for ${monthLabel}`}
            >
              <polyline
                points={dailyChartPoints}
                fill="none"
                stroke="var(--ink)"
                strokeWidth={2.5}
                strokeLinejoin="round"
                strokeLinecap="round"
              />
              {dailySeries.totals.map((val, index) => {
                if (val <= 0) return null;
                const cx =
                  8 +
                  (dailySeries.daysInMonth > 1
                    ? (index / (dailySeries.daysInMonth - 1)) * 584
                    : 292);
                const cy = 12 + 116 - (val / dailySeries.maxMinor) * 116;
                return (
                  <circle
                    key={index}
                    cx={cx}
                    cy={cy}
                    r={3}
                    fill="#F97316"
                  />
                );
              })}
            </svg>
            <div className="flex justify-between text-[11px] text-muted-ink">
              <span>Day 1</span>
              <span>Day {Math.round(dailySeries.daysInMonth / 2)}</span>
              <span>Day {dailySeries.daysInMonth}</span>
            </div>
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