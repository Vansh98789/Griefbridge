import type { DueSource } from "@griefbridge/shared";

/**
 * Date helpers for due dates. Dates travel as plain "YYYY-MM-DD" strings, so there is no
 * timezone surprise: "today" is the user's own local date.
 */

export type DueTone = "none" | "normal" | "soon" | "past";

/** A task is "due soon" when its date is within this many days. Matches the backend. */
export const DUE_SOON_DAYS = 7;

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

/** Today's date as YYYY-MM-DD in the user's own timezone. */
export function localDateString(date = new Date()): string {
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${date.getFullYear()}-${month}-${day}`;
}

function toUtcDay(iso: string): number {
  const [year, month, day] = iso.split("-").map(Number);
  return Date.UTC(year, month - 1, day);
}

/** Whole calendar days from `fromIso` to `toIso`. Negative if `toIso` is earlier. */
export function daysBetween(fromIso: string, toIso: string): number {
  return Math.round((toUtcDay(toIso) - toUtcDay(fromIso)) / 86_400_000);
}

/** "2026-10-09" -> "Oct 9" */
export function friendlyDate(iso: string): string {
  const [, month, day] = iso.split("-").map(Number);
  return `${MONTHS[month - 1]} ${day}`;
}

function relative(days: number): string {
  if (days === 0) return " (today)";
  if (days === 1) return " (tomorrow)";
  if (days > 1 && days <= 60) return ` (in ${days} days)`;
  return "";
}

export interface DueInfo {
  /** Text for the task card, or null when there is nothing to say. */
  text: string | null;
  tone: DueTone;
}

interface DueTask {
  dueDate?: string | null;
  dueSource?: DueSource | null;
  completed: boolean;
}

/** What to say about a task's date. Calm wording: dates are guidance, not a verdict. */
export function describeDue(task: DueTask, today: string): DueInfo {
  if (!task.dueDate) return { text: null, tone: "none" };
  const days = daysBetween(today, task.dueDate);
  const date = friendlyDate(task.dueDate);
  const source = task.dueSource ?? "suggested";

  if (task.completed) {
    return { text: `Aimed for ${date}`, tone: "none" };
  }

  if (days < 0) {
    const text =
      source === "document"
        ? `The deadline in your document (${date}) has passed`
        : source === "manual"
          ? `Your date, ${date}, has passed`
          : `The suggested date, ${date}, has passed`;
    return { text, tone: "past" };
  }

  const prefix =
    source === "document" ? "Deadline in your document: " : source === "manual" ? "Your date: " : "Aim for ";
  return { text: `${prefix}${date}${relative(days)}`, tone: days <= DUE_SOON_DAYS ? "soon" : "normal" };
}

/** True for open tasks that are past their date or due within the next week. */
export function needsAttention(task: DueTask, today: string): boolean {
  if (task.completed || !task.dueDate) return false;
  return daysBetween(today, task.dueDate) <= DUE_SOON_DAYS;
}
