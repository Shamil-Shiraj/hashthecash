export type ParsedBankSms = {
  bank: string;
  type: "income" | "expense";
  amountMinor: number;
  date: string; // YYYY-MM-DD
  payee: string | null;
  accountHint: string | null;
  rawText: string;
};

const BANK_PATTERNS: Array<{ name: string; pattern: RegExp }> = [
  { name: "Commercial Bank", pattern: /\b(combank|commercial\s*bank)\b/i },
  { name: "Sampath Bank", pattern: /\b(sampath|vishwa)\b/i },
  { name: "HNB", pattern: /\b(hnb|hatton\s*national)\b/i },
  { name: "BOC", pattern: /\b(boc|bank\s*of\s*ceylon)\b/i },
  { name: "Peoples Bank", pattern: /\b(peoples\s*bank|people's\s*bank)\b/i },
  { name: "Nations Trust", pattern: /\b(ntb|nations\s*trust|amex)\b/i },
  { name: "Seylan Bank", pattern: /\b(seylan)\b/i },
  { name: "FriMi", pattern: /\b(frimi)\b/i },
  { name: "Dialog eZ Cash", pattern: /\b(ez\s*cash|dialog)\b/i },
];

const MONTHS: Record<string, string> = {
  jan: "01",
  feb: "02",
  mar: "03",
  apr: "04",
  may: "05",
  jun: "06",
  jul: "07",
  aug: "08",
  sep: "09",
  oct: "10",
  nov: "11",
  dec: "12",
};

function detectBank(text: string, sender?: string): string {
  const haystack = `${sender ?? ""} ${text}`;
  for (const entry of BANK_PATTERNS) {
    if (entry.pattern.test(haystack)) return entry.name;
  }
  return "Unknown";
}

function detectType(text: string): "income" | "expense" | null {
  const hasCredit = /\b(credited|received|deposited|refund(?:ed)?)\b/i.test(text);
  const hasDebit =
    /\b(debited|spent|purchase|purchased|paid|payment|withdrawn|withdrawal|sent|transfer\s+to)\b/i.test(
      text
    );

  if (hasCredit && !hasDebit) return "income";
  if (hasDebit && !hasCredit) return "expense";
  if (hasCredit && hasDebit) {
    // e.g. "Your A/C ... debited ... Merchant credited" -> first action wins
    const creditIdx = text.search(/\b(credited|received|deposited|refund(?:ed)?)\b/i);
    const debitIdx = text.search(
      /\b(debited|spent|purchase|purchased|paid|payment|withdrawn|withdrawal|sent)\b/i
    );
    return creditIdx < debitIdx ? "income" : "expense";
  }
  return null;
}

function extractAmountMinor(text: string): number | null {
  // Match LKR 1,250.50 | Rs. 1,250.00 | Rs 500 | LKR1200
  const match = text.match(/\b(?:LKR|Rs\.?)\s*([0-9]{1,3}(?:,[0-9]{3})*(?:\.[0-9]{1,2})?|[0-9]+(?:\.[0-9]{1,2})?)/i);
  if (!match) return null;

  const numeric = Number.parseFloat(match[1].replace(/,/g, ""));
  if (!Number.isFinite(numeric) || numeric <= 0) return null;

  return Math.round(numeric * 100);
}

function extractDate(text: string, fallbackDate: string): string {
  // 1. YYYY-MM-DD or YYYY/MM/DD
  const isoMatch = text.match(/\b(20\d{2})[-/](\d{2})[-/](\d{2})\b/);
  if (isoMatch) {
    return `${isoMatch[1]}-${isoMatch[2]}-${isoMatch[3]}`;
  }

  // 2. DD/MM/YYYY or DD-MM-YYYY
  const dmyNumMatch = text.match(/\b(\d{2})[-/](\d{2})[-/](20\d{2})\b/);
  if (dmyNumMatch) {
    return `${dmyNumMatch[3]}-${dmyNumMatch[2]}-${dmyNumMatch[1]}`;
  }

  // 3. DD-MMM-YYYY or DD MMM YYYY (e.g. 08-Dec-2026 or 08 Dec 2026)
  const dmyTextMatch = text.match(
    /\b(\d{1,2})[-\s](Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec)[-\s](20\d{2})\b/i
  );
  if (dmyTextMatch) {
    const day = dmyTextMatch[1].padStart(2, "0");
    const month = MONTHS[dmyTextMatch[2].toLowerCase()];
    if (month) return `${dmyTextMatch[3]}-${month}-${day}`;
  }

  return fallbackDate;
}

function extractPayee(text: string, type: "income" | "expense"): string | null {
  const patterns =
    type === "expense"
      ? [
          /\b(?:at|to|merchant[:\s])\s*([A-Za-z0-9&'.,\-\s]{2,50}?)(?=\s+(?:on|for|ref|avl|avail|bal|balance|lkr|rs\.?)\b|[.;,]|$)/i,
        ]
      : [
          /\b(?:from|by)\s+([A-Za-z0-9&'.,\-\s]{2,50}?)(?=\s+(?:on|for|ref|avl|avail|bal|balance|lkr|rs\.?)\b|[.;,]|$)/i,
        ];

  for (const pattern of patterns) {
    const match = text.match(pattern);
    if (match?.[1]) {
      const cleaned = match[1].trim().replace(/\s+/g, " ");
      if (cleaned.length >= 2 && !/^(your|a\/c|account|card)$/i.test(cleaned)) {
        return cleaned.slice(0, 80);
      }
    }
  }

  return null;
}

function extractAccountHint(text: string): string | null {
  const match = text.match(/(?:A\/C|Account|Card|XXXX|\*{2,4})\s*([0-9]{4})\b/i);
  return match?.[1] ?? null;
}

export function parseBankSms(
  rawText: string,
  options?: { sender?: string; fallbackDate?: string }
): ParsedBankSms | null {
  const text = rawText.trim();
  if (!text) return null;

  const type = detectType(text);
  const amountMinor = extractAmountMinor(text);
  if (!type || !amountMinor) return null;

  const fallbackDate =
    options?.fallbackDate ?? new Date().toISOString().slice(0, 10);

  return {
    bank: detectBank(text, options?.sender),
    type,
    amountMinor,
    date: extractDate(text, fallbackDate),
    payee: extractPayee(text, type),
    accountHint: extractAccountHint(text),
    rawText: text,
  };
}