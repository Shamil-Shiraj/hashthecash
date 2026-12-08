"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";

export function DeleteBudgetButton({ id }: { id: string }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);

  async function handleDelete() {
    setBusy(true);
    await fetch(`/api/budgets/${id}`, { method: "DELETE" });
    setBusy(false);
    router.refresh();
  }

  return (
    <button
      type="button"
      className="text-xs text-red-600 underline opacity-75 hover:opacity-100 disabled:opacity-40"
      onClick={handleDelete}
      disabled={busy}
    >
      {busy ? "Removing..." : "Remove"}
    </button>
  );
}