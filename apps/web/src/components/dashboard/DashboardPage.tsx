"use client";

import { useEffect, useMemo, useRef, useState } from "react";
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

type DashboardTransaction = {
  type: string;
  amountMinor: number;
  date: string;
  categoryId: string | null;
};

export type DashboardPageProps = {
  month: string;
  monthLabel: string;
  todayStr: string;
  monthTxs: DashboardTransaction[];
  accounts: readonly BanknoteAccount[];
  categories: readonly CategoryOption[];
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
  const sweep = Math.min(endDeg - startDeg, 359.95);
  const actualEnd = startDeg + sweep;
  const largeArc = sweep > 180 ? 1 : 0;

  const p1 = {
    x: cx + outerR * Math.cos(toRad(startDeg)),
    y: cy + outerR * Math.sin(toRad(startDeg)),
  };
  const p2 = {
    x: cx + outerR * Math.cos(toRad(actualEnd)),
    y: cy + outerR * Math.sin(toRad(actualEnd)),
  };
  const p3 = {
    x: cx + innerR * Math.cos(toRad(actualEnd)),
    y: cy + innerR * Math.sin(toRad(actualEnd)),
  };
  const p4 = {
    x: cx + innerR * Math.cos(toRad(startDeg)),
    y: cy + innerR * Math.sin(toRad(startDeg)),
  };

  return [
    `M ${p1.x.toFixed(2)} ${p1.y.toFixed(2)}`,
    `A ${outerR} ${outerR} 0 ${largeArc} 1 ${p2.x.toFixed(2)} ${p2.y.toFixed(2)}`,
    `L ${p3.x.toFixed(2)} ${p3.y.toFixed(2)}`,
    `A ${innerR} ${innerR} 0 ${largeArc} 0 ${p4.x.toFixed(2)} ${p4.y.toFixed(2)}`,
    "Z",
  ].join(" ");
}

