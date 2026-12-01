"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { formatLKR } from "@hashthecash/shared-finance";

type TxRowProps = {
  tx: {
    id: string;
    type: "income" | "expense" | "transfer";
    amountMinor: number;
    date: string;
    payee: string | null;
    note: string | null;
  };
  label: string;
};

export function TransactionRow({ tx, label }: TxRowProps) {
  const router = useRouter();
  const [editing, setEditing] = useState(false);
  const [amount, setAmount] = useState((tx.amountMinor / 100).toFixed(2));
  const [date, setDate] = useState(tx.date);
  const [payee, setPayee] = useState(tx.payee ?? "");
  const [note, setNote] = useState(tx.note ?? "");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function handleSave(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setBusy(true);

    const amountMinor = Math.round(parseFloat(amount || "0") * 100);
    const res = await fetch(`/api/transactions/${tx.id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        amountMinor,
        date,
        payee: payee || null,
        note: note || null,
      }),
    });
    setBusy(false);

    if (!res.ok) {
      const data = await res.json().catch(() => null);
      setError(Array.isArray(data?.error) ? data.error.join(", ") : "Failed to update");
      return;
    }

    setEditing(false);
    router.refresh();
  }

  async function handleDelete() {
    setError(null);
    setBusy(true);
    const res = await fetch(`/api/transactions/${tx.id}`, { method: "DELETE" });
    setBusy(false);

    if (!res.ok) {
      setError("Failed to delete");
      return;
    }

    router.refresh();
  }

  if (editing) {
    return (
      <li className="rounded border p-3">
        <form onSubmit={handleSave} className="flex flex-col gap-2">
          <div className="text-sm font-medium">
            {label} <span className="text-xs uppercase opacity-60">[{tx.type}]</span>
          </div>
          <div className="flex gap-2">
            <input
              className="w-1/2 rounded border p-1.5 text-sm"
              type="number"
              step="0.01"
              value={amount}
              onChange={(e) => setAmount(e.target.value)}
              required
            />
            <input
              className="w-1/2 rounded border p-1.5 text-sm"
              type="date"
              value={date}
              onChange={(e) => setDate(e.target.value)}
              required
            />
          </div>
          <div className="flex gap-2">
            <input
              className="w-1/2 rounded border p-1.5 text-sm"
              placeholder="Payee"
              value={payee}
              onChange={(e) => setPayee(e.target.value)}
            />
            <input
              className="w-1/2 rounded border p-1.5 text-sm"
              placeholder="Note"
              value={note}
              onChange={(e) => setNote(e.target.value)}
            />
          </div>
          {error && <p className="text-xs text-red-600">{error}</p>}
          <div className="flex gap-2">
            <button
              className="rounded bg-black px-3 py-1 text-xs text-white disabled:opacity-50"
              disabled={busy}
            >
              {busy ? "Saving..." : "Save"}
            </button>
            <button
              type="button"
              className="rounded border px-3 py-1 text-xs"
              onClick={() => setEditing(false)}
              disabled={busy}
            >
              Cancel
            </button>
          </div>
        </form>
      </li>
    );
  }

  return (
    <li className="flex items-center justify-between rounded border p-3">
      <div>
        <div className="font-medium">
          {label} <span className="text-xs uppercase opacity-60">[{tx.type}]</span>
        </div>
        <div className="text-xs opacity-60">
          {tx.date}
          {tx.payee ? ` • ${tx.payee}` : ""}
          {tx.note ? ` — ${tx.note}` : ""}
        </div>
        {error && <p className="text-xs text-red-600">{error}</p>}
      </div>
      <div className="flex items-center gap-3">
        <span className="font-mono">{formatLKR(tx.amountMinor)}</span>
        <button
          type="button"
          className="text-xs underline opacity-75 hover:opacity-100"
          onClick={() => setEditing(true)}
          disabled={busy}
        >
          Edit
        </button>
        <button
          type="button"
          className="text-xs text-red-600 underline opacity-75 hover:opacity-100"
          onClick={handleDelete}
          disabled={busy}
        >
          Delete
        </button>
      </div>
    </li>
  );
}