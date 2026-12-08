import { formatLKR as sharedFormatLKR } from "@hashthecash/shared-finance";

export const formatNumber = (n: number): string =>
  n.toLocaleString("en-US", { maximumFractionDigits: 2 });

export function formatLKR(minor: number): string {
  return sharedFormatLKR(minor);
}

export function dayLabel(date: string): string {
  const parsed = new Date(`${date}T12:00:00`);
  if (Number.isNaN(parsed.getTime())) return date;

  const today = new Date();
  const todayKey = `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, "0")}-${String(today.getDate()).padStart(2, "0")}`;
  if (date === todayKey) return "Today";

  const yesterday = new Date(today);
  yesterday.setDate(today.getDate() - 1);
  const yesterdayKey = `${yesterday.getFullYear()}-${String(yesterday.getMonth() + 1).padStart(2, "0")}-${String(yesterday.getDate()).padStart(2, "0")}`;
  if (date === yesterdayKey) return "Yesterday";

  return parsed.toLocaleDateString("en-LK", {
    weekday: "short",
    day: "numeric",
    month: "short",
  });
}
