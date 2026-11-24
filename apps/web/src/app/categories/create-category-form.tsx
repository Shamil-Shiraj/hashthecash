"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { CATEGORY_TYPES } from "@hashthecash/shared-validation";

export function CreateCategoryForm() {
  const router = useRouter();
  const [name, setName] = useState("");
  const [type, setType] = useState<(typeof CATEGORY_TYPES)[number]>("expense");
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setLoading(true);

    const res = await fetch("/api/categories", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ name, type }),
    });
    setLoading(false);

    if (!res.ok) {
      const data = await res.json().catch(() => null);
      setError(Array.isArray(data?.error) ? data.error.join(", ") : "Something went wrong");
      return;
    }

    setName("");
    router.refresh();
  }

  return (
    <form onSubmit={handleSubmit} className="mt-8 flex flex-col gap-3 border-t pt-6">
      <h2 className="font-medium">Add category</h2>
      <input
        className="rounded border p-2"
        placeholder="Name (e.g. Coffee & Tea)"
        value={name}
        onChange={(e) => setName(e.target.value)}
        required
      />
      <select
        className="rounded border p-2"
        value={type}
        onChange={(e) => setType(e.target.value as (typeof CATEGORY_TYPES)[number])}
      >
        {CATEGORY_TYPES.map((t) => (
          <option key={t} value={t}>
            {t}
          </option>
        ))}
      </select>
      {error && <p className="text-sm text-red-600">{error}</p>}
      <button
        className="rounded bg-black p-2 text-white disabled:opacity-50"
        disabled={loading}
      >
        {loading ? "Saving..." : "Add category"}
      </button>
    </form>
  );
}