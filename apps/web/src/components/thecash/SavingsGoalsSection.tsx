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

function getDaysRemainingLabel(
  targetDate: string | null | undefined
): string | null {
  if (!targetDate || !/^\d{4}-\d{2}-\d{2}$/.test(targetDate)) return null;

  const now = new Date();
  const todayUtc = Date.UTC(now.getFullYear(), now.getMonth(), now.getDate());
  const [y, m, d] = targetDate.split("-").map(Number);
  const targetUtc = Date.UTC(y, m - 1, d);
  const diffDays = Math.round((targetUtc - todayUtc) / 86_400_000);

  if (diffDays > 1) return `${diffDays} days left`;
  if (diffDays === 1) return "1 day left";
  if (diffDays === 0) return "Due today";
  const overdue = Math.abs(diffDays);
  return overdue === 1 ? "1 day overdue" : `${overdue} days overdue`;
}

export function SavingsGoalsSection({ accounts }: Props) {
  const savingsAccounts = accounts.filter((account) => account.type === "savings");
  const [goals, setGoals] = useState<GoalItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [modalOpen, setModalOpen] = useState(false);
  const [editingGoal, setEditingGoal] = useState<GoalItem | null>(null);
  const [deletingGoal, setDeletingGoal] = useState<GoalItem | null>(null);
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

  function openAddModal() {
    setEditingGoal(null);
    setName("");
    setTargetAmount("");
    setTargetDate("");
    setAccountId("");
    setModalOpen(true);
  }

  function openEditModal(goal: GoalItem) {
    setEditingGoal(goal);
    setName(goal.name);
    setTargetAmount(String(goal.targetAmountMinor / 100));
    setTargetDate(goal.targetDate ?? "");
    setAccountId(goal.accountId ?? "");
    setModalOpen(true);
  }

  async function handleSave(e: React.FormEvent) {
    e.preventDefault();
    const numeric = Number(targetAmount);
    if (!name.trim() || !Number.isFinite(numeric) || numeric <= 0) {
      setToast("Enter a goal name and valid target amount.");
      return;
    }

    const payload = {
      name: name.trim(),
      targetAmountMinor: Math.round(numeric * 100),
      targetDate: targetDate || null,
      accountId: accountId || null,
    };
    const res = await fetch(
      editingGoal ? `/api/goals/${editingGoal.id}` : "/api/goals",
      {
        method: editingGoal ? "PATCH" : "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      }
    );

    if (!res.ok) {
      setToast(editingGoal ? "Could not update goal." : "Could not create goal.");
      return;
    }

    const wasEditing = editingGoal !== null;
    setModalOpen(false);
    setEditingGoal(null);
    setToast(wasEditing ? "Savings goal updated." : "Savings goal added.");
    await loadGoals();
  }

  async function handleConfirmDelete() {
    if (!deletingGoal) return;
    setBusyId(deletingGoal.id);
    try {
      const res = await fetch(`/api/goals/${deletingGoal.id}`, {
        method: "DELETE",
      });
      if (!res.ok) {
        setToast("Could not delete goal.");
        return;
      }
      setDeletingGoal(null);
      setToast("Savings goal deleted.");
      await loadGoals();
    } catch {
      setToast("Could not delete goal.");
    } finally {
      setBusyId(null);
    }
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
    <section
      className="mt-8 w-full border-t border-line pt-6"
      aria-label="Savings goals"
    >
      <div className="mb-4 flex items-center justify-between gap-2">
        <div>
          <h2 className="text-[18px] font-semibold">Savings Goals</h2>
          <p className="text-[13px] text-muted-ink">
            Track progress toward big purchases or emergency funds.
          </p>
        </div>
        <button
          type="button"
          onClick={openAddModal}
          className="rounded-full border border-line px-3.5 py-1.5 text-[12px] font-medium text-muted-ink transition hover:border-ink/40 hover:text-ink"
        >
          + Add goal
        </button>
      </div>

      {modalOpen && (
        <div
          className="fixed inset-0 z-50 flex items-end justify-center bg-black/50 p-0 sm:items-center sm:p-4"
          onClick={() => setModalOpen(false)}
        >
        <form
        onSubmit={handleSave}
          onClick={(event) => event.stopPropagation()}
          className="w-full max-w-md rounded-t-3xl border border-line bg-surface p-5 text-ink shadow-xl sm:rounded-3xl"
        >
          <div className="mb-4 flex items-center justify-between">
            <h3 className="text-[17px] font-semibold">
              {editingGoal ? "Edit savings goal" : "New savings goal"}
            </h3>
            <button
              type="button"
              onClick={() => setModalOpen(false)}
              className="rounded-full border border-line px-3 py-1 text-[12px] text-muted-ink hover:text-ink"
            >
              Close
            </button>
          </div>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <input
            type="text"
            placeholder="Goal name (e.g. Emergency Fund)"
            value={name}
            onChange={(e) => setName(e.target.value)}
            required
            className="rounded-xl border border-line bg-transparent px-3 py-2.5 text-[14px]"
          />

          <input
            type="number"
            step="0.01"
            min="0.01"
            placeholder="Target amount (LKR)"
            value={targetAmount}
            onChange={(e) => setTargetAmount(e.target.value)}
            required
            className="rounded-xl border border-line bg-transparent px-3 py-2.5 text-[14px]"
          />

          <input
            type="date"
            value={targetDate}
            onChange={(e) => setTargetDate(e.target.value)}
            className="rounded-xl border border-line bg-transparent px-3 py-2.5 text-[14px]"
          />

          <select
            value={accountId}
            onChange={(e) => setAccountId(e.target.value)}
            className="rounded-xl border border-line bg-transparent px-3 py-2.5 text-[14px]"
          >
            <option value="">Manual tracking (no linked account)</option>
            {savingsAccounts.map((account) => (
              <option key={account.id} value={account.id}>
                Link: {account.name}
              </option>
            ))}
          </select>

          </div>
          <div className="mt-5 flex gap-2.5">
            <button
              type="button"
              onClick={() => setModalOpen(false)}
              className="flex-1 rounded-2xl border border-line py-2.5 text-[14px] font-medium text-muted-ink"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="flex-2 rounded-2xl bg-ink py-2.5 text-[14px] font-medium text-paper transition hover:opacity-90"
            >
              {editingGoal ? "Save changes" : "Save goal"}
            </button>
          </div>
        </form>
        </div>
      )}

      {loading ? (
        <p className="text-[14px] text-muted-ink">Loading savings goals...</p>
      ) : goals.length === 0 ? (
        <p className="tc-empty">
          No savings goals yet. Tap + Add goal to start tracking a target.
        </p>
      ) : (
        <ul className="grid w-full gap-6">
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
            const daysLabel = getDaysRemainingLabel(goal.targetDate);
            const isComplete = effectiveCurrentMinor >= goal.targetAmountMinor;
            return (
              <li key={goal.id} className="flex w-full flex-col gap-2">
                <div className="flex items-baseline justify-between gap-3">
                  <div className="min-w-0">
                    <span className="truncate text-[15px] font-medium">
                      {goal.name}
                    </span>
                    {goal.targetDate && (
                      <span className="ml-2 text-[12px] text-muted-ink">
                        by {goal.targetDate}
                        {daysLabel ? ` · ${daysLabel}` : ""}
                      </span>
                    )}
                  </div>

                  <span className="shrink-0 text-[13px] text-muted-ink sm:text-[14px]">
                    Rs {formatMinorLK(effectiveCurrentMinor)} of{" "}
                    {formatMinorLK(goal.targetAmountMinor)}
                  </span>
                </div>

                <div
                  className="tc-rl w-full"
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

                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => openEditModal(goal)}
                      className="rounded-full border border-line px-3 py-1 text-[12px] font-medium text-muted-ink transition hover:border-ink/40 hover:text-ink"
                    >
                      Edit
                    </button>
                    <button
                      type="button"
                      onClick={() => setDeletingGoal(goal)}
                      className="rounded-full border border-line px-3 py-1 text-[12px] font-medium text-over transition hover:border-over/60"
                    >
                      Delete
                    </button>
                    {!linkedAccount && (
                      <button
                        type="button"
                        onClick={() => {
                          setContribAmount("");
                          setContributingId(goal.id);
                        }}
                        className="rounded-full border border-line px-3 py-1 text-[12px] font-medium transition hover:border-ink/40 hover:text-ink"
                      >
                        + Add funds
                      </button>
                    )}
                  </div>
                </div>

              </li>
            );
          })}
        </ul>
      )}

      {contributingId && (
        <div
          className="fixed inset-0 z-50 flex items-end justify-center bg-black/50 p-0 sm:items-center sm:p-4"
          onClick={() => setContributingId(null)}
        >
          <form
            onSubmit={(event) => handleContribute(event, contributingId)}
            onClick={(event) => event.stopPropagation()}
            className="w-full max-w-md rounded-t-3xl border border-line bg-surface p-5 text-ink shadow-xl sm:rounded-3xl"
          >
            <div className="mb-4 flex items-center justify-between">
              <h3 className="text-[17px] font-semibold">Add funds</h3>
              <button
                type="button"
                onClick={() => setContributingId(null)}
                className="rounded-full border border-line px-3 py-1 text-[12px] text-muted-ink hover:text-ink"
              >
                Close
              </button>
            </div>
            <label className="flex items-center gap-2 text-[13px] text-muted-ink">
              Rs
              <input
                type="number"
                inputMode="decimal"
                step="0.01"
                min="0.01"
                placeholder="Amount"
                value={contribAmount}
                onChange={(event) => setContribAmount(event.target.value)}
                autoFocus
                className="tc-num w-full rounded-xl border border-line bg-transparent px-3 py-2.5 text-[14px] text-ink"
              />
            </label>
            <div className="mt-5 flex gap-2.5">
              <button
                type="button"
                onClick={() => setContributingId(null)}
                className="flex-1 rounded-2xl border border-line py-2.5 text-[14px] font-medium text-muted-ink"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={busyId === contributingId}
                className="flex-2 rounded-2xl bg-ink py-2.5 text-[14px] font-medium text-paper disabled:opacity-50"
              >
                {busyId === contributingId ? "Adding..." : "Add funds"}
              </button>
            </div>
          </form>
        </div>
      )}

      {deletingGoal && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/55 p-4"
          onClick={() => setDeletingGoal(null)}
        >
          <div
            onClick={(event) => event.stopPropagation()}
            className="w-full max-w-sm rounded-3xl border border-line bg-surface p-5 text-ink shadow-xl"
          >
            <h3 className="text-[17px] font-semibold">Delete savings goal?</h3>
            <p className="mt-1.5 text-[14px] text-muted-ink">
              “{deletingGoal.name}” will be removed from your savings goals.
            </p>
            <div className="mt-5 flex gap-2.5">
              <button
                type="button"
                onClick={() => setDeletingGoal(null)}
                className="flex-1 rounded-2xl border border-line py-2.5 text-[14px] font-medium text-muted-ink"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={busyId === deletingGoal.id}
                onClick={handleConfirmDelete}
                className="flex-1 rounded-2xl bg-over py-2.5 text-[14px] font-medium text-white disabled:opacity-50"
              >
                {busyId === deletingGoal.id ? "Deleting..." : "Delete"}
              </button>
            </div>
          </div>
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