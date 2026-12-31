"use client";

import { useEffect, useSyncExternalStore } from "react";

type ThemePreference = "system" | "light" | "dark";

const STORAGE_KEY = "thecash-theme";
let currentPref: ThemePreference = "system";
const listeners = new Set<() => void>();

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

function getPreference() {
  return currentPref;
}

function setPreference(pref: ThemePreference) {
  currentPref = pref;
  listeners.forEach((listener) => listener());
}

function applyTheme(pref: ThemePreference) {
  const root = document.documentElement;
  if (pref === "system") {
    root.removeAttribute("data-theme");
  } else {
    root.setAttribute("data-theme", pref);
  }
}

export function ThemeSelect() {
  const pref = useSyncExternalStore(subscribe, getPreference, () => "system");

  useEffect(() => {
    const saved = window.localStorage.getItem(STORAGE_KEY);
    const preference: ThemePreference =
      saved === "light" || saved === "dark" || saved === "system"
        ? saved
        : "system";
    setPreference(preference);
    applyTheme(preference);
  }, []);

  function handleChange(next: ThemePreference) {
    setPreference(next);
    window.localStorage.setItem(STORAGE_KEY, next);
    applyTheme(next);
  }

  return (
    <select
      aria-label="Appearance"
      value={pref}
      onChange={(event) => handleChange(event.target.value as ThemePreference)}
      className="rounded-lg border border-line bg-surface px-3 py-1.5 text-[14px] text-ink outline-none"
    >
      <option value="system">System default</option>
      <option value="light">Light</option>
      <option value="dark">Dark</option>
    </select>
  );
}
