// Shared parsing/validation for a production item's stage start date
// (stageStart, shown as "Bosqichga tushgan sana") and deadline (Muddat).
// Used by every API route that writes either field, so the rule "start date
// cannot be after the deadline" holds no matter which screen saves it.

export const START_AFTER_DEADLINE_ERROR = "Bosqichga tushgan sana muddatdan keyin bo'lishi mumkin emas";
export const INVALID_DATE_ERROR = "Sana noto'g'ri";

const DATE_ONLY_RE = /^\d{4}-\d{2}-\d{2}$/;

/**
 * Accepts "yyyy-MM-dd" (stored as midnight UTC, same as the rest of the app)
 * or a full ISO timestamp. null/"" means "not set". undefined means "field
 * not sent". Returns "invalid" for anything unparseable.
 */
export function parseDateInput(value: unknown): Date | null | undefined | "invalid" {
  if (value === undefined) return undefined;
  if (value === null || value === "") return null;
  if (typeof value !== "string") return "invalid";
  if (!DATE_ONLY_RE.test(value) && Number.isNaN(Date.parse(value))) return "invalid";
  const d = new Date(value);
  return Number.isNaN(d.getTime()) ? "invalid" : d;
}

/** Day-level comparison: same calendar day (UTC) is allowed. */
export function startIsAfterDeadline(stageStart: Date | null, deadline: Date | null): boolean {
  if (!stageStart || !deadline) return false;
  const day = (d: Date) => Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate());
  return day(stageStart) > day(deadline);
}
