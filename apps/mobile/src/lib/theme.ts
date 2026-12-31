import { useEffect, useState } from "react";
import { useColorScheme } from "react-native";
import * as SecureStore from "expo-secure-store";
import { BANKNOTE_COLOR_PRESETS } from "@hashthecash/shared-validation";

export type ThemePreference = "system" | "light" | "dark";

const THEME_KEY = "thecash_theme_pref";
let currentPref: ThemePreference = "system";
const listeners = new Set<(pref: ThemePreference) => void>();

export async function loadThemePreference() {
  const saved = await SecureStore.getItemAsync(THEME_KEY);
  if (saved === "light" || saved === "dark" || saved === "system") {
    currentPref = saved;
    listeners.forEach((listener) => listener(saved));
  }
}

export function setThemePreference(pref: ThemePreference) {
  currentPref = pref;
  listeners.forEach((listener) => listener(pref));
  SecureStore.setItemAsync(THEME_KEY, pref).catch(() => {});
}

export function useThemePreference() {
  const [pref, setPref] = useState<ThemePreference>(currentPref);
  useEffect(() => {
    listeners.add(setPref);
    return () => {
      listeners.delete(setPref);
    };
  }, []);
  return [pref, setThemePreference] as const;
}

export function useTheCashTheme() {
  const systemScheme = useColorScheme();
  const [pref] = useThemePreference();
  const dark = pref === "system" ? systemScheme === "dark" : pref === "dark";
  return {
    dark,
    paper: dark ? "#100F26" : "#F4F3F9",
    surface: dark ? "#1A1840" : "#FFFFFF",
    ink: dark ? "#F1F0FA" : "#1A1744",
    muted: dark ? "#9795B8" : "#67658A",
    line: dark ? "#27254D" : "#DEDCEB",
    income: dark ? "#4CC38A" : "#12845A",
    transfer: dark ? "#8EA3F2" : "#3E5BD8",
    over: dark ? "#F07A70" : "#D1453B",
  };
}

const PALETTE: Array<[string, string]> = [
  ["#E8742B", "#B8470F"],
  ["#3E5BD8", "#243A9E"],
  ["#8A3FB8", "#5B2287"],
  ["#12987A", "#0B6E58"],
];

export function getBanknoteColors(
  account: { name: string; type: string; color?: string | null },
  index: number
): [string, string] {
  if (account.color) {
    const match = BANKNOTE_COLOR_PRESETS.find((preset) => preset.key === account.color);
    if (match) return [match.from, match.to];
  }
  const lower = account.name.toLowerCase();
  if (lower.includes("cash") && !lower.includes("ez")) return PALETTE[0];
  if (lower.includes("boc") || lower.includes("ceylon")) return PALETTE[1];
  if (lower.includes("sampath")) return PALETTE[2];
  if (lower.includes("ez") || lower.includes("frimi") || account.type === "wallet") {
    return PALETTE[3];
  }
  if (account.type === "cash") return PALETTE[0];
  if (account.type === "savings") return PALETTE[1];
  return PALETTE[index % PALETTE.length];
}

export function formatMinorLK(minor: number): string {
  const abs = Math.abs(minor);
  const whole = Math.floor(abs / 100);
  const cents = abs % 100;
  const formatted = whole.toLocaleString("en-LK");
  return cents === 0 ? formatted : `${formatted}.${String(cents).padStart(2, "0")}`;
}

export function currentMonthKey(now = new Date()): string {
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}`;
}

export function shiftMonthKey(month: string, delta: number): string {
  const [y, m] = month.split("-").map(Number);
  const dt = new Date(y ?? 2026, (m ?? 1) - 1 + delta, 1);
  return `${dt.getFullYear()}-${String(dt.getMonth() + 1).padStart(2, "0")}`;
}

export function formatMonthHeading(month: string): string {
  const [y, m] = month.split("-").map(Number);
  return new Date(y ?? 2026, (m ?? 1) - 1, 1).toLocaleDateString("en-GB", {
    month: "short",
    year: "numeric",
  });
}

export function formatDayHeading(dateStr: string, todayStr: string): string {
  const [y, m, d] = dateStr.split("-").map(Number);
  const dt = new Date(y ?? 2026, (m ?? 1) - 1, d ?? 1);
  const day = dt.getDate();
  const monthShort = dt.toLocaleDateString("en-GB", { month: "short" });

  if (dateStr === todayStr) return `Today · ${day} ${monthShort}`;

  const [ty, tm, td] = todayStr.split("-").map(Number);
  const yesterday = new Date(ty, tm - 1, td - 1);
  const yKey = `${yesterday.getFullYear()}-${String(yesterday.getMonth() + 1).padStart(2, "0")}-${String(yesterday.getDate()).padStart(2, "0")}`;
  if (dateStr === yKey) return `Yesterday · ${day} ${monthShort}`;

  const weekday = dt.toLocaleDateString("en-GB", { weekday: "short" });
  return `${weekday} · ${day} ${monthShort} ${dt.getFullYear()}`;
}

export function todayKey(now = new Date()): string {
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}-${String(now.getDate()).padStart(2, "0")}`;
}