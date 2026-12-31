"use client";

import { useCallback, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { formatMinorLK } from "@/lib/ui/thecash";

type DebtItem = {
  id: string;
  direction: "owed_by_me" | "owed_to_me";
  personOrLender: string;
  principalMinor: number;
  paidMinor: number;
  startDate: string;
  dueDate: string | null;
  accountId: string | null;
  note: string | null;
};

type AccountOption = { id: string; name: string };

export function DebtsSection({
  accounts,
  todayStr,
}: {
  accounts: readonly AccountOption[];
  todayStr: string;
}) {
  const router = useRouter();
  const [debts, setDebts] = useState<DebtItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [toast, setToast] = useState<string | null>(null);
  const [modalOpen, setModalOpen] = useState(false);
  const [editingDebt, setEditingDebt] = useState<DebtItem | null>(null);
  const [direction, setDirection] =
    useState<DebtItem["direction"]>("owed_by_me");
  const [personOrLender, setPersonOrLender] = useState("");
  const [principal, setPrincipal] = useState("");
  const [startDate, setStartDate] = useState(todayStr);
  const [dueDate, setDueDate] = useState("");
  const [accountId, setAccountId] = useState("");
  const [note, setNote] = useState("");
  const [payingDebt, setPayingDebt] = useState<DebtItem | null>(null);
  const [payAmount, setPayAmount] = useState("");
  const [payAccountId, setPayAccountId] = useState("");
  const [deletingDebt, setDeletingDebt] = useState<DebtItem | null>(null);

  useEffect(() => {
    if (!toast) return;
    const timer = window.setTimeout(() => setToast(null), 2000);
    return () => window.clearTimeout(timer);
  }, [toast]);

  const fetchDebts = useCallback(async (): Promise<DebtItem[]> => {
    const res = await fetch("/api/debts", { cache: "no-store" });
    if (!res.ok) throw new Error("Could not load debts.");
    const data = await res.json();
    return data.items ?? [];
  }, []);

  async function refreshDebts() {
    try {
      setDebts(await fetchDebts());
    } catch (error) {
      setToast(error instanceof Error ? error.message : "Could not load debts.");
    }
  }

  useEffect(() => {
    let active = true;
    fetchDebts()
      .then((items) => {
        if (active) setDebts(items);
      })
      .catch((error: unknown) => {
        if (active) {
          setToast(
            error instanceof Error ? error.message : "Could not load debts."
          );
        }
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [fetchDebts]);

  function openAddModal() {
    setEditingDebt(null);
    setDirection("owed_by_me");
    setPersonOrLender("");
    setPrincipal("");
    setStartDate(todayStr);
    setDueDate("");
    setAccountId("");
    setNote("");
    setModalOpen(true);
  }

  function openEditModal(debt: DebtItem) {
    setEditingDebt(debt);
    setDirection(debt.direction);
    setPersonOrLender(debt.personOrLender);
    setPrincipal(String(debt.principalMinor / 100));
    setStartDate(debt.startDate);
    setDueDate(debt.dueDate ?? "");
    setAccountId(debt.accountId ?? "");
    setNote(debt.note ?? "");
    setModalOpen(true);
  }

  async function handleSave(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const amount = Number(principal);
    if (!personOrLender.trim() || !Number.isFinite(amount) || amount <= 0) {
      setToast("Enter a name and valid amount.");
      return;
    }

    setSaving(true);
    try {
      const res = await fetch(
        editingDebt ? `/api/debts/${editingDebt.id}` : "/api/debts",
        {
          method: editingDebt ? "PATCH" : "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            direction,
            personOrLender: personOrLender.trim(),
            principalMinor: Math.round(amount * 100),
            startDate,
            dueDate: dueDate || null,
            accountId: accountId || null,
            note: note.trim() || null,
          }),
        }
      );
      if (!res.ok) throw new Error("Could not save debt.");
      setModalOpen(false);
      setToast(editingDebt ? "Debt updated." : "Debt added.");
      await refreshDebts();
      router.refresh();
    } catch (error) {
      setToast(error instanceof Error ? error.message : "Could not save debt.");
    } finally {
      setSaving(false);
    }
  }

  async function handlePay(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!payingDebt) return;
    const amount = Number(payAmount);
    if (!Number.isFinite(amount) || amount <= 0) {
      setToast("Enter a valid payment amount.");
      return;
    }

    setBusyId(payingDebt.id);
    try {
      const res = await fetch(`/api/debts/${payingDebt.id}/pay`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          amountMinor: Math.round(amount * 100),
          accountId: payAccountId || null,
        }),
      });
      if (!res.ok) throw new Error("Could not record payment.");
      setPayingDebt(null);
      setPayAmount("");
      setToast("Payment recorded.");
      await refreshDebts();
      router.refresh();
    } catch (error) {
      setToast(
        error instanceof Error ? error.message : "Could not record payment."
      );
    } finally {
      setBusyId(null);
    }
  }

  async function handleConfirmDelete() {
    if (!deletingDebt) return;
    setBusyId(deletingDebt.id);
    try {
      const res = await fetch(`/api/debts/${deletingDebt.id}`, {
        method: "DELETE",
      });
      if (!res.ok) throw new Error("Could not delete debt.");
      setDeletingDebt(null);
      setToast("Debt deleted.");
      await refreshDebts();
    } catch (error) {
      setToast(error instanceof Error ? error.message : "Could not delete debt.");
    } finally {
      setBusyId(null);
    }
  }

  return (
    <section className="mt-8 border-t border-line pt-6">
      <div className="mb-4 flex items-center justify-between gap-3">
        <div>
          <h2 className="text-[18px] font-semibold">Debts &amp; Loans</h2>
          <p className="text-[12px] text-muted-ink">
            Track money you owe and money owed to you.
          </p>
        </div>
        <button
          type="button"
          onClick={openAddModal}
          className="rounded-full border border-line px-3.5 py-1.5 text-[12px] font-medium hover:border-ink/40"
        >
          + Add debt
        </button>
      </div>

      {loading ? (
        <p className="text-[13px] text-muted-ink">Loading debts...</p>
      ) : debts.length === 0 ? (
        <p className="text-[13px] text-muted-ink">No debts or loans yet.</p>
      ) : (
        <div className="divide-y divide-line">
          {debts.map((debt) => {
            const remainingMinor = Math.max(
              0,
              debt.principalMinor - debt.paidMinor
            );
            const percent =
              debt.principalMinor > 0
                ? Math.min(100, (debt.paidMinor / debt.principalMinor) * 100)
                : 0;
            const settled = remainingMinor === 0;
            return (
              <div key={debt.id} className="py-3.5">
                <div className="flex items-baseline justify-between gap-3">
                  <div className="min-w-0">
                    <span className="font-medium">{debt.personOrLender}</span>
                    <span className="ml-2 rounded-full bg-line px-2 py-0.5 text-[10px] font-medium">
                      {debt.direction === "owed_by_me" ? "I owe" : "Owed to me"}
                    </span>
                    {debt.dueDate && (
                      <span className="ml-2 text-[12px] text-muted-ink">
                        Due {debt.dueDate}
                      </span>
                    )}
                  </div>
                  <span className="tc-num shrink-0 text-[13px] font-semibold">
                    Rs {formatMinorLK(remainingMinor)} left
                  </span>
                </div>

                {debt.note && (
                  <p className="mt-1 text-[12px] text-muted-ink">{debt.note}</p>
                )}
                <p className="mt-1 text-[12px] text-muted-ink">
                  {debt.direction === "owed_to_me" ? "Lent" : "Borrowed"}{" "}
                  {debt.startDate}
                </p>
                <div
                  className="tc-rl mt-2"
                  role="img"
                  aria-label={`${debt.personOrLender} repayment progress`}
                >
                  <i style={{ width: `${percent}%` }} />
                </div>

                <div className="mt-2 flex flex-wrap items-center justify-between gap-2">
                  <span className="text-[11px] text-muted-ink">
                    {settled
                      ? "Settled"
                      : `Paid Rs ${formatMinorLK(debt.paidMinor)} of Rs ${formatMinorLK(debt.principalMinor)}`}
                  </span>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => openEditModal(debt)}
                      className="rounded-full border border-line px-3 py-1 text-[12px] text-muted-ink hover:text-ink"
                    >
                      Edit
                    </button>
                    <button
                      type="button"
                      onClick={() => setDeletingDebt(debt)}
                      className="rounded-full border border-line px-3 py-1 text-[12px] text-over"
                    >
                      Delete
                    </button>
                    {!settled && (
                      <button
                        type="button"
                        onClick={() => {
                          setPayingDebt(debt);
                          setPayAmount("");
                          setPayAccountId(debt.accountId ?? accounts[0]?.id ?? "");
                        }}
                        className="rounded-full border border-ink px-3 py-1 text-[12px] font-medium"
                      >
                        Record payment
                      </button>
                    )}
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}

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
                {editingDebt ? "Edit debt / loan" : "New debt / loan"}
              </h3>
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                className="rounded-full border border-line px-3 py-1 text-[12px] text-muted-ink"
              >
                Close
              </button>
            </div>
            <div className="grid grid-cols-1 gap-3">
              <select
                value={direction}
                onChange={(event) =>
                  setDirection(event.target.value as DebtItem["direction"])
                }
                className="rounded-xl border border-line bg-transparent px-3 py-2.5 text-[14px]"
              >
                <option value="owed_by_me">I owe someone</option>
                <option value="owed_to_me">Someone owes me</option>
              </select>
              <input
                type="text"
                maxLength={100}
                placeholder="Person or lender"
                value={personOrLender}
                onChange={(event) => setPersonOrLender(event.target.value)}
                required
                className="rounded-xl border border-line bg-transparent px-3 py-2.5 text-[14px]"
              />
              <input
                type="number"
                step="0.01"
                min="0.01"
                placeholder="Amount (LKR)"
                value={principal}
                onChange={(event) => setPrincipal(event.target.value)}
                required
                className="tc-num rounded-xl border border-line bg-transparent px-3 py-2.5 text-[14px]"
              />
              <label className="text-[12px] text-muted-ink">
                {direction === "owed_to_me" ? "Date lent" : "Date borrowed"}
                <input
                  type="date"
                  value={startDate}
                  onChange={(event) => setStartDate(event.target.value)}
                  required
                  className="mt-1 w-full rounded-xl border border-line bg-transparent px-3 py-2.5 text-[14px] text-ink"
                />
              </label>
              <label className="text-[12px] text-muted-ink">
                Due date (payback, optional)
                <input
                  type="date"
                  value={dueDate}
                  onChange={(event) => setDueDate(event.target.value)}
                  className="mt-1 w-full rounded-xl border border-line bg-transparent px-3 py-2.5 text-[14px] text-ink"
                />
              </label>
              <label className="text-[12px] text-muted-ink">
                Account (deduct from / add to)
                <select
                  value={accountId}
                  onChange={(event) => setAccountId(event.target.value)}
                  className="mt-1 w-full rounded-xl border border-line bg-transparent px-3 py-2.5 text-[14px] text-ink"
                >
                  <option value="">Track only (no balance changes)</option>
                  {accounts.map((account) => (
                    <option key={account.id} value={account.id}>
                      {account.name}
                    </option>
                  ))}
                </select>
                <span className="mt-1 block">
                  Selecting an account records the initial borrow/lend.
                </span>
              </label>
              <textarea
                maxLength={300}
                placeholder="Note (optional)"
                value={note}
                onChange={(event) => setNote(event.target.value)}
                rows={2}
                className="rounded-xl border border-line bg-transparent px-3 py-2.5 text-[14px]"
              />
            </div>
            <div className="mt-5 flex gap-2.5">
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                className="flex-1 rounded-2xl border border-line py-2.5 text-[14px] text-muted-ink"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={saving}
                className="flex-2 rounded-2xl bg-ink py-2.5 text-[14px] font-medium text-paper disabled:opacity-50"
              >
                {saving ? "Saving..." : editingDebt ? "Save changes" : "Save debt"}
              </button>
            </div>
          </form>
        </div>
      )}

      {payingDebt && (
        <div
          className="fixed inset-0 z-50 flex items-end justify-center bg-black/50 p-0 sm:items-center sm:p-4"
          onClick={() => setPayingDebt(null)}
        >
          <form
            onSubmit={handlePay}
            onClick={(event) => event.stopPropagation()}
            className="w-full max-w-md rounded-t-3xl border border-line bg-surface p-5 text-ink shadow-xl sm:rounded-3xl"
          >
            <h3 className="mb-4 text-[17px] font-semibold">
              Record payment · {payingDebt.personOrLender}
            </h3>
            <div className="grid grid-cols-1 gap-3">
              <input
                type="number"
                step="0.01"
                min="0.01"
                placeholder="Payment amount (LKR)"
                value={payAmount}
                onChange={(event) => setPayAmount(event.target.value)}
                required
                className="tc-num rounded-xl border border-line bg-transparent px-3 py-2.5 text-[14px]"
              />
              <select
                value={payAccountId}
                onChange={(event) => setPayAccountId(event.target.value)}
                className="rounded-xl border border-line bg-transparent px-3 py-2.5 text-[14px]"
              >
                <option value="">Track only (no transaction)</option>
                {accounts.map((account) => (
                  <option key={account.id} value={account.id}>
                    {account.name}
                  </option>
                ))}
              </select>
            </div>
            <div className="mt-5 flex gap-2.5">
              <button
                type="button"
                onClick={() => setPayingDebt(null)}
                className="flex-1 rounded-2xl border border-line py-2.5 text-[14px] text-muted-ink"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={busyId === payingDebt.id}
                className="flex-2 rounded-2xl bg-ink py-2.5 text-[14px] font-medium text-paper disabled:opacity-50"
              >
                {busyId === payingDebt.id ? "Saving..." : "Record payment"}
              </button>
            </div>
          </form>
        </div>
      )}

      {deletingDebt && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/55 p-4"
          onClick={() => setDeletingDebt(null)}
        >
          <div
            onClick={(event) => event.stopPropagation()}
            className="w-full max-w-sm rounded-3xl border border-line bg-surface p-5 text-ink shadow-xl"
          >
            <h3 className="text-[17px] font-semibold">Delete debt / loan?</h3>
            <p className="mt-1.5 text-[14px] text-muted-ink">
              “{deletingDebt.personOrLender}” will be removed from your debts.
            </p>
            <div className="mt-5 flex gap-2.5">
              <button
                type="button"
                onClick={() => setDeletingDebt(null)}
                className="flex-1 rounded-2xl border border-line py-2.5 text-[14px] text-muted-ink"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={busyId === deletingDebt.id}
                onClick={handleConfirmDelete}
                className="flex-1 rounded-2xl bg-over py-2.5 text-[14px] font-medium text-white disabled:opacity-50"
              >
                {busyId === deletingDebt.id ? "Deleting..." : "Delete"}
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
