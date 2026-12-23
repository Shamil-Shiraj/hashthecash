"use client";

import Link from "next/link";
import { shiftMonthKey } from "@/lib/ui/thecash";

export type NavTab = "home" | "dashboard" | "budgets" | "accounts" | "settings";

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
    <header className="tc-top flex items-center justify-between gap-2 px-4 pt-3 pb-2 md:px-0">
      <Link href="/" className="tc-logo shrink-0 text-[19px] sm:text-[21px]">
        #TheCash
      </Link>

      <nav className="tc-tabs hidden md:flex" aria-label="Primary">
        <Link href="/" aria-current={active === "home" ? "page" : undefined}>
          Home
        </Link>
        <Link
          href="/dashboard"
          aria-current={active === "dashboard" ? "page" : undefined}
        >
          Dashboard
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
        <Link
          href="/settings"
          aria-current={active === "settings" ? "page" : undefined}
        >
          Settings
        </Link>
      </nav>

      <div className="tc-top-right flex shrink-0 items-center gap-2 sm:gap-3">
        {month && onMonthChange ? (
          <div className="flex items-center gap-1 sm:gap-1.5">
            <button
              type="button"
              onClick={() => onMonthChange(shiftMonthKey(month, -1))}
              aria-label="Previous month"
              className="rounded-full px-1.5 py-0.5 text-[17px] text-muted-ink hover:text-ink"
            >
              ‹
            </button>
            <span className="tc-month whitespace-nowrap text-[13px] sm:text-[15px]">
              {monthLabel}
            </span>
            <button
              type="button"
              onClick={() => onMonthChange(shiftMonthKey(month, 1))}
              aria-label="Next month"
              className="rounded-full px-1.5 py-0.5 text-[17px] text-muted-ink hover:text-ink"
            >
              ›
            </button>
          </div>
        ) : (
          <span className="tc-month whitespace-nowrap text-[13px] sm:text-[15px]">
            {monthLabel}
          </span>
        )}

        <button
          type="button"
          className="tc-add tc-top-add hidden md:inline-flex"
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
  const tabs: Array<{ key: NavTab; href: string; label: string }> = [
    { key: "home", href: "/", label: "Home" },
    { key: "dashboard", href: "/dashboard", label: "Dashboard" },
    { key: "budgets", href: "/budgets", label: "Budgets" },
    { key: "accounts", href: "/accounts", label: "Accounts" },
    { key: "settings", href: "/settings", label: "Settings" },
  ];

  return (
    <>
      {/* Floating circle FAB above the bottom-right dock on mobile */}
      <button
        type="button"
        onClick={onAdd}
        aria-label="Add transaction"
        style={{ backgroundColor: "var(--ink)", color: "var(--paper)" }}
        className="fixed bottom-20 right-4 z-40 flex h-14 w-14 items-center justify-center rounded-full text-[28px] font-medium leading-none shadow-lg transition-transform active:scale-95 sm:right-5 md:hidden"
      >
        +
      </button>

      {/* Edge-to-edge docked bottom bar on mobile */}
      <nav
        aria-label="Primary"
        style={{ backgroundColor: "var(--surface)", borderColor: "var(--line)" }}
        className="fixed inset-x-0 bottom-0 z-30 flex items-center justify-around border-t px-2 pb-[calc(10px+env(safe-area-inset-bottom,0px))] pt-2.5 md:hidden"
      >
        {tabs.map((t) => {
          const isCurrent = active === t.key;
          return (
            <Link
              key={t.key}
              href={t.href}
              aria-current={isCurrent ? "page" : undefined}
              className={`flex flex-1 flex-col items-center gap-1 py-1 text-[13px] font-medium ${
                isCurrent ? "text-ink" : "text-muted-ink"
              }`}
            >
              <span>{t.label}</span>
              <span
                className={`h-0.5 w-6 rounded-full ${
                  isCurrent ? "bg-ink" : "bg-transparent"
                }`}
              />
            </Link>
          );
        })}
      </nav>
    </>
  );
}