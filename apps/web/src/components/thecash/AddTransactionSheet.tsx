"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import type { BanknoteAccount } from "./BanknoteCard";
import { formatMinorLK } from "@/lib/ui/thecash";

export type CategoryOption = {
  id: string;
  name: string;
  type: "income" | "expense";
};

type TxType = "expense" | "income" | "transfer";

export function AddTransactionSheet({
  open,
  onClose,
  accounts,
  categories,
  defaultAccountId,
  todayStr,
  onSaved,
}: {
  open: boolean;
  onClose: () => void;
  accounts: readonly BanknoteAccount[];
  categories: readonly CategoryOption[];
  defaultAccountId?: string | null;
  todayStr: string;
  onSaved: (toastMessage: string) => void;
}) {
  const router = useRouter();
  const [type, setType] = useState<TxType>("expense");
  const [amount, setAmount] = useState("");
  const [accountId, setAccountId] = useState("");
  const [toAccountId, setToAccountId] = useState("");
  const [categoryId, setCategoryId] = useState("");
  const [date, setDate] = useState(todayStr);
  const [note, setNote] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  // Optional SMS paste helper
  const [showSms, setShowSms] = useState(false);
  const [smsText, setSmsText] = useState("");
  const [parsingSms, setParsingSms] = useState(false);

  const filteredCategories = categories.filter((c) => c.type === type);

  // Sync defaults whenever sheet opens
  useEffect(() => {
    if (!open) return;
    setError(null);
    setAmount("");
    setDate(todayStr);
    setNote("");
    setShowSms(false);
    setSmsText("");

    const preferredAccount =
      (defaultAccountId && accounts.find((a) => a.id === defaultAccountId)?.id) ||
      accounts.find((a) => a.name.toLowerCase().includes("cash"))?.id ||
      accounts[0]?.id ||
      "";
    setAccountId(preferredAccount);

    const secondAccount =
      accounts.find((a) => a.id !== preferredAccount)?.id ?? "";
    setToAccountId(secondAccount);

    const firstExpenseCat = categories.find((c) => c.type === "expense")?.id ?? "";
    setType("expense");
    setCategoryId(firstExpenseCat);
  }, [open, defaultAccountId, accounts, categories, todayStr]);

  // Close on Escape
  useEffect(() => {
    if (!open) return;
    function onKeyDown(e: KeyboardEvent) {
      if (e.key === "Escape") onClose();
    }
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [open, onClose]);

  if (!open) return null;

  function handleTypeChange(next: TxType) {
    setType(next);
    setError(null);
    if (next !== "transfer") {
      const firstMatch = categories.find((c) => c.type === next)?.id ?? "";
      setCategoryId(firstMatch);
    } else if (!toAccountId || toAccountId === accountId) {
      const other = accounts.find((a) => a.id !== accountId)?.id ?? "";
      setToAccountId(other);
    }
  }

  function adjustAmount(direction: 1 | -1) {
    const current = Number.parseFloat(amount || "0");
    const next = Math.max(
      0,
      Math.round(((Number.isFinite(current) ? current : 0) + direction * 0.01) * 100) /
        100
    );
    setAmount(next.toFixed(2));
  }

  async function handleParseSms() {
    if (!smsText.trim()) return;
    setError(null);
    setParsingSms(true);

    const res = await fetch("/api/transactions/parse-sms", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ rawText: smsText, fallbackDate: todayStr }),
    });
    setParsingSms(false);

    if (!res.ok) {
      const data = await res.json().catch(() => null);
      setError(
        Array.isArray(data?.error)
          ? data.error.join(", ")
          : "Could not read transaction from SMS."
      );
      return;
    }

    const data = await res.json();
    setType(data.parsed.type);
    setAmount(String(data.parsed.amountMinor / 100));
    if (data.suggestedAccountId) setAccountId(data.suggestedAccountId);
    if (data.suggestedCategoryId) setCategoryId(data.suggestedCategoryId);
    setNote(data.parsed.payee ?? `SMS (${data.parsed.bank})`);
    setShowSms(false);
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);

    const numeric = Number.parseFloat(amount);
    const amountMinor = Math.round((Number.isFinite(numeric) ? numeric : 0) * 100);
    if (amountMinor <= 0) {
      setError("Enter an amount above 0.");
      return;
    }

    if (type === "transfer" && (!toAccountId || accountId === toAccountId)) {
      setError("Choose two different accounts.");
      return;
    }

    const selectedAcc = accounts.find((a) => a.id === accountId);
    if (
      selectedAcc &&
      selectedAcc.type !== "credit_card" &&
      (type === "expense" || type === "transfer") &&
      amountMinor > selectedAcc.balanceMinor
    ) {
      setError(
        `Insufficient balance in ${selectedAcc.name} (Rs ${formatMinorLK(Math.max(0, selectedAcc.balanceMinor))} available).`
      );
      return;
    }

    setSaving(true);
    const payload =
      type === "transfer"
        ? {
            type: "transfer" as const,
            amountMinor,
            accountId,
            toAccountId,
            date,
            note: note.trim() || null,
          }
        : {
            type,
            amountMinor,
            accountId,
            categoryId,
            date,
            payee: note.trim() || null,
            note: note.trim() || null,
          };

    const res = await fetch("/api/transactions", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    });
    setSaving(false);

    if (!res.ok) {
      const data = await res.json().catch(() => null);
      setError(
        Array.isArray(data?.error)
          ? data.error.join(", ")
          : "Could not save transaction."
      );
      return;
    }

    const toastText =
      type === "expense"
        ? "Expense saved"
        : type === "income"
          ? "Income saved"
          : "Transfer saved";

    onClose();
    onSaved(toastText);
    router.refresh();
  }

  const accountLabel =
    type === "expense"
      ? "Pay from"
      : type === "income"
        ? "Deposit to"
        : "From";

  const saveLabel =
    type === "expense"
      ? "Save expense"
      : type === "income"
        ? "Save income"
        : "Save transfer";

  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center sm:items-center">
      {/* Scrim */}
      <div
        className="fixed inset-0 bg-black/50 transition-opacity"
        onClick={onClose}
        aria-hidden="true"
      />

      {/* Bottom sheet */}
      <div
        role="dialog"
        aria-modal="true"
        aria-label="Add transaction"
        className="relative z-10 w-full max-w-110 rounded-t-[26px] bg-surface px-5 pb-7 pt-5 text-ink shadow-xl transition-transform duration-200 ease-out motion-reduce:transition-none sm:rounded-[26px]"
      >
        {/* Top row: Type switch + SMS toggle */}
        <div className="flex items-center justify-between">
          <div className="tc-tabs" role="tablist" aria-label="Transaction type">
            {(["expense", "income", "transfer"] as const).map((t) => {
              const active = type === t;
              const label =
                t === "expense" ? "Expense" : t === "income" ? "Income" : "Transfer";
              return (
                <button
                  key={t}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  onClick={() => handleTypeChange(t)}
                  className={`border-b-2 py-1.5 text-[15px] font-medium transition-colors ${
                    active
                      ? "border-ink text-ink"
                      : "border-transparent text-muted-ink"
                  }`}
                >
                  {label}
                </button>
              );
            })}
          </div>

          <button
            type="button"
            onClick={() => setShowSms((v) => !v)}
            className="rounded-full border border-line px-3 py-1 text-[13px] text-muted-ink hover:text-ink"
          >
            {showSms ? "Hide SMS" : "Paste SMS"}
          </button>
        </div>

        {showSms && (
          <div className="mt-3 rounded-2xl border border-line p-3">
            <textarea
              rows={2}
              value={smsText}
              onChange={(e) => setSmsText(e.target.value)}
              placeholder="Paste Sri Lankan bank SMS alert..."
              className="w-full resize-none bg-transparent text-[13px] outline-none placeholder:text-muted-ink"
            />
            <div className="mt-2 flex justify-end">
              <button
                type="button"
                onClick={handleParseSms}
                disabled={parsingSms}
                style={{ backgroundColor: "var(--ink)", color: "var(--paper)" }}
                className="rounded-full px-3.5 py-1 text-[13px] font-medium disabled:opacity-50"
              >
                {parsingSms ? "Reading..." : "Fill from SMS"}
              </button>
            </div>
          </div>
        )}

        <form onSubmit={handleSubmit} className="mt-5 flex flex-col gap-4">
          {/* Amount */}
          <div className="flex items-baseline gap-2">
            <span className="text-[16px] font-medium text-muted-ink">Rs</span>
            <div className="relative w-full">
              <input
                type="number"
                inputMode="decimal"
                step="0.01"
                min="0"
                placeholder="0"
                value={amount}
                onChange={(e) => setAmount(e.target.value)}
                aria-label="Amount in rupees"
                autoFocus
                className="tc-num tc-no-spinner w-full border-0 bg-transparent pr-8 text-[50px] font-medium leading-none tracking-[-0.02em] outline-none placeholder:text-muted-ink/40"
              />
              <div className="absolute right-0 top-1/2 flex -translate-y-1/2 flex-col">
                <button
                  type="button"
                  aria-label="Increase amount"
                  onClick={() => adjustAmount(1)}
                  className="rounded p-0.5 text-muted-ink transition-colors hover:bg-ink/10 hover:text-ink"
                >
                  <svg viewBox="0 0 12 12" className="h-3 w-3" aria-hidden="true">
                    <path d="M2 8 6 3l4 5H2Z" fill="currentColor" />
                  </svg>
                </button>
                <button
                  type="button"
                  aria-label="Decrease amount"
                  onClick={() => adjustAmount(-1)}
                  className="rounded p-0.5 text-muted-ink transition-colors hover:bg-ink/10 hover:text-ink"
                >
                  <svg viewBox="0 0 12 12" className="h-3 w-3" aria-hidden="true">
                    <path d="M2 4h8L6 9 2 4Z" fill="currentColor" />
                  </svg>
                </button>
              </div>
            </div>
          </div>

          {/* Account chips */}
          <div>
            <div className="mb-1.5 text-[13px] text-muted-ink">{accountLabel}</div>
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

          {/* Destination account chips (Transfer only) */}
          {type === "transfer" && (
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

          {/* Category select (Expense & Income only) */}
          {type !== "transfer" && (
            <div>
              <label
                htmlFor="tx-category"
                className="mb-1.5 block text-[13px] text-muted-ink"
              >
                Category
              </label>
              <select
                id="tx-category"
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

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label
                htmlFor="tx-date"
                className="mb-1.5 block text-[13px] text-muted-ink"
              >
                Date
              </label>
              <input
                id="tx-date"
                type="date"
                value={date}
                onChange={(e) => setDate(e.target.value)}
                required
                className="w-full min-w-0 rounded-2xl border border-line bg-transparent px-3.5 py-2.5 text-[15px] outline-none"
              />
            </div>
            <div>
              <label
                htmlFor="tx-note"
                className="mb-1.5 block text-[13px] text-muted-ink"
              >
                Note
              </label>
              <input
                id="tx-note"
                type="text"
                value={note}
                onChange={(e) => setNote(e.target.value)}
                placeholder="Keells, bus fare, course fee"
                className="w-full min-w-0 rounded-2xl border border-line bg-transparent px-3.5 py-2.5 text-[15px] outline-none placeholder:text-muted-ink"
              />
            </div>
          </div>

          {/* Error line */}
          <p
            role="alert"
            aria-live="polite"
            className="min-h-5 text-[13px] font-medium text-over"
          >
            {error ?? ""}
          </p>

          {/* Save button */}
          <button
            type="submit"
            disabled={saving || accounts.length === 0}
            style={{ backgroundColor: "var(--ink)", color: "var(--paper)" }}
            className="w-full rounded-2xl py-3.5 text-[15px] font-semibold disabled:opacity-50"
          >
            {saving ? "Saving..." : saveLabel}
          </button>
        </form>
      </div>
    </div>
  );
}