export default function DashboardPage({
  month,
  monthLabel,
  todayStr,
  monthTxs,
  accounts,
  categories,
}: DashboardPageProps) {
  const router = useRouter();
  const [addOpen, setAddOpen] = useState(false);
  const [toast, setToast] = useState<string | null>(null);
  const [selectedCategoryId, setSelectedCategoryId] = useState<string | null>(
    null
  );
  const [activeDate, setActiveDate] = useState<string | null>(null);
  const [chartContainerWidth, setChartContainerWidth] = useState(640);
  const chartContainerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!toast) return;
    const timer = window.setTimeout(() => setToast(null), 1700);
    return () => window.clearTimeout(timer);
  }, [toast]);

  const categoryColorMap = useMemo(
    () =>
      buildCategoryColorMap(
        categories.filter((category) => category.type === "expense")
      ),
    [categories]
  );

  const breakdown = useMemo(
    () =>
      categories
        .filter((category) => category.type === "expense")
        .map((category) => ({
          id: category.id,
          name: category.name,
          spent: monthTxs
            .filter(
              (tx) =>
                tx.type === "expense" && tx.categoryId === category.id
            )
            .reduce((sum, tx) => sum + tx.amountMinor, 0),
          color: categoryColorMap.get(category.id) ?? "#F97316",
        }))
        .filter((item) => item.spent > 0)
        .sort((a, b) => b.spent - a.spent),
    [categories, monthTxs, categoryColorMap]
  );

  const totalSpentMinor = breakdown.reduce(
    (sum, item) => sum + item.spent,
    0
  );
  const selectedItem =
    breakdown.find((item) => item.id === selectedCategoryId) ?? null;
  const { points, maxMinor } = useMemo(
    () => buildDailySpendingSeries(monthTxs),
    [monthTxs]
  );
  const activePoint = points.find((point) => point.date === activeDate) ?? null;

  useEffect(() => {
    const container = chartContainerRef.current;
    if (!container) return;

    const observer = new ResizeObserver(([entry]) => {
      if (entry.contentRect.width > 0) {
        setChartContainerWidth(entry.contentRect.width);
      }
    });
    observer.observe(container);
    return () => observer.disconnect();
  }, [points.length]);

  const padX = 28;
  const width = Math.max(
    chartContainerWidth,
    padX * 2 + Math.max(points.length, 1) * 64
  );

  // Auto-scroll Daily Spending line chart to the latest date
  useEffect(() => {
    const container = chartContainerRef.current;
    if (!container) return;
    container.scrollLeft = container.scrollWidth;
  }, [month, points.length, width]);

  const height = 220;
  const padTop = 24;
  const padBottom = 38;
  const usableW = width - padX * 2;
  const usableH = height - padTop - padBottom;
  const getX = (index: number) =>
    points.length > 1
      ? padX + (index / (points.length - 1)) * usableW
      : width / 2;
  const getY = (value: number) =>
    padTop + usableH - (value / maxMinor) * usableH;
  const polylineStr = points
    .map(
      (point, index) =>
        `${getX(index).toFixed(1)},${getY(point.spentMinor).toFixed(1)}`
    )
    .join(" ");

  const size = 200;
  const center = size / 2;
  const baseOuterR = center - 5;
  const innerR = baseOuterR - 26;
  const gapDeg = breakdown.length > 1 ? 1.8 : 0;
  const categorySlices = breakdown.map((item, index) => {
    const cumulativeDeg = breakdown
      .slice(0, index)
      .reduce(
        (sum, previous) => sum + (previous.spent / totalSpentMinor) * 360,
        0
      );
    const sweepDeg = (item.spent / totalSpentMinor) * 360;
    return {
      item,
      startDeg: cumulativeDeg + gapDeg / 2,
      endDeg:
        cumulativeDeg +
        Math.max(sweepDeg - gapDeg / 2, gapDeg / 2 + 1.5),
    };
  });

  return (
    <div className="tc-app tc-laptop-app pb-28 md:pb-12">
      <TopHeader
        month={month}
        monthLabel={monthLabel}
        active="dashboard"
        onMonthChange={(nextMonth) => {
          setActiveDate(null);
          router.push(`/dashboard?month=${nextMonth}`);
        }}
        onAdd={() => setAddOpen(true)}
      />

      <main className="mt-6 px-4 md:mt-12 md:px-0">
        <div className="mx-auto w-full max-w-xl md:max-w-none">
          <h1 className="text-[19px] font-semibold tracking-[-0.01em]">
            Dashboard · {monthLabel}
          </h1>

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
                    {categorySlices.map(({ item, startDeg, endDeg }) => {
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
                            setSelectedCategoryId((previous) =>
                              previous === item.id ? null : item.id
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

                <div className="w-full flex-1 space-y-1.5">
                  {breakdown.map((item) => {
                    const sharePct = Math.round(
                      (item.spent / totalSpentMinor) * 100
                    );
                    const isSelected = selectedCategoryId === item.id;

                    return (
                      <button
                        key={item.id}
                        type="button"
                        onClick={() =>
                          setSelectedCategoryId((previous) =>
                            previous === item.id ? null : item.id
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

          <section className="mt-5 rounded-[22px] border border-line bg-surface p-4 sm:p-5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h2 className="text-[15px] font-semibold text-ink">
                  Daily Spending
                </h2>
                <p className="text-xs text-muted-ink">
                  {activePoint
                    ? `${activePoint.label} · Rs ${formatMinorLK(activePoint.spentMinor)}`
                    : "Hover or tap any date to inspect"}
                </p>
              </div>
              <span className="text-xs text-muted-ink">
                Peak: Rs {formatMinorLK(maxMinor)}
              </span>
            </div>

            {points.length === 0 ? (
              <p className="mt-4 text-sm text-muted-ink">
                No expenses recorded for {monthLabel} yet.
              </p>
            ) : (
              <div
                ref={chartContainerRef}
                className="relative mt-4 overflow-x-auto pb-2"
              >
                <svg
                  viewBox={`0 0 ${width} ${height}`}
                  className="block h-56"
                  style={{ width }}
                  aria-label={`Daily spending in ${monthLabel}`}
                  role="img"
                  onMouseLeave={() => setActiveDate(null)}
                >
                  <line
                    x1={padX}
                    y1={padTop + usableH}
                    x2={width - padX}
                    y2={padTop + usableH}
                    stroke="var(--line)"
                    strokeWidth={1}
                  />
                  {activePoint &&
                    (() => {
                      const index = points.findIndex(
                        (point) => point.date === activePoint.date
                      );
                      const x = getX(index);
                      return (
                        <line
                          x1={x}
                          y1={padTop}
                          x2={x}
                          y2={padTop + usableH}
                          stroke="var(--ink)"
                          strokeOpacity={0.3}
                          strokeDasharray="4 4"
                          strokeWidth={1}
                        />
                      );
                    })()}
                  {points.length > 1 && (
                    <polyline
                      points={polylineStr}
                      fill="none"
                      stroke="var(--ink)"
                      strokeWidth={2.5}
                      strokeLinejoin="round"
                      strokeLinecap="round"
                    />
                  )}
                  {points.map((point, index) => {
                    const x = getX(index);
                    const y = getY(point.spentMinor);
                    const isActive = activeDate === point.date;

                    return (
                      <g
                        key={point.date}
                        className="cursor-pointer"
                        onMouseEnter={() => setActiveDate(point.date)}
                        onClick={() => setActiveDate(point.date)}
                      >
                        <rect
                          x={
                            x -
                            Math.max(
                              12,
                              usableW / Math.max(points.length * 2, 2)
                            )
                          }
                          y={padTop}
                          width={Math.max(
                            24,
                            usableW / Math.max(points.length, 1)
                          )}
                          height={usableH + padBottom}
                          fill="transparent"
                        />
                        <circle
                          cx={x}
                          cy={y}
                          r={isActive ? 6 : 3.5}
                          fill={isActive ? "#F97316" : "var(--ink)"}
                          stroke="var(--surface)"
                          strokeWidth={isActive ? 2 : 0}
                        />
                        <text
                          x={x}
                          y={height - 10}
                          textAnchor="middle"
                          fontSize={11}
                          fill={isActive ? "var(--ink)" : "var(--muted)"}
                          fontWeight={isActive ? 600 : 400}
                        >
                          {point.label}
                        </text>
                      </g>
                    );
                  })}
                </svg>
              </div>
            )}
          </section>
        </div>
      </main>

      <BottomNavBar active="dashboard" onAdd={() => setAddOpen(true)} />

      <AddTransactionSheet
        open={addOpen}
        onClose={() => setAddOpen(false)}
        accounts={accounts}
        categories={categories}
        todayStr={todayStr}
        onSaved={(message) => setToast(message)}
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