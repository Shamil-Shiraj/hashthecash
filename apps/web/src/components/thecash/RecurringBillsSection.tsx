"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { formatMinorLK } from "@/lib/ui/thecash";

export type RecurringRuleItem = {
  id: string;
  type: "income" | "expense" | "transfer";
  amountMinor: number;
  accountId: string;
  toAccountId: string | null;
  categoryId: string | null;
  payee: string | null;
  note: string | null;
  frequency: "weekly" | "monthly" | "yearly";
  nextRunDate: string;
  isActive: boolean;
};

type OptionItem = { id: string; name: string };

type Props = {
  accounts: readonly OptionItem[];
  categories: readonly (OptionItem & { type?: "income" | "expense" })[];
  todayStr: string;
};

export function RecurringBillsSection({ accounts, categories, todayStr }: Props) {
  const router = useRouter();
  const [rules, setRules] = useState<RecurringRuleItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [showForm, setShowForm] = useState(false);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [toast, setToast] = useState<string | null>(null);

  // Form state
  const [type, setType] = useState<"expense" | "income" | "transfer">("expense");
  const [amount, setAmount] = useState("");
  const [payee, setPayee] = useState("");
  const [accountId, setAccountId] = useState(accounts[0]?.id ?? "");
  const [toAccountId, setToAccountId] = useState(accounts[1]?.id ?? "");
  const [categoryId, setCategoryId] = useState(categories[0]?.id ?? "");
  const [frequency, setFrequency] = useState<"weekly" | "monthly" | "yearly">("monthly");
  const [nextRunDate, setNextRunDate] = useState(todayStr);

  useEffect(() => {
    if (!toast) return;
    const t = window.setTimeout(() => setToast(null), 2000);
    return () => window.clearTimeout(t);
  }, [toast]);

  async function loadRules() {
    setLoading(true);
    try {
      const res = await fetch("/api/recurring", { cache: "no-store" });
      if (!res.ok) return;
      const data = await res.json();
      setRules(data.items ?? []);
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    loadRules();
  }, []);

  async function handleCreate(e: React.FormEvent) {
    e.preventDefault();
    const numeric = Number(amount);
    if (!Number.isFinite(numeric) || numeric <= 0) {
      setToast("Enter a valid amount.");
      return;
    }

    const res = await fetch("/api/recurring", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        type,
        amountMinor: Math.round(numeric * 100),
        accountId,
        toAccountId: type === "transfer" ? toAccountId || null : null,
        categoryId: type === "transfer" ? null : categoryId || null,
        payee: payee.trim() || null,
        note: null,
        frequency,
        nextRunDate,
      }),
    });

    if (!res.ok) {
      setToast("Could not save rule.");
      return;
    }

    setAmount("");
    setPayee("");
    setShowForm(false);
    setToast("Recurring rule added.");
    await loadRules();
  }

  async function handleLogNow(id: string) {
    setBusyId(id);
    try {
      const res = await fetch(`/api/recurring/${id}/run`, { method: "POST" });
      if (!res.ok) {
        setToast("Failed to log transaction.");
        return;
      }
      setToast("Logged & next date updated.");
      await loadRules();
      router.refresh();
    } finally {
      setBusyId(null);
    }
  }

  const accountName = (id: string) => accounts.find((a) => a.id === id)?.name ?? "Account";
  const categoryName = (id: string | null) =>
    id ? categories.find((c) => c.id === id)?.name ?? null : null;

  return (
    <section className="mt-10 border-t border-line pt-8" aria-label="Recurring bills">
      <div className="mb-4 flex items-center justify-between gap-2">
        <div>
          <h2 className="text-[18px] font-semibold">Recurring Bills</h2>
          <p className="text-[13px] text-muted-ink">
            Fixed monthly, weekly, or yearly commitments.
          </p>
        </div>
        <button
          type="button"
          onClick={() => setShowForm((v) => !v)}
          className="rounded-full border border-line px-3.5 py-1.5 text-[12px] font-medium text-muted-ink transition hover:border-ink/40 hover:text-ink"
        >
          {showForm ? "Cancel" : "+ Add rule"}
        </button>
      </div>

      {showForm && (
        <form
          onSubmit={handleCreate}
          className="mb-6 grid grid-cols-1 gap-3 rounded-2xl border border-line p-4 sm:grid-cols-2"
        >
          <select
            value={type}
            onChange={(e) => setType(e.target.value as typeof type)}
            className="rounded-lg border border-line bg-transparent px-3 py-2 text-[14px]"
          >
            <option value="expense">Expense</option>
            <option value="income">Income</option>
            <option value="transfer">Transfer</option>
          </select>

          <input
            type="number"
            step="0.01"
            min="0.01"
            placeholder="Amount (LKR)"
            value={amount}
            onChange={(e) => setAmount(e.target.value)}
            required
            className="rounded-lg border border-line bg-transparent px-3 py-2 text-[14px]"
          />

          <input
            type="text"
            placeholder="Payee / Title (e.g. Dialog Broadband)"
            value={payee}
            onChange={(e) => setPayee(e.target.value)}
            className="rounded-lg border border-line bg-transparent px-3 py-2 text-[14px]"
          />

          <select
            value={frequency}
            onChange={(e) => setFrequency(e.target.value as typeof frequency)}
            className="rounded-lg border border-line bg-transparent px-3 py-2 text-[14px]"
          >
            <option value="weekly">Weekly</option>
            <option value="monthly">Monthly</option>
            <option value="yearly">Yearly</option>
          </select>

          <select
            value={accountId}
            onChange={(e) => setAccountId(e.target.value)}
            className="rounded-lg border border-line bg-transparent px-3 py-2 text-[14px]"
          >
            {accounts.map((a) => (
              <option key={a.id} value={a.id}>
                {a.name}
              </option>
            ))}
          </select>

          {type === "transfer" ? (
            <select
              value={toAccountId}
              onChange={(e) => setToAccountId(e.target.value)}
              className="rounded-lg border border-line bg-transparent px-3 py-2 text-[14px]"
            >
              {accounts.map((a) => (
                <option key={a.id} value={a.id}>
                  To: {a.name}
                </option>
              ))}
            </select>
          ) : (
            <select
              value={categoryId}
              onChange={(e) => setCategoryId(e.target.value)}
              className="rounded-lg border border-line bg-transparent px-3 py-2 text-[14px]"
            >
              <option value="">No category</option>
              {categories.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </select>
          )}

          <input
            type="date"
            value={nextRunDate}
            onChange={(e) => setNextRunDate(e.target.value)}
            required
            className="rounded-lg border border-line bg-transparent px-3 py-2 text-[14px]"
          />

          <button
            type="submit"
            className="rounded-full bg-ink px-4 py-2 text-[13px] font-medium text-paper transition hover:opacity-90"
          >
            Save rule
          </button>
        </form>
      )}

      {loading ? (
        <p className="text-[14px] text-muted-ink">Loading recurring rules...</p>
      ) : rules.length === 0 ? (
        <p className="tc-empty">
          No recurring bills yet. Tap + Add rule to track rent, subscriptions, or salary.
        </p>
      ) : (
        <div className="divide-y divide-line/60">
          {rules.map((rule) => {
            const subline = [
              rule.frequency,
              `Due ${rule.nextRunDate}`,
              categoryName(rule.categoryId),
              accountName(rule.accountId),
            ]
              .filter(Boolean)
              .join(" · ");

            const isDue = rule.nextRunDate <= todayStr;

            return (
              <div
                key={rule.id}
                className="flex flex-wrap items-center justify-between gap-3 py-3"
              >
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-2">
                    <span className="truncate font-medium">
                      {rule.payee || rule.note || "Recurring item"}
                    </span>
                    {isDue && (
                      <span className="rounded-full bg-ink/10 px-2 py-0.5 text-[11px] font-medium text-ink">
                        Due
                      </span>
                    )}
                  </div>
                  <div className="truncate text-[12px] text-muted-ink">{subline}</div>
                </div>

                <div className="flex items-center gap-3">
                  <span
                    className={
                      rule.type === "income"
                        ? "tc-num tc-amt tc-income"
                        : rule.type === "transfer"
                          ? "tc-num tc-amt tc-transfer"
                          : "tc-num tc-amt"
                    }
                  >
                    {rule.type === "income" ? "+" : rule.type === "expense" ? "−" : ""}
                    {formatMinorLK(rule.amountMinor)}
                  </span>

                  <button
                    type="button"
                    disabled={busyId === rule.id}
                    onClick={() => handleLogNow(rule.id)}
                    className="rounded-full border border-line px-3 py-1 text-[12px] font-medium transition hover:border-ink/40 hover:text-ink disabled:opacity-50"
                  >
                    {busyId === rule.id ? "Logging..." : "Log now"}
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {toast && (
        <div
          role="status"
          aria-live="polite"
          className="fixed bottom-24 left-1/2 z-50 -translate-x-1/2 rounded-full bg-ink px-4 py-2 text-[14px] font-medium text-paper shadow-lg md:bottom-8"
        >
          {toast}
        </div>
      )}
    </section>
  );
}