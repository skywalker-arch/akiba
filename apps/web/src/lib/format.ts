const DEFAULT_CURRENCY = "KES";

/** Formats a monetary value for display, e.g. "KES 1,500.00". Falls back safely on bad input. */
export function formatMoney(
  value: number | string | null | undefined,
  currency: string = DEFAULT_CURRENCY,
): string {
  const amount = Number(value ?? 0);
  const safeAmount = Number.isFinite(amount) ? amount : 0;

  return `${currency} ${safeAmount.toLocaleString("en-KE", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;
}

/** Returns true when the string is a positive amount with at most 2 decimal places. */
export function isValidMoneyInput(raw: string): boolean {
  return /^\d+(\.\d{1,2})?$/.test(raw.trim()) && Number(raw) > 0;
}

export function formatDate(value: string | Date | null | undefined): string {
  if (!value) {
    return "—";
  }

  const date = value instanceof Date ? value : new Date(value);
  return Number.isNaN(date.getTime())
    ? "—"
    : new Intl.DateTimeFormat("en-GB", {
        day: "numeric",
        month: "short",
        year: "numeric",
      }).format(date);
}

/** Whole calendar days from today until the given date (negative when in the past). */
export function daysUntil(value: string | Date): number {
  const target = value instanceof Date ? new Date(value) : new Date(value);
  const today = new Date();
  target.setHours(0, 0, 0, 0);
  today.setHours(0, 0, 0, 0);
  return Math.round((target.getTime() - today.getTime()) / 86_400_000);
}

/** Friendly relative wording for a due date, e.g. "Due tomorrow" or "3 days overdue". */
export function describeDue(value: string | Date): string {
  const days = daysUntil(value);

  if (days === 0) return "Due today";
  if (days === 1) return "Due tomorrow";
  if (days > 1) return `Due in ${days} days`;
  if (days === -1) return "1 day overdue";
  return `${Math.abs(days)} days overdue`;
}
