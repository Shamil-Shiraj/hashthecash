import { BANKNOTE_COLOR_PRESETS } from "@hashthecash/shared-validation";

export type NoteGradient = {
  from: string;
  to: string;
};

const PALETTE: NoteGradient[] = [
  { from: "#E8742B", to: "#B8470F" }, // Cash / orange
  { from: "#3E5BD8", to: "#243A9E" }, // BOC / blue
  { from: "#8A3FB8", to: "#5B2287" }, // Sampath / purple
  { from: "#12987A", to: "#0B6E58" }, // eZ Cash / teal
];

/** Pick deterministic Sri Lankan banknote colours based on account name/type, falling back to index. */
export function getAccountGradient(
  account: { name: string; type: string; color?: string | null },
  index: number
): NoteGradient {
  if (account.color) {
    const preset = BANKNOTE_COLOR_PRESETS.find((item) => item.key === account.color);
    if (preset) return { from: preset.from, to: preset.to };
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

/** Deterministic integer seed from account UUID so each banknote gets distinct guilloché rings. */
export function accountSeed(id: string): number {
  let hash = 0;
  for (let i = 0; i < id.length; i++) {
    hash = (hash * 31 + id.charCodeAt(i)) | 0;
  }
  return Math.abs(hash) % 17;
}

/** Generate the 13 concentric wavy SVG ring paths per the #TheCash design spec. */
export function buildBanknoteRings(seed: number): string[] {
  const cx = 260;
  const cy = 78;
  const steps = 96;
  const paths: string[] = [];

  for (let r = 12; r <= 84; r += 6) {
    let d = "";
    for (let i = 0; i <= steps; i++) {
      const t = (i / steps) * Math.PI * 2;
      const radius = r + 4 * Math.sin(t * (8 + seed) + r / 4);
      const x = cx + radius * 1.7 * Math.cos(t);
      const y = cy + radius * Math.sin(t);
      d += `${i === 0 ? "M" : "L"}${x.toFixed(1)},${y.toFixed(1)}`;
    }
    paths.push(`${d}Z`);
  }

  return paths;
}

/** Format integer minor units into whole-rupee Sri Lankan grouping ("12,500" or "12,500.50" if cents exist). */
export function formatMinorLK(minor: number): string {
  const absMinor = Math.abs(minor);
  const whole = Math.floor(absMinor / 100);
  const cents = absMinor % 100;
  const formattedWhole = whole.toLocaleString("en-LK");
  if (cents === 0) return formattedWhole;
  return `${formattedWhole}.${String(cents).padStart(2, "0")}`;
}

/** Current YYYY-MM in local time. */
export function getCurrentMonthKey(now = new Date()): string {
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, "0");
  return `${y}-${m}`;
}

/** "December 2026" for the top bar. */
export function formatMonthHeading(month: string): string {
  const [y, m] = month.split("-").map(Number);
  return new Date(y ?? 2026, (m ?? 1) - 1, 1).toLocaleDateString("en-GB", {
    month: "long",
    year: "numeric",
  });
}

/** Group heading with explicit date: "Today · 9 Dec", "Yesterday · 8 Dec", or "Mon · 7 Dec 2026". */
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

/** Shift a "YYYY-MM" key by delta months (-1 for prev, +1 for next). */
export function shiftMonthKey(month: string, delta: number): string {
  const [y, m] = month.split("-").map(Number);
  const dt = new Date(y ?? 2026, (m ?? 1) - 1 + delta, 1);
  return `${dt.getFullYear()}-${String(dt.getMonth() + 1).padStart(2, "0")}`;
}