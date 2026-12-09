"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { authClient } from "@/lib/auth-client";
import { BottomNavBar, TopHeader } from "@/components/thecash/AppChrome";
import {
  BanknoteCard,
  type BanknoteAccount,
} from "@/components/thecash/BanknoteCard";
import {
  AddTransactionSheet,
  type CategoryOption,
} from "@/components/thecash/AddTransactionSheet";
import {
  ACCOUNT_TYPES,
  BANKNOTE_COLOR_PRESETS,
} from "@hashthecash/shared-validation";

export type AccountsPageItem = BanknoteAccount & {
  openingBalanceMinor: number;
  color?: string | null;
};

export type AccountsPageProps = {
  monthLabel: string;
  todayStr: string;
  accounts: readonly AccountsPageItem[];
  categories: readonly CategoryOption[];
};

const ACCOUNT_TYPE_LABELS: Record<string, string> = {
  cash: "Cash",
  bank: "Bank",
  wallet: "Wallet",
  credit_card: "Credit card",
  savings: "Savings",
};

export default function AccountsPage({
  monthLabel,
  todayStr,
  accounts,
  categories,
}: AccountsPageProps) {
  const router = useRouter();
  const [addTxOpen, setAddTxOpen] = useState(false);
  const [toast, setToast] = useState<string | null>(null);
  const [signingOut, setSigningOut] = useState(false);

  // Create new account inline form state
  const [creating, setCreating] = useState(false);
  const [newName, setNewName] = useState("");
  const [newType, setNewType] = useState<(typeof ACCOUNT_TYPES)[number]>("bank");
  const [newOpening, setNewOpening] = useState("");
  const [newColor, setNewColor] = useState<string>(BANKNOTE_COLOR_PRESETS[0].key);
  const [busyCreate, setBusyCreate] = useState(false);
  const [createError, setCreateError] = useState<string | null>(null);

  // Edit existing account inline state
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editName, setEditName] = useState("");
  const [editOpening, setEditOpening] = useState("");
  const [editColor, setEditColor] = useState<string>(BANKNOTE_COLOR_PRESETS[0].key);
  const [busyEdit, setBusyEdit] = useState(false);
  const [editError, setEditError] = useState<string | null>(null);

  useEffect(() => {
    if (!toast) return;
    const timer = window.setTimeout(() => setToast(null), 1700);
    return () => window.clearTimeout(timer);
  }, [toast]);

  function openEdit(acc: AccountsPageItem) {
    setEditingId(acc.id);
    setEditName(acc.name);
    setEditOpening(String(acc.openingBalanceMinor / 100));
    setEditColor(acc.color ?? BANKNOTE_COLOR_PRESETS[0].key);
    setEditError(null);
  }

  async function handleCreate(e: React.FormEvent) {
    e.preventDefault();
    setCreateError(null);

    const parsed = Number.parseFloat(newOpening || "0");
    const openingBalanceMinor = Math.round(
      (Number.isFinite(parsed) ? parsed : 0) * 100
    );

    setBusyCreate(true);
    const res = await fetch("/api/accounts", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        name: newName.trim(),
        type: newType,
        openingBalanceMinor,
        color: newColor,
      }),
    });
    setBusyCreate(false);

    if (!res.ok) {
      const data = await res.json().catch(() => null);
      setCreateError(
        Array.isArray(data?.error)
          ? data.error.join(", ")
          : "Could not create account."
      );
      return;
    }

    setNewName("");
    setNewOpening("");
    setCreating(false);
    setToast("Account added");
    router.refresh();
  }

  async function handleSaveEdit(e: React.FormEvent, id: string) {
    e.preventDefault();
    setEditError(null);

    const parsed = Number.parseFloat(editOpening || "0");
    const openingBalanceMinor = Math.round(
      (Number.isFinite(parsed) ? parsed : 0) * 100
    );

    setBusyEdit(true);
    const res = await fetch(`/api/accounts/${id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        name: editName.trim(),
        openingBalanceMinor,
        color: editColor,
      }),
    });
    setBusyEdit(false);

    if (!res.ok) {
      const data = await res.json().catch(() => null);
      setEditError(
        Array.isArray(data?.error)
          ? data.error.join(", ")
          : "Could not update account."
      );
      return;
    }

    setEditingId(null);
    setToast("Account updated");
    router.refresh();
  }

  async function handleDelete(id: string) {
    setEditError(null);
    setBusyEdit(true);
    const res = await fetch(`/api/accounts/${id}`, { method: "DELETE" });
    setBusyEdit(false);

    if (!res.ok) {
      const data = await res.json().catch(() => null);
      setEditError(
        Array.isArray(data?.error)
          ? data.error.join(", ")
          : "Could not delete account."
      );
      return;
    }

    setEditingId(null);
    setToast("Account removed");
    router.refresh();
  }

  async function handleSignOut() {
    setSigningOut(true);
    await authClient.signOut();
    router.push("/login");
    router.refresh();
  }

  return (
    <div className="tc-app tc-laptop-app">
      <TopHeader
        monthLabel={monthLabel}
        active="accounts"
        onAdd={() => setAddTxOpen(true)}
      />

      <main className="mt-10 md:mt-12">
        <div className="mx-auto w-full max-w-110 md:max-w-none">
          <div className="flex items-center justify-between">
            <h1 className="text-[19px] font-semibold tracking-[-0.01em]">
              Accounts
            </h1>
            <button
              type="button"
              onClick={() => {
                setCreating((v) => !v);
                setCreateError(null);
                if (!creating) setNewColor(BANKNOTE_COLOR_PRESETS[0].key);
              }}
              className="rounded-full border border-line px-3.5 py-1 text-[13px] font-medium hover:border-ink"
            >
              {creating ? "Cancel" : "+ New account"}
            </button>
          </div>

          {creating && (
            <form
              onSubmit={handleCreate}
              className="mt-5 flex max-w-xl flex-col gap-3 rounded-[22px] border border-line bg-surface p-4"
            >
              <input
                type="text"
                required
                placeholder="Account name (e.g. BOC Savings)"
                value={newName}
                onChange={(e) => setNewName(e.target.value)}
                className="w-full rounded-2xl border border-line bg-transparent px-3.5 py-2.5 text-[15px] outline-none placeholder:text-muted-ink"
              />

              <div className="flex gap-2">
                <select
                  value={newType}
                  onChange={(e) =>
                    setNewType(e.target.value as (typeof ACCOUNT_TYPES)[number])
                  }
                  className="w-1/2 rounded-2xl border border-line bg-transparent px-3.5 py-2.5 text-[15px] outline-none"
                >
                  {ACCOUNT_TYPES.map((t) => (
                    <option key={t} value={t} className="bg-surface text-ink">
                      {ACCOUNT_TYPE_LABELS[t] ?? t}
                    </option>
                  ))}
                </select>

                <input
                  type="number"
                  inputMode="decimal"
                  step="0.01"
                  placeholder="Opening Rs (0)"
                  value={newOpening}
                  onChange={(e) => setNewOpening(e.target.value)}
                  className="tc-num w-1/2 rounded-2xl border border-line bg-transparent px-3.5 py-2.5 text-[15px] outline-none placeholder:text-muted-ink"
                />
              </div>

              <div className="mt-1">
                <label className="block text-[13px] text-muted-ink mb-2">Card color</label>
                <div className="flex flex-wrap gap-2.5">
                  {BANKNOTE_COLOR_PRESETS.map((preset) => {
                    const active = newColor === preset.key;
                    return (
                      <button
                        key={preset.key}
                        type="button"
                        onClick={() => setNewColor(preset.key)}
                        aria-label={preset.label}
                        style={{ background: `linear-gradient(135deg, ${preset.from}, ${preset.to})` }}
                        className={`h-8 w-8 rounded-full transition-transform ${
                          active
                            ? "scale-110 ring-2 ring-ink ring-offset-2 ring-offset-surface"
                            : "opacity-80 hover:opacity-100"
                        }`}
                      />
                    );
                  })}
                </div>
              </div>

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
                {busyCreate ? "Creating..." : "Save account"}
              </button>
            </form>
          )}

          {accounts.length === 0 ? (
            <p className="tc-empty">
              No accounts yet. Tap + New account to add your first one.
            </p>
          ) : (
            <div className="mt-6 grid grid-cols-1 gap-3.5 sm:grid-cols-2 lg:grid-cols-3">
              {accounts.map((acc) => {
                const isEditing = editingId === acc.id;
                return (
                  <div key={acc.id} className="[&_.tc-note]:shadow-none">
                    <BanknoteCard
                      account={acc}
                      onClick={() =>
                        isEditing ? setEditingId(null) : openEdit(acc)
                      }
                    />

                    {isEditing && (
                      <form
                        onSubmit={(e) => handleSaveEdit(e, acc.id)}
                        className="mt-2.5 flex flex-col gap-2.5 rounded-[20px] border border-line bg-surface p-4"
                      >
                        <div className="flex gap-2">
                          <input
                            type="text"
                            required
                            value={editName}
                            onChange={(e) => setEditName(e.target.value)}
                            aria-label="Account name"
                            className="w-1/2 rounded-2xl border border-line bg-transparent px-3 py-2 text-[14px] outline-none"
                          />
                          <input
                            type="number"
                            inputMode="decimal"
                            step="0.01"
                            required
                            value={editOpening}
                            onChange={(e) => setEditOpening(e.target.value)}
                            aria-label="Opening balance in rupees"
                            className="tc-num w-1/2 rounded-2xl border border-line bg-transparent px-3 py-2 text-[14px] outline-none"
                          />
                        </div>

                        <div className="mt-1">
                          <label className="block text-[13px] text-muted-ink mb-2">Card color</label>
                          <div className="flex flex-wrap gap-2.5">
                            {BANKNOTE_COLOR_PRESETS.map((preset) => {
                              const active = editColor === preset.key;
                              return (
                                <button
                                  key={preset.key}
                                  type="button"
                                  onClick={() => setEditColor(preset.key)}
                                  aria-label={preset.label}
                                  style={{ background: `linear-gradient(135deg, ${preset.from}, ${preset.to})` }}
                                  className={`h-8 w-8 rounded-full transition-transform ${
                                    active
                                      ? "scale-110 ring-2 ring-ink ring-offset-2 ring-offset-surface"
                                      : "opacity-80 hover:opacity-100"
                                  }`}
                                />
                              );
                            })}
                          </div>
                        </div>

                        {editError && (
                          <p
                            role="alert"
                            className="text-[13px] font-medium text-over"
                          >
                            {editError}
                          </p>
                        )}

                        <div className="flex items-center justify-between pt-1">
                          <button
                            type="button"
                            onClick={() => handleDelete(acc.id)}
                            disabled={busyEdit}
                            className="text-[13px] font-medium text-over hover:underline disabled:opacity-50"
                          >
                            Delete account
                          </button>

                          <div className="flex items-center gap-2">
                            <button
                              type="button"
                              onClick={() => setEditingId(null)}
                              className="px-3 py-1 text-[13px] text-muted-ink"
                            >
                              Cancel
                            </button>
                            <button
                              type="submit"
                              disabled={busyEdit}
                              className="rounded-full bg-ink px-4 py-1.5 text-[13px] font-medium text-paper disabled:opacity-50"
                            >
                              {busyEdit ? "Saving..." : "Save"}
                            </button>
                          </div>
                        </div>
                      </form>
                    )}
                  </div>
                );
              })}
            </div>
          )}

          <div className="mt-10 border-t border-line pt-6 text-center">
            <button
              type="button"
              onClick={handleSignOut}
              disabled={signingOut}
              className="rounded-full border border-line px-4 py-1.5 text-[13px] font-medium text-muted-ink hover:border-over hover:text-over disabled:opacity-50"
            >
              {signingOut ? "Signing out..." : "Sign out"}
            </button>
          </div>
        </div>
      </main>

      <BottomNavBar active="accounts" onAdd={() => setAddTxOpen(true)} />

      <AddTransactionSheet
        open={addTxOpen}
        onClose={() => setAddTxOpen(false)}
        accounts={accounts}
        categories={categories}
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