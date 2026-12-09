"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { BottomNavBar, TopHeader } from "@/components/thecash/AppChrome";
import type { BanknoteAccount } from "@/components/thecash/BanknoteCard";
import {
  AddTransactionSheet,
  type CategoryOption,
} from "@/components/thecash/AddTransactionSheet";

export type CategoryItem = {
  id: string;
  name: string;
  type: "income" | "expense";
};

export type CategoriesPageProps = {
  monthLabel: string;
  todayStr: string;
  categories: readonly CategoryItem[];
  accounts: readonly BanknoteAccount[];
};

export default function CategoriesPage({
  monthLabel,
  todayStr,
  categories,
  accounts,
}: CategoriesPageProps) {
  const router = useRouter();
  const [addTxOpen, setAddTxOpen] = useState(false);
  const [toast, setToast] = useState<string | null>(null);

  // Create category state
  const [creating, setCreating] = useState(false);
  const [newName, setNewName] = useState("");
  const [newType, setNewType] = useState<"expense" | "income">("expense");
  const [busyCreate, setBusyCreate] = useState(false);
  const [createError, setCreateError] = useState<string | null>(null);

  // Edit category state
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editName, setEditName] = useState("");
  const [busyEdit, setBusyEdit] = useState(false);
  const [editError, setEditError] = useState<string | null>(null);

  useEffect(() => {
    if (!toast) return;
    const timer = window.setTimeout(() => setToast(null), 1700);
    return () => window.clearTimeout(timer);
  }, [toast]);

  const expenseCategories = categories.filter((c) => c.type === "expense");
  const incomeCategories = categories.filter((c) => c.type === "income");

  function openEdit(cat: CategoryItem) {
    setEditingId(cat.id);
    setEditName(cat.name);
    setEditError(null);
  }

  async function handleCreate(e: React.FormEvent) {
    e.preventDefault();
    setCreateError(null);
    setBusyCreate(true);

    const res = await fetch("/api/categories", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        name: newName.trim(),
        type: newType,
      }),
    });
    setBusyCreate(false);

    if (!res.ok) {
      const data = await res.json().catch(() => null);
      setCreateError(
        Array.isArray(data?.error)
          ? data.error.join(", ")
          : "Could not create category."
      );
      return;
    }

    setNewName("");
    setCreating(false);
    setToast("Category added");
    router.refresh();
  }

  async function handleSaveEdit(e: React.FormEvent, id: string) {
    e.preventDefault();
    setEditError(null);
    setBusyEdit(true);

    const res = await fetch(`/api/categories/${id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ name: editName.trim() }),
    });
    setBusyEdit(false);

    if (!res.ok) {
      const data = await res.json().catch(() => null);
      setEditError(
        Array.isArray(data?.error)
          ? data.error.join(", ")
          : "Could not update category."
      );
      return;
    }

    setEditingId(null);
    setToast("Category updated");
    router.refresh();
  }

  async function handleDelete(id: string) {
    setEditError(null);
    setBusyEdit(true);

    const res = await fetch(`/api/categories/${id}`, { method: "DELETE" });
    setBusyEdit(false);

    if (!res.ok) {
      const data = await res.json().catch(() => null);
      setEditError(
        Array.isArray(data?.error)
          ? data.error.join(", ")
          : "Category is still used by transactions or budgets."
      );
      return;
    }

    setEditingId(null);
    setToast("Category removed");
    router.refresh();
  }

  function renderList(title: string, items: readonly CategoryItem[], dotColor: string) {
    return (
      <section>
        <h2 className="text-[15px] font-semibold text-muted-ink">{title}</h2>
        {items.length === 0 ? (
          <p className="tc-empty">No {title.toLowerCase()} yet.</p>
        ) : (
          <ul className="mt-3 divide-y divide-line">
            {items.map((cat) => {
              const isEditing = editingId === cat.id;
              return (
                <li key={cat.id} className="py-3">
                  <div className="flex items-center justify-between gap-3">
                    <button
                      type="button"
                      onClick={() =>
                        isEditing ? setEditingId(null) : openEdit(cat)
                      }
                      className="flex items-center gap-3 text-left text-[15px] font-medium hover:underline"
                    >
                      <span
                        className="h-2.5 w-2.5 rounded-full"
                        style={{ backgroundColor: dotColor }}
                        aria-hidden="true"
                      />
                      {cat.name}
                    </button>

                    <button
                      type="button"
                      onClick={() =>
                        isEditing ? setEditingId(null) : openEdit(cat)
                      }
                      className="text-[13px] text-muted-ink hover:text-ink"
                    >
                      {isEditing ? "Close" : "Edit"}
                    </button>
                  </div>

                  {isEditing && (
                    <form
                      onSubmit={(e) => handleSaveEdit(e, cat.id)}
                      className="mt-3 flex flex-col gap-2.5 rounded-[20px] border border-line bg-surface p-3.5"
                    >
                      <input
                        type="text"
                        required
                        value={editName}
                        onChange={(e) => setEditName(e.target.value)}
                        aria-label="Category name"
                        autoFocus
                        className="w-full rounded-2xl border border-line bg-transparent px-3.5 py-2 text-[14px] outline-none"
                      />

                      {editError && (
                        <p
                          role="alert"
                          className="text-[13px] font-medium text-over"
                        >
                          {editError}
                        </p>
                      )}

                      <div className="flex items-center justify-between">
                        <button
                          type="button"
                          onClick={() => handleDelete(cat.id)}
                          disabled={busyEdit}
                          className="text-[13px] font-medium text-over hover:underline disabled:opacity-50"
                        >
                          Delete
                        </button>

                        <button
                          type="submit"
                          disabled={busyEdit}
                          className="rounded-full bg-ink px-4 py-1.5 text-[13px] font-medium text-paper disabled:opacity-50"
                        >
                          {busyEdit ? "Saving..." : "Save"}
                        </button>
                      </div>
                    </form>
                  )}
                </li>
              );
            })}
          </ul>
        )}
      </section>
    );
  }

  return (
    <div className="tc-app tc-laptop-app">
      <TopHeader
        monthLabel={monthLabel}
        active="budgets"
        onAdd={() => setAddTxOpen(true)}
      />

      <main className="mt-10 md:mt-12">
        <div className="mx-auto w-full max-w-110 md:max-w-none">
          <div className="flex items-center justify-between">
            <h1 className="text-[19px] font-semibold tracking-[-0.01em]">
              Categories
            </h1>
            <button
              type="button"
              onClick={() => {
                setCreating((v) => !v);
                setCreateError(null);
              }}
              className="rounded-full border border-line px-3.5 py-1 text-[13px] font-medium hover:border-ink"
            >
              {creating ? "Cancel" : "+ New category"}
            </button>
          </div>

          {creating && (
            <form
              onSubmit={handleCreate}
              className="mt-5 flex max-w-xl flex-col gap-3 rounded-[22px] border border-line bg-surface p-4"
            >
              <div className="flex gap-2">
                {(["expense", "income"] as const).map((t) => (
                  <button
                    key={t}
                    type="button"
                    onClick={() => setNewType(t)}
                    className={`rounded-full border px-3.5 py-1 text-[13px] font-medium transition-colors ${
                      newType === t
                        ? "border-ink bg-ink text-paper"
                        : "border-line text-muted-ink"
                    }`}
                  >
                    {t === "expense" ? "Expense" : "Income"}
                  </button>
                ))}
              </div>

              <input
                type="text"
                required
                placeholder="Category name (e.g. Groceries, Freelance)"
                value={newName}
                onChange={(e) => setNewName(e.target.value)}
                autoFocus
                className="w-full rounded-2xl border border-line bg-transparent px-3.5 py-2.5 text-[15px] outline-none placeholder:text-muted-ink"
              />

              {createError && (
                <p role="alert" className="text-[13px] font-medium text-over">
                  {createError}
                </p>
              )}

              <button
                type="submit"
                disabled={busyCreate}
                className="w-full rounded-2xl bg-ink py-3 text-[15px] font-semibold text-paper disabled:opacity-50"
              >
                {busyCreate ? "Creating..." : "Save category"}
              </button>
            </form>
          )}

          <div className="mt-7 grid gap-8 md:grid-cols-2 md:gap-14">
            {renderList("Expense categories", expenseCategories, "#E8742B")}
            {renderList("Income categories", incomeCategories, "#12845A")}
          </div>
        </div>
      </main>

      <BottomNavBar active="budgets" onAdd={() => setAddTxOpen(true)} />

      <AddTransactionSheet
        open={addTxOpen}
        onClose={() => setAddTxOpen(false)}
        accounts={accounts}
        categories={categories as readonly CategoryOption[]}
        todayStr={todayStr}
        onSaved={(msg) => setToast(msg)}
      />

      {toast && (
        <div
          role="status"
          aria-live="polite"
          className="fixed bottom-24 left-1/2 z-50 -translate-x-1/2 rounded-full bg-ink px-4 py-2 text-[14px] font-medium text-paper shadow-lg md:bottom-8"
        >
          {toast}
        </div>
      )}
    </div>
  );
}