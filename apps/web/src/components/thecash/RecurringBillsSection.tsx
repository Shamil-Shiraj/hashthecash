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
  frequency: "weekly" | "every_30_days" | "every_31_days" | "monthly" | "yearly";
  nextRunDate: string;
  isActive: boolean;
};

type OptionItem = { id: string; name: string };

const FREQUENCY_LABELS: Record<RecurringRuleItem["frequency"], string> = {
  weekly: "Weekly",
  every_30_days: "Every 30 days",
  every_31_days: "Every 31 days",
  monthly: "Monthly",
  yearly: "Yearly",
};

type Props = {
  accounts: readonly OptionItem[];
  categories: readonly (OptionItem & { type?: "income" | "expense" })[];
  todayStr: string;
};

export function RecurringBillsSection({ accounts, categories, todayStr }: Props) {
  const router = useRouter();
  const [rules, setRules] = useState<RecurringRuleItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [modalOpen, setModalOpen] = useState(false);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [deletingRule, setDeletingRule] = useState<RecurringRuleItem | null>(
    null
  );
  const [toast, setToast] = useState<string | null>(null);

  // Form state
  const [type, setType] = useState<"expense" | "income" | "transfer">("expense");
  const [amount, setAmount] = useState("");
  const [payee, setPayee] = useState("");
  const [accountId, setAccountId] = useState(accounts[0]?.id ?? "");
  const [toAccountId, setToAccountId] = useState(accounts[1]?.id ?? "");
  const [categoryId, setCategoryId] = useState(categories[0]?.id ?? "");
  const [frequency, setFrequency] =
    useState<RecurringRuleItem["frequency"]>("monthly");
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
    if (type === "transfer" && (!toAccountId || toAccountId === accountId)) {
      setToast("Choose a different destination account.");
      return;
    }

    const payload = {
      type,
      amountMinor: Math.round(numeric * 100),
      accountId,
      toAccountId: type === "transfer" ? toAccountId || null : null,
      categoryId: type === "transfer" ? null : categoryId || null,
      payee: payee.trim() || null,
      ...(editingId ? {} : { note: null }),
      frequency,
      nextRunDate,
    };
    const res = await fetch(
      editingId ? `/api/recurring/${editingId}` : "/api/recurring",
      {
        method: editingId ? "PATCH" : "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      }
    );

    if (!res.ok) {
      setToast(editingId ? "Could not update rule." : "Could not save rule.");
      return;
    }

    const wasEditing = editingId !== null;
    setEditingId(null);
    setAmount("");
    setPayee("");
    setModalOpen(false);
    setToast(wasEditing ? "Recurring rule updated." : "Recurring rule added.");
    await loadRules();
  }

  function handleEdit(rule: RecurringRuleItem) {
    setType(rule.type);
    setAmount(String(rule.amountMinor / 100));
    setPayee(rule.payee ?? "");
    setAccountId(rule.accountId);
    setToAccountId(rule.toAccountId ?? "");
    setCategoryId(rule.categoryId ?? "");
    setFrequency(rule.frequency);
    setNextRunDate(rule.nextRunDate);
    setEditingId(rule.id);
    setModalOpen(true);
  }

  async function handleConfirmDelete() {
    if (!deletingRule) return;
    const id = deletingRule.id;
    setBusyId(id);
    try {
      const res = await fetch(`/api/recurring/${id}`, { method: "DELETE" });
      if (!res.ok) {
        setToast("Could not delete rule.");
        return;
      }
      setDeletingRule(null);
      setToast("Recurring rule deleted.");
      await loadRules();
    } catch {
      setToast("Could not delete rule.");
    } finally {
      setBusyId(null);
    }
  }

  async function handleLogNow(rule: RecurringRuleItem) {
    if (rule.nextRunDate !== todayStr) {
      setToast(`Cannot log yet — due date (${rule.nextRunDate}) is not today.`);
      return;
    }

    setBusyId(rule.id);
    try {
      const res = await fetch(`/api/recurring/${rule.id}/run`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ today: todayStr }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setToast(data.error || "Failed to log transaction.");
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
            Fixed weekly, 30-day, monthly, or yearly commitments.
          </p>
        </div>
        <button
          type="button"
          onClick={() => {
            setEditingId(null);
            setType("expense");
            setAmount("");
            setPayee("");
            setAccountId(accounts[0]?.id ?? "");
            setToAccountId(accounts[1]?.id ?? "");
            setCategoryId(categories[0]?.id ?? "");
            setFrequency("monthly");
            setNextRunDate(todayStr);
            setModalOpen(true);
          }}
          className="rounded-full border border-line px-3.5 py-1.5 text-[12px] font-medium text-muted-ink transition hover:border-ink/40 hover:text-ink"
        >
          + Add rule
        </button>
      </div>

      {modalOpen && (
        <div
          className="fixed inset-0 z-50 flex items-end justify-center bg-black/50 p-0 sm:items-center sm:p-4"
          onClick={() => setModalOpen(false)}
        >
        <form
          onSubmit={handleCreate}
          onClick={(event) => event.stopPropagation()}
          className="w-full max-w-md rounded-t-3xl border border-line bg-surface p-5 text-ink shadow-xl sm:rounded-3xl"
        >
          <div className="mb-4 flex items-center justify-between">
            <h3 className="text-[17px] font-semibold">
              {editingId ? "Edit recurring bill" : "New recurring bill"}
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
          <select
            value={type}
            onChange={(e) => setType(e.target.value as typeof type)}
            className="rounded-xl border border-line bg-transparent px-3 py-2.5 text-[14px]"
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
            className="tc-num rounded-xl border border-line bg-transparent px-3 py-2.5 text-[14px]"
          />

          <input
            type="text"
            placeholder="Dialog reload, Rent..."
            value={payee}
            onChange={(e) => setPayee(e.target.value)}
            className="rounded-xl border border-line bg-transparent px-3 py-2.5 text-[14px] sm:col-span-2"
          />

          <select
            value={frequency}
            onChange={(e) =>
              setFrequency(e.target.value as RecurringRuleItem["frequency"])
            }
            className="rounded-xl border border-line bg-transparent px-3 py-2.5 text-[14px]"
          >
            {Object.entries(FREQUENCY_LABELS).map(([value, label]) => (
              <option key={value} value={value}>
                {label}
              </option>
            ))}
          </select>

          <select
            value={accountId}
            onChange={(e) => setAccountId(e.target.value)}
            className="rounded-xl border border-line bg-transparent px-3 py-2.5 text-[14px]"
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
              className="rounded-xl border border-line bg-transparent px-3 py-2.5 text-[14px]"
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
              className="rounded-xl border border-line bg-transparent px-3 py-2.5 text-[14px]"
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
            className="rounded-xl border border-line bg-transparent px-3 py-2.5 text-[14px]"
          />

          </div>
          <div className="mt-5 flex gap-2.5">
            <button
              type="button"
              onClick={() => setModalOpen(false)}
              className="flex-1 rounded-2xl border border-line py-2.5 text-[14px] font-medium text-muted-ink hover:text-ink"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="flex-2 rounded-2xl bg-ink py-2.5 text-[14px] font-medium text-paper transition hover:opacity-90"
            >
              {editingId ? "Save changes" : "Save rule"}
            </button>
          </div>
        </form>
        </div>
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
              FREQUENCY_LABELS[rule.frequency],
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
                    onClick={() => handleLogNow(rule)}
                    className="rounded-full border border-line px-3 py-1 text-[12px] font-medium transition hover:border-ink/40 hover:text-ink disabled:opacity-50"
                  >
                    {busyId === rule.id ? "Logging..." : "Log now"}
                  </button>
                  <button
                    type="button"
                    disabled={busyId === rule.id}
                    onClick={() => handleEdit(rule)}
                    className="rounded-full border border-line px-3 py-1 text-[12px] font-medium transition hover:border-ink/40 hover:text-ink disabled:opacity-50"
                  >
                    Edit
                  </button>
                  <button
                    type="button"
                    disabled={busyId === rule.id}
                    onClick={() => setDeletingRule(rule)}
                    className="rounded-full border border-line px-3 py-1 text-[12px] font-medium transition hover:border-ink/40 hover:text-ink disabled:opacity-50"
                  >
                    Delete
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {deletingRule && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/55 p-4"
          onClick={() => setDeletingRule(null)}
        >
          <div
            onClick={(event) => event.stopPropagation()}
            className="w-full max-w-sm rounded-3xl border border-line bg-surface p-5 text-ink shadow-xl"
          >
            <h3 className="text-[17px] font-semibold">Delete recurring bill?</h3>
            <p className="mt-1.5 text-[14px] text-muted-ink">
              “{deletingRule.payee || deletingRule.note || "Recurring item"}” will
              be removed permanently.
            </p>
            <div className="mt-5 flex gap-2.5">
              <button
                type="button"
                onClick={() => setDeletingRule(null)}
                className="flex-1 rounded-2xl border border-line py-2.5 text-[14px] font-medium text-muted-ink"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={busyId === deletingRule.id}
                onClick={handleConfirmDelete}
                className="flex-1 rounded-2xl bg-over py-2.5 text-[14px] font-medium text-white disabled:opacity-50"
              >
                {busyId === deletingRule.id ? "Deleting..." : "Delete"}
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