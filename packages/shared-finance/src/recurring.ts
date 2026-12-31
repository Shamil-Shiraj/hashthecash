export type RecurringFrequency =
  | "weekly"
  | "every_30_days"
  | "every_31_days"
  | "monthly"
  | "yearly";

export function getNextRunDate(
  currentDate: string,
  frequency: RecurringFrequency
): string {
  const [year, month, day] = currentDate.split("-").map(Number);
  const d = new Date(Date.UTC(year, month - 1, day));

  if (frequency === "weekly") {
    d.setUTCDate(d.getUTCDate() + 7);
  } else if (frequency === "every_30_days") {
    d.setUTCDate(d.getUTCDate() + 30);
  } else if (frequency === "every_31_days") {
    d.setUTCDate(d.getUTCDate() + 31);
  } else if (frequency === "monthly") {
    const targetMonth = d.getUTCMonth() + 1;
    d.setUTCDate(1);
    d.setUTCMonth(targetMonth);
    const lastDay = new Date(
      Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + 1, 0)
    ).getUTCDate();
    d.setUTCDate(Math.min(day, lastDay));
  } else {
    d.setUTCFullYear(d.getUTCFullYear() + 1);
  }

  return d.toISOString().slice(0, 10);
}