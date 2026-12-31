"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { authClient } from "@/lib/auth-client";
import { BottomNavBar, TopHeader } from "@/components/thecash/AppChrome";
import { ThemeSelect } from "@/components/thecash/ThemeSelect";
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
  const [feedbackOpen, setFeedbackOpen] = useState(false);
  const [feedbackType, setFeedbackType] = useState<
    "Bug" | "Feature Request" | "Complaint"
  >("Bug");
  const [feedbackMessage, setFeedbackMessage] = useState("");
  const [feedbackError, setFeedbackError] = useState<string | null>(null);

  useEffect(() => {
    if (!toast) return;
    const t = window.setTimeout(() => setToast(null), 1700);
    return () => window.clearTimeout(t);
  }, [toast]);

  function submitFeedback(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const details = feedbackMessage.trim();
    if (!details) {
      setFeedbackError("Enter a few details before sending.");
      return;
    }

    const subject = encodeURIComponent(`[#TheCash] ${feedbackType}`);
    const body = encodeURIComponent(
      `Platform: Web\nUser: ${user.email}\nType: ${feedbackType}\n\nDetails:\n${details}`
    );
    window.location.href =
      `mailto:shamilshiraj01@gmail.com?subject=${subject}&body=${body}`;
    setFeedbackOpen(false);
    setFeedbackMessage("");
    setFeedbackError(null);
  }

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
          <section className="divide-y divide-line rounded-[22px] border border-line bg-surface px-5 pb-2">
            <div className="flex items-center justify-between py-4">
              <span className="text-[15px]">Currency</span>
              <span className="text-[14px] font-medium text-muted-ink">
                Sri Lankan Rupee (LKR)
              </span>
            </div>
            <div className="flex items-center justify-between py-4">
              <span className="text-[15px]">Appearance</span>
              <ThemeSelect />
            </div>
            <Link
              href="/categories"
              className="group -mx-3 flex items-center justify-between rounded-xl px-3 py-4 text-[15px] transition-colors hover:bg-ink/5 hover:text-ink"
            >
              <span>Manage categories</span>
              <span className="text-muted-ink transition-transform group-hover:translate-x-0.5">
                ›
              </span>
            </Link>
            <button
              type="button"
              onClick={() => {
                setFeedbackError(null);
                setFeedbackOpen(true);
              }}
              className="-mx-3 flex w-[calc(100%+1.5rem)] items-center justify-between rounded-xl px-3 py-4 text-left text-[15px] transition-colors hover:bg-ink/5 hover:text-ink"
            >
              <span>
                <span className="block">Report / Suggest Features</span>
                <span className="mt-0.5 block text-[13px] text-muted-ink">
                  Share complaints, bugs, or ideas for #TheCash
                </span>
              </span>
              <span className="text-muted-ink">Send ›</span>
            </button>
          </section>

          <section className="rounded-[22px] border border-line bg-surface p-5 md:col-span-2">
            <h2 className="text-[13px] font-medium text-muted-ink">Data export</h2>
            <div className="mt-3 flex flex-wrap gap-2">
              <Link
                href="/api/transactions/export"
                className="rounded-full border border-line px-4 py-2 text-[13px] font-medium text-muted-ink transition hover:border-ink/40 hover:text-ink"
              >
                Export CSV
              </Link>
              <Link
                href="/api/backup"
                className="rounded-full border border-line px-4 py-2 text-[13px] font-medium text-muted-ink transition hover:border-ink/40 hover:text-ink"
              >
                Export Backup (JSON)
              </Link>
            </div>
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

      {feedbackOpen && (
        <div className="fixed inset-0 z-60 flex items-end justify-center bg-black/55 p-4 sm:items-center">
          <button
            type="button"
            aria-label="Close feedback form"
            onClick={() => setFeedbackOpen(false)}
            className="absolute inset-0 cursor-default"
          />
          <section
            role="dialog"
            aria-modal="true"
            aria-labelledby="feedback-title"
            className="relative z-10 w-full max-w-lg rounded-3xl border border-line bg-surface p-5 text-ink shadow-2xl"
          >
            <div className="flex items-center justify-between gap-4">
              <h2 id="feedback-title" className="text-[18px] font-semibold">
                Report / Suggest Features
              </h2>
              <button
                type="button"
                onClick={() => setFeedbackOpen(false)}
                aria-label="Close feedback form"
                className="rounded-full px-2 py-1 text-muted-ink transition-colors hover:bg-ink/5 hover:text-ink"
              >
                ✕
              </button>
            </div>

            <form onSubmit={submitFeedback} className="mt-5 flex flex-col gap-4">
              <div>
                <label
                  htmlFor="feedback-type"
                  className="mb-1.5 block text-[13px] text-muted-ink"
                >
                  What would you like to share?
                </label>
                <select
                  id="feedback-type"
                  value={feedbackType}
                  onChange={(e) =>
                    setFeedbackType(
                      e.target.value as "Bug" | "Feature Request" | "Complaint"
                    )
                  }
                  className="w-full rounded-xl border border-line bg-surface px-3.5 py-3 text-[15px] outline-none focus-visible:ring-2 focus-visible:ring-xfer"
                >
                  <option value="Bug">Bug</option>
                  <option value="Feature Request">Feature Request</option>
                  <option value="Complaint">Complaint</option>
                </select>
              </div>

              <div>
                <label
                  htmlFor="feedback-message"
                  className="mb-1.5 block text-[13px] text-muted-ink"
                >
                  Details
                </label>
                <textarea
                  id="feedback-message"
                  value={feedbackMessage}
                  onChange={(e) => {
                    setFeedbackMessage(e.target.value);
                    setFeedbackError(null);
                  }}
                  rows={5}
                  placeholder="Tell us what happened or what you would like to see..."
                  className="w-full resize-y rounded-xl border border-line bg-transparent px-3.5 py-3 text-[15px] outline-none placeholder:text-muted-ink focus-visible:ring-2 focus-visible:ring-xfer"
                />
              </div>

              {feedbackError && (
                <p role="alert" className="text-[13px] text-over">
                  {feedbackError}
                </p>
              )}

              <div className="flex justify-end gap-3">
                <button
                  type="button"
                  onClick={() => setFeedbackOpen(false)}
                  className="rounded-xl border border-line px-4 py-2.5 text-[14px] font-medium text-muted-ink transition-colors hover:bg-ink/5 hover:text-ink"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="rounded-xl bg-ink px-4 py-2.5 text-[14px] font-semibold text-paper transition-opacity hover:opacity-85"
                >
                  Send feedback
                </button>
              </div>
            </form>
          </section>
        </div>
      )}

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