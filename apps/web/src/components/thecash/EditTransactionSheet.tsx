"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import type { BanknoteAccount } from "./BanknoteCard";
import type { CategoryOption } from "./AddTransactionSheet";
import { formatMinorLK } from "@/lib/ui/thecash";

export type EditableTransaction = {
  id: string;
  type: "income" | "expense" | "transfer";
  amountMinor: number;
  accountId: string;
  toAccountId: string | null;
  categoryId: string | null;
  note: string | null;
  date: string;
};

export function EditTransactionSheet({
  transaction,
  onClose,
  accounts,
  categories,
  onSaved,
}: {
  transaction: EditableTransaction | null;
  onClose: () => void;
  accounts: readonly BanknoteAccount[];
  categories: readonly CategoryOption[];
  onSaved: (toastMessage: string) => void;
}) {
  const router = useRouter();
  const [amount, setAmount] = useState("");
  const [accountId, setAccountId] = useState("");
  const [toAccountId, setToAccountId] = useState("");
  const [categoryId, setCategoryId] = useState("");
  const [date, setDate] = useState("");
  const [note, setNote] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!transaction) return;
    setError(null);
    setAmount(String(transaction.amountMinor / 100));
    setAccountId(transaction.accountId);
    setToAccountId(transaction.toAccountId ?? "");
    setCategoryId(transaction.categoryId ?? "");
    setDate(transaction.date);
    setNote(transaction.note ?? "");
  }, [transaction]);

  useEffect(() => {
    if (!transaction) return;
    function onKeyDown(e: KeyboardEvent) {
      if (e.key === "Escape") onClose();
    }
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [transaction, onClose]);

  if (!transaction) return null;

  const filteredCategories = categories.filter(
    (c) => c.type === transaction.type
  );

  async function handleSave(e: React.FormEvent) {
    e.preventDefault();
    if (!transaction) return;
    setError(null);

    const numeric = Number.parseFloat(amount);
    const amountMinor = Math.round((Number.isFinite(numeric) ? numeric : 0) * 100);
    if (amountMinor <= 0) {
      setError("Enter an amount above 0.");
      return;
    }

    if (
      transaction.type === "transfer" &&
      (!toAccountId || accountId === toAccountId)
    ) {
      setError("Choose two different accounts.");
      return;
    }

    const selectedAcc = accounts.find((a) => a.id === accountId);
    if (
      selectedAcc &&
      selectedAcc.type !== "credit_card" &&
      (transaction.type === "expense" || transaction.type === "transfer")
    ) {
      const availableMinor =
        accountId === transaction.accountId
          ? selectedAcc.balanceMinor + transaction.amountMinor
          : selectedAcc.balanceMinor;

      if (amountMinor > availableMinor) {
        setError(
          `Insufficient balance in ${selectedAcc.name} (Rs ${formatMinorLK(Math.max(0, availableMinor))} available).`
        );
        return;
      }
    }

    setBusy(true);
    const payload =
      transaction.type === "transfer"
        ? {
            amountMinor,
            accountId,
            toAccountId,
            date,
            note: note.trim() || null,
          }
        : {
            amountMinor,
            accountId,
            categoryId,
            date,
            payee: note.trim() || null,
            note: note.trim() || null,
          };

    const res = await fetch(`/api/transactions/${transaction.id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    });
    setBusy(false);

    if (!res.ok) {
      const data = await res.json().catch(() => null);
      setError(
        Array.isArray(data?.error)
          ? data.error.join(", ")
          : "Could not update transaction."
      );
      return;
    }

    onClose();
    onSaved("Transaction updated");
    router.refresh();
  }

  async function handleDelete() {
    if (!transaction) return;
    setError(null);
    setBusy(true);

    const res = await fetch(`/api/transactions/${transaction.id}`, {
      method: "DELETE",
    });
    setBusy(false);

    if (!res.ok) {
      const data = await res.json().catch(() => null);
      setError(
        Array.isArray(data?.error)
          ? data.error.join(", ")
          : "Could not delete transaction."
      );
      return;
    }

    onClose();
    onSaved("Transaction deleted");
    router.refresh();
  }

  const typeLabel =
    transaction.type === "expense"
      ? "Edit expense"
      : transaction.type === "income"
        ? "Edit income"
        : "Edit transfer";

  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center sm:items-center">
      <div
        className="fixed inset-0 bg-black/50 transition-opacity"
        onClick={onClose}
        aria-hidden="true"
      />

      <div
        role="dialog"
        aria-modal="true"
        aria-label={typeLabel}
        className="relative z-10 w-full max-w-110 rounded-t-[26px] bg-surface px-5 pb-7 pt-5 text-ink shadow-xl transition-transform duration-200 ease-out motion-reduce:transition-none sm:rounded-[26px]"
      >
        <div className="flex items-center justify-between">
          <h2 className="text-[16px] font-semibold">{typeLabel}</h2>
          <button
            type="button"
            onClick={onClose}
            style={{ color: "var(--muted)", borderColor: "var(--line)" }}
            className="rounded-full border px-3 py-1 text-[13px] hover:opacity-80"
          >
            Close
          </button>
        </div>

        <form onSubmit={handleSave} className="mt-4 flex flex-col gap-4">
          {/* Amount */}
          <div className="flex items-baseline gap-2">
            <span className="text-[16px] font-medium text-muted-ink">Rs</span>
            <input
              type="number"
              inputMode="decimal"
              step="0.01"
              min="0"
              value={amount}
              onChange={(e) => setAmount(e.target.value)}
              aria-label="Amount in rupees"
              className="tc-num w-full border-0 bg-transparent text-[44px] font-medium leading-none tracking-[-0.02em] outline-none"
            />
          </div>

          {/* Source account chips */}
          <div>
            <div className="mb-1.5 text-[13px] text-muted-ink">
              {transaction.type === "expense"
                ? "Pay from"
                : transaction.type === "income"
                  ? "Deposit to"
                  : "From"}
            </div>
            <div className="flex gap-2 overflow-x-auto pb-1">
              {accounts.map((acc) => {
                const selected = acc.id === accountId;
                return (
                  <button
                    key={acc.id}
                    type="button"
                    onClick={() => setAccountId(acc.id)}
                    style={
                      selected
                        ? {
                            backgroundColor: "var(--ink)",
                            color: "var(--paper)",
                            borderColor: "var(--ink)",
                          }
                        : {
                            backgroundColor: "transparent",
                            color: "var(--ink)",
                            borderColor: "var(--line)",
                          }
                    }
                    className="flex shrink-0 items-center gap-2 rounded-full border px-3.5 py-1.5 text-[14px] font-medium transition-colors"
                  >
                    <span
                      className="h-2.5 w-2.5 rounded-full"
                      style={{ backgroundColor: acc.from }}
                      aria-hidden="true"
                    />
                    {acc.name}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Destination chips (transfer only) */}
          {transaction.type === "transfer" && (
            <div>
              <div className="mb-1.5 text-[13px] text-muted-ink">To</div>
              <div className="flex gap-2 overflow-x-auto pb-1">
                {accounts.map((acc) => {
                  const selected = acc.id === toAccountId;
                  return (
                    <button
                      key={acc.id}
                      type="button"
                      onClick={() => setToAccountId(acc.id)}
                      style={
                        selected
                          ? {
                              backgroundColor: "var(--ink)",
                              color: "var(--paper)",
                              borderColor: "var(--ink)",
                            }
                          : {
                              backgroundColor: "transparent",
                              color: "var(--ink)",
                              borderColor: "var(--line)",
                            }
                      }
                      className="flex shrink-0 items-center gap-2 rounded-full border px-3.5 py-1.5 text-[14px] font-medium transition-colors"
                    >
                      <span
                        className="h-2.5 w-2.5 rounded-full"
                        style={{ backgroundColor: acc.from }}
                        aria-hidden="true"
                      />
                      {acc.name}
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {/* Category (expense/income only) */}
          {transaction.type !== "transfer" && (
            <div>
              <label
                htmlFor="edit-tx-category"
                className="mb-1.5 block text-[13px] text-muted-ink"
              >
                Category
              </label>
              <select
                id="edit-tx-category"
                value={categoryId}
                onChange={(e) => setCategoryId(e.target.value)}
                className="w-full rounded-2xl border border-line bg-transparent px-3.5 py-2.5 text-[15px] outline-none"
              >
                {filteredCategories.map((c) => (
                  <option key={c.id} value={c.id} className="bg-surface text-ink">
                    {c.name}
                  </option>
                ))}
              </select>
            </div>
          )}

          {/* Date + Note */}
          <div className="flex gap-2">
            <div className="w-2/5">
              <label
                htmlFor="edit-tx-date"
                className="mb-1.5 block text-[13px] text-muted-ink"
              >
                Date
              </label>
              <input
                id="edit-tx-date"
                type="date"
                value={date}
                onChange={(e) => setDate(e.target.value)}
                required
                className="w-full rounded-2xl border border-line bg-transparent px-3 py-2.5 text-[14px] outline-none"
              />
            </div>
            <div className="w-3/5">
              <label
                htmlFor="edit-tx-note"
                className="mb-1.5 block text-[13px] text-muted-ink"
              >
                Note
              </label>
              <input
                id="edit-tx-note"
                type="text"
                value={note}
                onChange={(e) => setNote(e.target.value)}
                placeholder="Note"
                className="w-full rounded-2xl border border-line bg-transparent px-3.5 py-2.5 text-[15px] outline-none"
              />
            </div>
          </div>

          <p
            role="alert"
            aria-live="polite"
            className="min-h-5 text-[13px] font-medium text-over"
          >
            {error ?? ""}
          </p>

          <div className="flex items-center justify-between gap-3">
            <button
              type="button"
              onClick={handleDelete}
              disabled={busy}
              style={{ color: "var(--over)", borderColor: "var(--over)" }}
              className="rounded-2xl border px-4 py-3 text-[14px] font-medium hover:opacity-80 disabled:opacity-50"
            >
              Delete
            </button>

            <button
              type="submit"
              disabled={busy}
              style={{ backgroundColor: "var(--ink)", color: "var(--paper)" }}
              className="flex-1 rounded-2xl py-3 text-[15px] font-semibold disabled:opacity-50"
            >
              {busy ? "Saving..." : "Save changes"}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}