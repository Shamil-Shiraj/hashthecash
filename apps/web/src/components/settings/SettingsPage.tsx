"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { authClient } from "@/lib/auth-client";
import { BottomNavBar, TopHeader } from "@/components/thecash/AppChrome";
import type { BanknoteAccount } from "@/components/thecash/BanknoteCard";
import {
  AddTransactionSheet,
  type CategoryOption,
} from "@/components/thecash/AddTransactionSheet";

export default function SettingsPage({
  monthLabel,
  todayStr,
  user,
  accounts,
  categories,
}: {
  monthLabel: string;
  todayStr: string;
  user: { name: string; email: string };
  accounts: readonly BanknoteAccount[];
  categories: readonly CategoryOption[];
}) {
  const router = useRouter();
  const [addOpen, setAddOpen] = useState(false);
  const [toast, setToast] = useState<string | null>(null);

  useEffect(() => {
    if (!toast) return;
    const t = window.setTimeout(() => setToast(null), 1700);
    return () => window.clearTimeout(t);
  }, [toast]);

  return (
    <div className="tc-app tc-laptop-app">
      <TopHeader
        monthLabel={monthLabel}
        active="settings"
        onAdd={() => setAddOpen(true)}
      />

      <main className="mt-10 md:mt-12">
        <div className="mx-auto grid w-full max-w-110 gap-6 md:max-w-none md:grid-cols-2">
          <h1 className="text-[19px] font-semibold tracking-[-0.01em] md:col-span-2">
            Settings
          </h1>

          {/* Profile */}
          <section className="rounded-[22px] border border-line bg-surface p-5">
            <h2 className="text-[13px] font-medium text-muted-ink">Profile</h2>
            <p className="mt-2 text-[17px] font-semibold">{user.name}</p>
            <p className="text-[14px] text-muted-ink">{user.email}</p>
          </section>

          {/* Preferences & Management */}
          <section className="divide-y divide-line rounded-[22px] border border-line bg-surface px-5">
            <div className="flex items-center justify-between py-4">
              <span className="text-[15px]">Currency</span>
              <span className="text-[14px] font-medium text-muted-ink">
                Sri Lankan Rupee (LKR)
              </span>
            </div>
            <div className="flex items-center justify-between py-4">
              <span className="text-[15px]">Appearance</span>
              <span className="text-[14px] font-medium text-muted-ink">
                System default
              </span>
            </div>
            <Link
              href="/categories"
              className="flex items-center justify-between py-4 text-[15px] hover:underline"
            >
              <span>Manage categories</span>
              <span className="text-muted-ink">›</span>
            </Link>
          </section>

          {/* Logout */}
          <button
            type="button"
            onClick={async () => {
              await authClient.signOut();
              router.push("/login");
              router.refresh();
            }}
            style={{ color: "var(--over)" }}
            className="w-full rounded-2xl border border-over/40 py-3.5 text-[15px] font-semibold hover:bg-over/10 md:col-span-2 md:mx-auto md:w-72"
          >
            Log out
          </button>
        </div>
      </main>

      <BottomNavBar active="settings" onAdd={() => setAddOpen(true)} />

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
          className="fixed bottom-24 left-1/2 z-50 -translate-x-1/2 rounded-full bg-ink px-4 py-2 text-[14px] font-medium text-paper shadow-lg"
        >
          {toast}
        </div>
      )}
    </div>
  );
}