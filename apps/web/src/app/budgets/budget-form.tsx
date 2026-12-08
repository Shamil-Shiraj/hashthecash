"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";

type ExpenseCategoryOption = { id: string; name: string };

export function BudgetForm({
  categories,
  defaultMonth,
}: {
  categories: ExpenseCategoryOption[];
  defaultMonth: string;
}) {
  const router = useRouter();
  const [categoryId, setCategoryId] = useState(categories[0]?.id ?? "");
  const [month, setMonth] = useState(defaultMonth);
  const [limit, setLimit] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setLoading(true);

    const limitMinor = Math.round(parseFloat(limit || "0") * 100);
    const res = await fetch("/api/budgets", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ categoryId, month, limitMinor }),
    });
    setLoading(false);

    if (!res.ok) {
      const data = await res.json().catch(() => null);
      setError(Array.isArray(data?.error) ? data.error.join(", ") : "Failed to save budget");
      return;
    }

    setLimit("");
    router.refresh();
  }

  if (categories.length === 0) {
    return <p className="mt-6 text-sm text-red-600">No expense categories found.</p>;
  }

  return (
    <form onSubmit={handleSubmit} className="mt-8 flex flex-col gap-3 border-t pt-6">
      <h2 className="font-medium">Set / Update Monthly Budget</h2>

      <select
        className="rounded border p-2"
        value={categoryId}
        onChange={(e) => setCategoryId(e.target.value)}
        required
      >
        {categories.map((c) => (
          <option key={c.id} value={c.id}>
            {c.name}
          </option>
        ))}
      </select>

      <input
        className="rounded border p-2"
        type="month"
        value={month}
        onChange={(e) => setMonth(e.target.value)}
        required
      />

      <input
        className="rounded border p-2"
        type="number"
        step="0.01"
        placeholder="Monthly Limit (Rs.)"
        value={limit}
        onChange={(e) => setLimit(e.target.value)}
        required
      />

      {error && <p className="text-sm text-red-600">{error}</p>}
      <button
        className="rounded bg-black p-2 text-white disabled:opacity-50"
        disabled={loading}
      >
        {loading ? "Saving..." : "Save budget"}
      </button>
    </form>
  );
}