// Local-date helpers. All calendar keys are "YYYY-MM-DD" strings in the
// user's timezone, so lexicographic comparison is also chronological.
export const DAY_MS = 86_400_000;

export function pad(n: number): string {
  return n < 10 ? `0${n}` : String(n);
}

export function toKey(date: Date): string {
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}

export function fromKey(key: string): Date {
  const [y, m, d] = key.split("-").map(Number);
  return new Date(y, (m ?? 1) - 1, d ?? 1);
}

export function todayKey(): string {
  return toKey(new Date());
}

/** Local calendar day for a stored ISO timestamp. */
export function isoDayKey(iso: string | null | undefined): string {
  if (!iso) return "";
  const date = new Date(iso);
  return Number.isNaN(date.getTime()) ? "" : toKey(date);
}

export function nowIso(): string {
  return new Date().toISOString();
}

export function addDays(key: string, amount: number): string {
  const date = fromKey(key);
  date.setDate(date.getDate() + amount);
  return toKey(date);
}

export function addMonths(key: string, amount: number): string {
  const date = fromKey(key);
  const day = date.getDate();
  date.setDate(1);
  date.setMonth(date.getMonth() + amount);
  const lastDay = new Date(date.getFullYear(), date.getMonth() + 1, 0).getDate();
  date.setDate(Math.min(day, lastDay));
  return toKey(date);
}

export function isWeekend(key: string): boolean {
  const day = fromKey(key).getDay();
  return day === 0 || day === 6;
}

/** 0 = Sunday ... 6 = Saturday, adjusted for a chosen week start. */
export function weekdayIndex(key: string, weekStartsOn: 0 | 1): number {
  const day = fromKey(key).getDay();
  return (day - weekStartsOn + 7) % 7;
}

export function startOfWeek(key: string, weekStartsOn: 0 | 1): string {
  return addDays(key, -weekdayIndex(key, weekStartsOn));
}

export function weekDays(key: string, weekStartsOn: 0 | 1): string[] {
  const start = startOfWeek(key, weekStartsOn);
  return Array.from({ length: 7 }, (_, i) => addDays(start, i));
}

export function startOfMonth(key: string): string {
  const date = fromKey(key);
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-01`;
}

export function endOfMonth(key: string): string {
  const date = fromKey(key);
  const last = new Date(date.getFullYear(), date.getMonth() + 1, 0);
  return toKey(last);
}

/** Six weeks of cells covering the given month. */
export function monthMatrix(key: string, weekStartsOn: 0 | 1): string[] {
  const first = fromKey(startOfMonth(key));
  const offset = weekdayIndex(toKey(first), weekStartsOn);
  const start = addDays(startOfMonth(key), -offset);
  return Array.from({ length: 42 }, (_, i) => addDays(start, i));
}

export function diffDays(a: string, b: string): number {
  const ms = fromKey(b).getTime() - fromKey(a).getTime();
  return Math.round(ms / DAY_MS);
}

export function isSameMonth(a: string, b: string): boolean {
  return a.slice(0, 7) === b.slice(0, 7);
}

const DATE_FMT = new Intl.DateTimeFormat(undefined, { weekday: "short", month: "short", day: "numeric" });
const LONG_DATE_FMT = new Intl.DateTimeFormat(undefined, { weekday: "long", month: "long", day: "numeric" });
const MONTH_FMT = new Intl.DateTimeFormat(undefined, { month: "long", year: "numeric" });

export function formatDate(key: string): string {
  return DATE_FMT.format(fromKey(key));
}

export function formatLongDate(key: string): string {
  return LONG_DATE_FMT.format(fromKey(key));
}

export function formatMonth(key: string): string {
  return MONTH_FMT.format(fromKey(key));
}

export function formatWeekday(key: string): string {
  return new Intl.DateTimeFormat(undefined, { weekday: "short" }).format(fromKey(key));
}

export function dayNumber(key: string): string {
  return String(fromKey(key).getDate());
}

export function relativeDay(key: string | null): string {
  if (!key) return "No date";
  const delta = diffDays(todayKey(), key);
  if (delta === 0) return "Today";
  if (delta === 1) return "Tomorrow";
  if (delta === -1) return "Yesterday";
  if (delta > 1 && delta < 7) return formatDate(key);
  if (delta < -1 && delta > -7) return formatDate(key);
  return DATE_FMT.format(fromKey(key));
}

export function formatTime(time: string | null): string {
  if (!time) return "";
  const [h, m] = time.split(":").map(Number);
  const date = new Date();
  date.setHours(h, m, 0, 0);
  return new Intl.DateTimeFormat(undefined, { hour: "numeric", minute: "2-digit" }).format(date);
}

export function timeToMinutes(time: string): number {
  const [h, m] = time.split(":").map(Number);
  return h * 60 + m;
}

export function minutesToLabel(total: number): string {
  const mins = Math.max(0, Math.round(total));
  if (mins < 60) return `${mins} min`;
  const hours = Math.floor(mins / 60);
  const rest = mins % 60;
  return rest === 0 ? `${hours}h` : `${hours}h ${rest}m`;
}

export function greeting(date = new Date()): string {
  const hour = date.getHours();
  if (hour < 5) return "Still up";
  if (hour < 12) return "Good morning";
  if (hour < 17) return "Good afternoon";
  return "Good evening";
}

export function isoDaysAgo(count: number): string[] {
  const today = todayKey();
  return Array.from({ length: count }, (_, i) => addDays(today, -i));
}

/** Converts a due date + optional time into a Date object. */
export function dueDateObject(dueDate: string | null, dueTime: string | null): Date | null {
  if (!dueDate) return null;
  const date = fromKey(dueDate);
  if (dueTime) {
    const [h, m] = dueTime.split(":").map(Number);
    date.setHours(h, m, 0, 0);
  } else {
    date.setHours(23, 59, 0, 0);
  }
  return date;
}
