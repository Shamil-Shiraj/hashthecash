"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { TRANSACTION_TYPES } from "@hashthecash/shared-validation";

type AccountOption = { id: string; name: string };
type CategoryOption = { id: string; name: string; type: "income" | "expense" };

export function CreateTransactionForm({
  accounts,
  categories,
}: {
  accounts: AccountOption[];
  categories: CategoryOption[];
}) {
  const router = useRouter();
  const today = new Date().toISOString().slice(0, 10);

  const [type, setType] = useState<(typeof TRANSACTION_TYPES)[number]>("expense");
  const [amount, setAmount] = useState("");
  const [accountId, setAccountId] = useState(accounts[0]?.id ?? "");
  const [toAccountId, setToAccountId] = useState(accounts[1]?.id ?? accounts[0]?.id ?? "");
  const [categoryId, setCategoryId] = useState("");
  const [date, setDate] = useState(today);
  const [payee, setPayee] = useState("");
  const [note, setNote] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  const filteredCategories = categories.filter((c) => c.type === type);
  const activeCategoryId =
    filteredCategories.some((c) => c.id === categoryId)
      ? categoryId
      : (filteredCategories[0]?.id ?? "");

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setLoading(true);

    const amountMinor = Math.round(parseFloat(amount || "0") * 100);

    const payload =
      type === "transfer"
        ? {
            type,
            amountMinor,
            accountId,
            toAccountId,
            date,
            payee: payee || null,
            note: note || null,
          }
        : {
            type,
            amountMinor,
            accountId,
            categoryId: activeCategoryId,
            date,
            payee: payee || null,
            note: note || null,
          };

    const res = await fetch("/api/transactions", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    });
    setLoading(false);

    if (!res.ok) {
      const data = await res.json().catch(() => null);
      setError(Array.isArray(data?.error) ? data.error.join(", ") : "Something went wrong");
      return;
    }

    setAmount("");
    setPayee("");
    setNote("");
    router.refresh();
  }

  if (accounts.length === 0) {
    return <p className="mt-6 text-sm text-red-600">Create at least one account first.</p>;
  }

  return (
    <form onSubmit={handleSubmit} className="mt-8 flex flex-col gap-3 border-t pt-6">
      <h2 className="font-medium">Add transaction</h2>

      <select
        className="rounded border p-2"
        value={type}
        onChange={(e) => setType(e.target.value as (typeof TRANSACTION_TYPES)[number])}
      >
        {TRANSACTION_TYPES.map((t) => (
          <option key={t} value={t}>
            {t}
          </option>
        ))}
      </select>

      <input
        className="rounded border p-2"
        type="number"
        step="0.01"
        placeholder="Amount (Rs.)"
        value={amount}
        onChange={(e) => setAmount(e.target.value)}
        required
      />

      <select
        className="rounded border p-2"
        value={accountId}
        onChange={(e) => setAccountId(e.target.value)}
        required
      >
        {accounts.map((a) => (
          <option key={a.id} value={a.id}>
            {type === "transfer" ? `From: ${a.name}` : a.name}
          </option>
        ))}
      </select>

      {type === "transfer" ? (
        <select
          className="rounded border p-2"
          value={toAccountId}
          onChange={(e) => setToAccountId(e.target.value)}
          required
        >
          {accounts.map((a) => (
            <option key={a.id} value={a.id}>
              To: {a.name}
            </option>
          ))}
        </select>
      ) : (
        <select
          className="rounded border p-2"
          value={activeCategoryId}
          onChange={(e) => setCategoryId(e.target.value)}
          required
        >
          {filteredCategories.map((c) => (
            <option key={c.id} value={c.id}>
              {c.name}
            </option>
          ))}
        </select>
      )}

      <input
        className="rounded border p-2"
        type="date"
        value={date}
        onChange={(e) => setDate(e.target.value)}
        required
      />

      <input
        className="rounded border p-2"
        placeholder="Payee (optional)"
        value={payee}
        onChange={(e) => setPayee(e.target.value)}
      />

      <input
        className="rounded border p-2"
        placeholder="Note (optional)"
        value={note}
        onChange={(e) => setNote(e.target.value)}
      />

      {error && <p className="text-sm text-red-600">{error}</p>}
      <button
        className="rounded bg-black p-2 text-white disabled:opacity-50"
        disabled={loading}
      >
        {loading ? "Saving..." : "Add transaction"}
      </button>
    </form>
  );
}