"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import type { ParsedBankSms } from "@hashthecash/shared-finance";

type AccountOption = { id: string; name: string };
type CategoryOption = { id: string; name: string; type: "income" | "expense" };

export function SmsImportForm({
  accounts,
  categories,
}: {
  accounts: AccountOption[];
  categories: CategoryOption[];
}) {
  const router = useRouter();
  const [rawText, setRawText] = useState("");
  const [parsing, setParsing] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [preview, setPreview] = useState<ParsedBankSms | null>(null);
  const [type, setType] = useState<"income" | "expense">("expense");
  const [amount, setAmount] = useState("");
  const [accountId, setAccountId] = useState(accounts[0]?.id ?? "");
  const [categoryId, setCategoryId] = useState("");
  const [date, setDate] = useState("");
  const [payee, setPayee] = useState("");

  const filteredCategories = categories.filter((c) => c.type === type);

  async function handleParse(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setParsing(true);

    const res = await fetch("/api/transactions/parse-sms", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ rawText }),
    });
    setParsing(false);

    if (!res.ok) {
      const data = await res.json().catch(() => null);
      setError(Array.isArray(data?.error) ? data.error.join(", ") : "Failed to parse SMS");
      setPreview(null);
      return;
    }

    const data: {
      parsed: ParsedBankSms;
      suggestedAccountId: string | null;
      suggestedCategoryId: string | null;
    } = await res.json();

    setPreview(data.parsed);
    setType(data.parsed.type);
    setAmount((data.parsed.amountMinor / 100).toFixed(2));
    setDate(data.parsed.date);
    setPayee(data.parsed.payee ?? "");
    if (data.suggestedAccountId) setAccountId(data.suggestedAccountId);
    if (data.suggestedCategoryId) {
      setCategoryId(data.suggestedCategoryId);
    } else {
      const fallbackCat = categories.find((c) => c.type === data.parsed.type);
      setCategoryId(fallbackCat?.id ?? "");
    }
  }

  async function handleSave(e: React.FormEvent) {
    e.preventDefault();
    if (!preview) return;
    setError(null);
    setSaving(true);

    const amountMinor = Math.round(parseFloat(amount || "0") * 100);
    const res = await fetch("/api/transactions", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        type,
        amountMinor,
        accountId,
        categoryId,
        date,
        payee: payee || null,
        note: `SMS (${preview.bank})`,
      }),
    });
    setSaving(false);

    if (!res.ok) {
      const data = await res.json().catch(() => null);
      setError(Array.isArray(data?.error) ? data.error.join(", ") : "Failed to save transaction");
      return;
    }

    setRawText("");
    setPreview(null);
    router.refresh();
  }

  if (accounts.length === 0) return null;

  return (
    <section className="mt-8 border-t pt-6">
      <h2 className="font-medium">Import from Bank SMS</h2>
      <form onSubmit={handleParse} className="mt-3 flex flex-col gap-2">
        <textarea
          className="rounded border p-2 text-sm"
          rows={3}
          placeholder="Paste bank SMS alert (e.g., ComBank: Purchase of LKR 2,450.00 at KEELLS SUPER...)"
          value={rawText}
          onChange={(e) => setRawText(e.target.value)}
          required
        />
        <button
          className="self-start rounded border px-3 py-1.5 text-sm hover:bg-neutral-50 disabled:opacity-50"
          disabled={parsing}
        >
          {parsing ? "Parsing..." : "Parse SMS"}
        </button>
      </form>

      {error && <p className="mt-2 text-sm text-red-600">{error}</p>}

      {preview && (
        <form onSubmit={handleSave} className="mt-4 flex flex-col gap-2 rounded border p-3">
          <div className="text-xs uppercase opacity-60">
            Detected: {preview.bank} • {type}
          </div>

          <div className="flex gap-2">
            <select
              className="w-1/2 rounded border p-1.5 text-sm"
              value={type}
              onChange={(e) => {
                const nextType = e.target.value as "income" | "expense";
                setType(nextType);
                const firstCat = categories.find((c) => c.type === nextType);
                setCategoryId(firstCat?.id ?? "");
              }}
            >
              <option value="expense">Expense</option>
              <option value="income">Income</option>
            </select>
            <input
              className="w-1/2 rounded border p-1.5 text-sm"
              type="number"
              step="0.01"
              value={amount}
              onChange={(e) => setAmount(e.target.value)}
              required
            />
          </div>

          <div className="flex gap-2">
            <select
              className="w-1/2 rounded border p-1.5 text-sm"
              value={accountId}
              onChange={(e) => setAccountId(e.target.value)}
              required
            >
              {accounts.map((a) => (
                <option key={a.id} value={a.id}>
                  {a.name}
                </option>
              ))}
            </select>
            <select
              className="w-1/2 rounded border p-1.5 text-sm"
              value={categoryId}
              onChange={(e) => setCategoryId(e.target.value)}
              required
            >
              {filteredCategories.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </select>
          </div>

          <div className="flex gap-2">
            <input
              className="w-1/2 rounded border p-1.5 text-sm"
              type="date"
              value={date}
              onChange={(e) => setDate(e.target.value)}
              required
            />
            <input
              className="w-1/2 rounded border p-1.5 text-sm"
              placeholder="Payee"
              value={payee}
              onChange={(e) => setPayee(e.target.value)}
            />
          </div>

          <button
            className="mt-1 rounded bg-black px-3 py-1.5 text-sm text-white disabled:opacity-50"
            disabled={saving}
          >
            {saving ? "Saving..." : "Save Imported Transaction"}
          </button>
        </form>
      )}
    </section>
  );
}