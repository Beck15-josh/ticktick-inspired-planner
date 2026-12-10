import type { RepeatFreq, RepeatRule, Task } from "../types";
import { addDays, addMonths, dueDateObject, fromKey, todayKey } from "./date";

const WEEKDAYS = [1, 2, 3, 4, 5];

export function nextOccurrence(key: string, rule: RepeatRule): string {
  const interval = Math.max(1, rule.interval || 1);
  switch (rule.freq) {
    case "daily":
      return addDays(key, interval);
    case "weekdays": {
      let next = addDays(key, 1);
      let guard = 0;
      while (!WEEKDAYS.includes(fromKey(next).getDay()) && guard < 14) {
        next = addDays(next, 1);
        guard += 1;
      }
      return next;
    }
    case "weekly":
      return addDays(key, 7 * interval);
    case "monthly":
      return addMonths(key, interval);
    case "yearly":
      return addMonths(key, 12 * interval);
    default:
      return key;
  }
}

export function repeatLabel(rule: RepeatRule | null): string {
  if (!rule) return "";
  const map: Record<RepeatFreq, [string, string]> = {
    daily: ["Every day", `Every ${rule.interval} days`],
    weekdays: ["Every weekday", "Every weekday"],
    weekly: ["Every week", `Every ${rule.interval} weeks`],
    monthly: ["Every month", `Every ${rule.interval} months`],
    yearly: ["Every year", `Every ${rule.interval} years`],
  };
  return rule.interval > 1 ? map[rule.freq][1] : map[rule.freq][0];
}

export function isOverdue(task: Task): boolean {
  if (!task.dueDate || task.status === "done") return false;
  if (task.dueDate < todayKey()) return true;
  if (task.dueDate > todayKey()) return false;
  if (!task.dueTime) return false;
  const due = dueDateObject(task.dueDate, task.dueTime);
  return !!due && due.getTime() < Date.now();
}

export function compareByTime(a: Task, b: Task): number {
  if (a.dueTime && b.dueTime) return a.dueTime.localeCompare(b.dueTime);
  if (a.dueTime) return -1;
  if (b.dueTime) return 1;
  return a.createdAt.localeCompare(b.createdAt);
}

export function sortByTime(tasks: Task[]): Task[] {
  return [...tasks].sort(compareByTime);
}

export function nextRepeatDate(task: Task): string {
  const base = task.dueDate ?? todayKey();
  const candidate = task.repeat ? nextOccurrence(base, task.repeat) : base;
  // If a recurring task is completed late, keep the next date in the future.
  if (!task.dueDate) return candidate;
  let next = candidate;
  let guard = 0;
  while (task.repeat && next < todayKey() && guard < 400) {
    next = nextOccurrence(next, task.repeat);
    guard += 1;
  }
  return next;
}

export function repeatFromKey(key: string): RepeatRule | null {
  if (key === "none") return null;
  const [freq, interval] = key.split("-");
  return { freq: freq as RepeatFreq, interval: Number(interval) };
}

export function repeatToKey(rule: RepeatRule | null): string {
  if (!rule) return "none";
  return `${rule.freq}-${rule.interval}`;
}

export function describeTimestamp(iso: string): string {
  return new Date(iso).toLocaleTimeString([], { hour: "numeric", minute: "2-digit" });
}
