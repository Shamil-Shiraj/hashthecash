"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";

type CategoryRowProps = {
  category: {
    id: string;
    name: string;
    type: "income" | "expense";
  };
};

export function CategoryRow({ category }: CategoryRowProps) {
  const router = useRouter();
  const [editing, setEditing] = useState(false);
  const [name, setName] = useState(category.name);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function handleSave(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setBusy(true);

    const res = await fetch(`/api/categories/${category.id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ name }),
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
    const res = await fetch(`/api/categories/${category.id}`, { method: "DELETE" });
    setBusy(false);

    if (!res.ok) {
      const data = await res.json().catch(() => null);
      setError(Array.isArray(data?.error) ? data.error.join(", ") : "Failed to delete");
      return;
    }

    router.refresh();
  }

  if (editing) {
    return (
      <li className="rounded border p-3">
        <form onSubmit={handleSave} className="flex flex-col gap-2">
          <input
            className="rounded border p-1.5 text-sm"
            value={name}
            onChange={(e) => setName(e.target.value)}
            required
          />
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
        <span>
          {category.name} <span className="text-sm opacity-60">({category.type})</span>
        </span>
        {error && <p className="mt-1 text-xs text-red-600">{error}</p>}
      </div>
      <div className="flex items-center gap-3">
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