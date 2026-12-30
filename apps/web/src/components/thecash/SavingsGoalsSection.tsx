"use client";

import { useEffect, useState } from "react";
import { formatMinorLK } from "@/lib/ui/thecash";
import type { BanknoteAccount } from "@/components/thecash/BanknoteCard";

export type GoalItem = {
  id: string;
  name: string;
  targetAmountMinor: number;
  currentAmountMinor: number;
  accountId: string | null;
  targetDate: string | null;
};

type Props = {
  accounts: readonly BanknoteAccount[];
};

export function SavingsGoalsSection({ accounts }: Props) {
  const savingsAccounts = accounts.filter((account) => account.type === "savings");
  const [goals, setGoals] = useState<GoalItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [showForm, setShowForm] = useState(false);
  const [contributingId, setContributingId] = useState<string | null>(null);
  const [contribAmount, setContribAmount] = useState("");
  const [busyId, setBusyId] = useState<string | null>(null);
  const [toast, setToast] = useState<string | null>(null);

  // Create form state
  const [name, setName] = useState("");
  const [targetAmount, setTargetAmount] = useState("");
  const [targetDate, setTargetDate] = useState("");
  const [accountId, setAccountId] = useState("");

  useEffect(() => {
    if (!toast) return;
    const t = window.setTimeout(() => setToast(null), 2000);
    return () => window.clearTimeout(t);
  }, [toast]);

  async function loadGoals() {
    setLoading(true);
    try {
      const res = await fetch("/api/goals", { cache: "no-store" });
      if (!res.ok) return;
      const data = await res.json();
      setGoals(data.items ?? []);
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    loadGoals();
  }, []);

  async function handleCreate(e: React.FormEvent) {
    e.preventDefault();
    const numeric = Number(targetAmount);
    if (!name.trim() || !Number.isFinite(numeric) || numeric <= 0) {
      setToast("Enter a goal name and valid target amount.");
      return;
    }

    const res = await fetch("/api/goals", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        name: name.trim(),
        targetAmountMinor: Math.round(numeric * 100),
        accountId: accountId || null,
        targetDate: targetDate || null,
      }),
    });

    if (!res.ok) {
      setToast("Could not create goal.");
      return;
    }

    setName("");
    setTargetAmount("");
    setTargetDate("");
    setAccountId("");
    setShowForm(false);
    setToast("Savings goal added.");
    await loadGoals();
  }

  async function handleContribute(e: React.FormEvent, id: string) {
    e.preventDefault();
    const numeric = Number(contribAmount);
    if (!Number.isFinite(numeric) || numeric <= 0) {
      setToast("Enter a valid contribution amount.");
      return;
    }

    setBusyId(id);
    try {
      const res = await fetch(`/api/goals/${id}/contribute`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ amountMinor: Math.round(numeric * 100) }),
      });

      if (!res.ok) {
        setToast("Could not add funds.");
        return;
      }

      setContribAmount("");
      setContributingId(null);
      setToast("Funds added to goal.");
      await loadGoals();
    } finally {
      setBusyId(null);
    }
  }

  return (
    <section className="mt-10 border-t border-line pt-8" aria-label="Savings goals">
      <div className="mb-4 flex items-center justify-between gap-2">
        <div>
          <h2 className="text-[18px] font-semibold">Savings Goals</h2>
          <p className="text-[13px] text-muted-ink">
            Track progress toward big purchases or emergency funds.
          </p>
        </div>
        <button
          type="button"
          onClick={() => setShowForm((v) => !v)}
          className="rounded-full border border-line px-3.5 py-1.5 text-[12px] font-medium text-muted-ink transition hover:border-ink/40 hover:text-ink"
        >
          {showForm ? "Cancel" : "+ Add goal"}
        </button>
      </div>

      {showForm && (
        <form
          onSubmit={handleCreate}
          className="mb-6 grid grid-cols-1 gap-3 rounded-2xl border border-line p-4 sm:grid-cols-2"
        >
          <input
            type="text"
            placeholder="Goal name (e.g. Emergency Fund)"
            value={name}
            onChange={(e) => setName(e.target.value)}
            required
            className="rounded-lg border border-line bg-transparent px-3 py-2 text-[14px]"
          />

          <input
            type="number"
            step="0.01"
            min="0.01"
            placeholder="Target amount (LKR)"
            value={targetAmount}
            onChange={(e) => setTargetAmount(e.target.value)}
            required
            className="rounded-lg border border-line bg-transparent px-3 py-2 text-[14px]"
          />

          <input
            type="date"
            value={targetDate}
            onChange={(e) => setTargetDate(e.target.value)}
            className="rounded-lg border border-line bg-transparent px-3 py-2 text-[14px]"
          />

          <select
            value={accountId}
            onChange={(e) => setAccountId(e.target.value)}
            className="rounded-lg border border-line bg-transparent px-3 py-2 text-[14px]"
          >
            <option value="">Manual tracking (no linked account)</option>
            {savingsAccounts.map((account) => (
              <option key={account.id} value={account.id}>
                Link: {account.name}
              </option>
            ))}
          </select>

          <button
            type="submit"
            className="rounded-full bg-ink px-4 py-2 text-[13px] font-medium text-paper transition hover:opacity-90"
          >
            Save goal
          </button>
        </form>
      )}

      {loading ? (
        <p className="text-[14px] text-muted-ink">Loading savings goals...</p>
      ) : goals.length === 0 ? (
        <p className="tc-empty">
          No savings goals yet. Tap + Add goal to start tracking a target.
        </p>
      ) : (
        <ul className="grid gap-6 md:grid-cols-2 md:gap-x-14 md:gap-y-8">
          {goals.map((goal) => {
            const linkedAccount = goal.accountId
              ? accounts.find((account) => account.id === goal.accountId) ?? null
              : null;
            const effectiveCurrentMinor = linkedAccount
              ? linkedAccount.balanceMinor
              : goal.currentAmountMinor;
            const percent =
              goal.targetAmountMinor > 0
                ? Math.min(
                    100,
                    Math.max(
                      0,
                      (effectiveCurrentMinor / goal.targetAmountMinor) * 100
                    )
                  )
                : 0;
            const isComplete = effectiveCurrentMinor >= goal.targetAmountMinor;
            const isContributing = contributingId === goal.id;

            return (
              <li key={goal.id} className="flex flex-col gap-2">
                <div className="flex items-baseline justify-between gap-3">
                  <div className="min-w-0">
                    <span className="truncate text-[15px] font-medium">
                      {goal.name}
                    </span>
                    {goal.targetDate && (
                      <span className="ml-2 text-[12px] text-muted-ink">
                        by {goal.targetDate}
                      </span>
                    )}
                  </div>

                  <span className="shrink-0 text-[13px] text-muted-ink sm:text-[14px]">
                    Rs {formatMinorLK(effectiveCurrentMinor)} of{" "}
                    {formatMinorLK(goal.targetAmountMinor)}
                  </span>
                </div>

                <div
                  className="tc-rl"
                  role="img"
                  aria-label={`${goal.name} progress`}
                >
                  <i style={{ width: `${percent}%` }} />
                </div>

                <div className="flex items-center justify-between gap-2 pt-1">
                  <span className="text-[12px] text-muted-ink">
                    {isComplete ? "Target reached" : `${percent.toFixed(0)}% saved`}
                    {linkedAccount ? ` · Linked to ${linkedAccount.name}` : ""}
                  </span>

                  {!linkedAccount && (
                    <button
                      type="button"
                      onClick={() =>
                        setContributingId((prev) =>
                          prev === goal.id ? null : goal.id
                        )
                      }
                      className="rounded-full border border-line px-3 py-1 text-[12px] font-medium transition hover:border-ink/40 hover:text-ink"
                    >
                      {isContributing ? "Cancel" : "+ Add funds"}
                    </button>
                  )}
                </div>

                {isContributing && (
                  <form
                    onSubmit={(e) => handleContribute(e, goal.id)}
                    className="mt-1 flex flex-wrap items-center gap-2"
                  >
                    <span className="text-[13px] text-muted-ink">Rs</span>
                    <input
                      type="number"
                      inputMode="decimal"
                      step="0.01"
                      min="0.01"
                      placeholder="Amount"
                      value={contribAmount}
                      onChange={(e) => setContribAmount(e.target.value)}
                      autoFocus
                      className="tc-num w-32 rounded-full border border-line bg-transparent px-3 py-1 text-[14px] outline-none"
                    />
                    <button
                      type="submit"
                      disabled={busyId === goal.id}
                      className="rounded-full bg-ink px-3.5 py-1 text-[13px] font-medium text-paper disabled:opacity-50"
                    >
                      {busyId === goal.id ? "Adding..." : "Add"}
                    </button>
                  </form>
                )}
              </li>
            );
          })}
        </ul>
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