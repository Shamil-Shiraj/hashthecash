"use client";

import Link from "next/link";
import { shiftMonthKey } from "@/lib/ui/thecash";

export type NavTab = "home" | "budgets" | "accounts";

export function TopHeader({
  monthLabel,
  active,
  onAdd,
  month,
  onMonthChange,
}: {
  monthLabel: string;
  active: NavTab;
  onAdd: () => void;
  month?: string;
  onMonthChange?: (nextMonth: string) => void;
}) {
  return (
    <header className="tc-top">
      <Link href="/" className="tc-logo">
        #TheCash
      </Link>

      <nav className="tc-tabs hidden md:flex" aria-label="Primary">
        <Link href="/" aria-current={active === "home" ? "page" : undefined}>
          Home
        </Link>
        <Link
          href="/budgets"
          aria-current={active === "budgets" ? "page" : undefined}
        >
          Budgets
        </Link>
        <Link
          href="/accounts"
          aria-current={active === "accounts" ? "page" : undefined}
        >
          Accounts
        </Link>
      </nav>

      <div className="tc-top-right">
        {month && onMonthChange ? (
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => onMonthChange(shiftMonthKey(month, -1))}
              aria-label="Previous month"
              className="rounded-full px-2 py-0.5 text-[16px] text-muted-ink hover:text-ink"
            >
              ‹
            </button>
            <span className="tc-month">{monthLabel}</span>
            <button
              type="button"
              onClick={() => onMonthChange(shiftMonthKey(month, 1))}
              aria-label="Next month"
              className="rounded-full px-2 py-0.5 text-[16px] text-muted-ink hover:text-ink"
            >
              ›
            </button>
          </div>
        ) : (
          <span className="tc-month">{monthLabel}</span>
        )}

        <button
          type="button"
          className="tc-add tc-top-add"
          aria-label="Add transaction"
          onClick={onAdd}
        >
          + Add
        </button>
      </div>
    </header>
  );
}

export function BottomNavBar({
  active,
  onAdd,
}: {
  active: NavTab;
  onAdd: () => void;
}) {
  return (
    <nav className="tc-nav" aria-label="Primary">
      <div className="tc-tabs">
        <Link href="/" aria-current={active === "home" ? "page" : undefined}>
          Home
        </Link>
        <Link
          href="/budgets"
          aria-current={active === "budgets" ? "page" : undefined}
        >
          Budgets
        </Link>
        <Link
          href="/accounts"
          aria-current={active === "accounts" ? "page" : undefined}
        >
          Accounts
        </Link>
      </div>

      <button
        type="button"
        className="tc-add"
        aria-label="Add transaction"
        onClick={onAdd}
      >
        + Add
      </button>
    </nav>
  );
}