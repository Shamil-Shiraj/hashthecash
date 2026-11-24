"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { ACCOUNT_TYPES } from "@hashthecash/shared-validation";

export function CreateAccountForm() {
  const router = useRouter();
  const [name, setName] = useState("");
  const [type, setType] = useState<(typeof ACCOUNT_TYPES)[number]>("cash");
  const [opening, setOpening] = useState("0");
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setLoading(true);

    const openingBalanceMinor = Math.round(parseFloat(opening || "0") * 100);

    const res = await fetch("/api/accounts", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ name, type, openingBalanceMinor }),
    });
    setLoading(false);

    if (!res.ok) {
      const data = await res.json().catch(() => null);
      setError(Array.isArray(data?.error) ? data.error.join(", ") : "Something went wrong");
      return;
    }
    setName("");
    setOpening("0");
    router.refresh();
  }

  return (
    <form onSubmit={handleSubmit} className="mt-8 flex flex-col gap-3 border-t pt-6">
      <h2 className="font-medium">Add account</h2>
      <input className="rounded border p-2" placeholder="Name (e.g. Commercial Bank)"
        value={name} onChange={(e) => setName(e.target.value)} required />
      <select className="rounded border p-2" value={type}
        onChange={(e) => setType(e.target.value as (typeof ACCOUNT_TYPES)[number])}>
        {ACCOUNT_TYPES.map((t) => <option key={t} value={t}>{t}</option>)}
      </select>
      <input className="rounded border p-2" type="number" step="0.01"
        placeholder="Opening balance (Rs.)" value={opening}
        onChange={(e) => setOpening(e.target.value)} />
      {error && <p className="text-sm text-red-600">{error}</p>}
      <button className="rounded bg-black p-2 text-white disabled:opacity-50" disabled={loading}>
        {loading ? "Saving..." : "Add account"}
      </button>
    </form>
  );
}