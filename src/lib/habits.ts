import type { Habit, HabitSchedule, HabitScheduleType } from "../types";
import { addDays, formatWeekday, fromKey, startOfWeek, todayKey, weekDays } from "./date";

export interface HabitStreak {
  count: number;
  unit: "day" | "week";
}

export interface HabitWeekProgress {
  done: number;
  target: number;
  percent: number;
  scheduledDays: string[];
}

export const DEFAULT_HABIT_SCHEDULE: HabitSchedule = { type: "daily" };

export const HABIT_SCHEDULE_OPTIONS: { value: HabitScheduleType; label: string; hint: string }[] = [
  { value: "daily", label: "Every day", hint: "Seven days a week" },
  { value: "weekdays", label: "Weekdays", hint: "Monday to Friday" },
  { value: "selected", label: "Selected days", hint: "Choose your days" },
  { value: "weekly", label: "Weekly target", hint: "A number each week" },
];

export function normalizeHabitSchedule(value: unknown): HabitSchedule {
  if (typeof value !== "object" || value === null) return { ...DEFAULT_HABIT_SCHEDULE };
  const raw = value as Record<string, unknown>;
  if (raw.type === "weekdays") return { type: "weekdays" };
  if (raw.type === "selected") {
    const days = Array.isArray(raw.days)
      ? Array.from(
          new Set(
            raw.days.filter(
              (day): day is number => typeof day === "number" && Number.isInteger(day) && day >= 0 && day <= 6,
            ),
          ),
        ).sort((a, b) => a - b)
      : [];
    return days.length ? { type: "selected", days } : { ...DEFAULT_HABIT_SCHEDULE };
  }
  if (raw.type === "weekly") {
    const target =
      typeof raw.target === "number" && Number.isFinite(raw.target) ? Math.round(raw.target) : 3;
    return { type: "weekly", target: Math.min(7, Math.max(1, target)) };
  }
  return { ...DEFAULT_HABIT_SCHEDULE };
}

export function habitSchedule(habit: Pick<Habit, "schedule">): HabitSchedule {
  return normalizeHabitSchedule(habit.schedule);
}

/** Times per scheduled day. Older habits have no value and mean one. */
export function habitDailyTarget(habit: Pick<Habit, "dailyTarget">): number {
  const value = habit.dailyTarget;
  if (typeof value !== "number" || !Number.isFinite(value)) return 1;
  return Math.min(12, Math.max(1, Math.round(value)));
}

/** Progress for one local day. A completed older day counts as the full target. */
export function habitCountOn(
  habit: Pick<Habit, "dailyTarget" | "log" | "countLog">,
  date: string,
): number {
  const target = habitDailyTarget(habit);
  if (target <= 1) return habit.log.includes(date) ? 1 : 0;
  const stored = habit.countLog?.[date];
  if (typeof stored === "number" && Number.isFinite(stored)) {
    return Math.max(0, Math.min(target, Math.round(stored)));
  }
  return habit.log.includes(date) ? target : 0;
}

export function habitGroup(habit: Pick<Habit, "group" | "time">): "morning" | "afternoon" | "evening" {
  if (habit.group === "morning" || habit.group === "afternoon" || habit.group === "evening") {
    return habit.group;
  }
  if (habit.time && /^\d{2}:\d{2}$/.test(habit.time)) {
    const hour = Number(habit.time.slice(0, 2));
    if (hour < 12) return "morning";
    if (hour < 17) return "afternoon";
    return "evening";
  }
  return "morning";
}

export function habitIsFlexible(habit: Pick<Habit, "schedule">): boolean {
  return habitSchedule(habit).type === "weekly";
}

/** True only for a fixed day. A weekly target has no fixed day. */
export function habitIsScheduledOn(habit: Pick<Habit, "schedule">, date: string): boolean {
  const schedule = habitSchedule(habit);
  const day = fromKey(date).getDay();
  switch (schedule.type) {
    case "daily":
      return true;
    case "weekdays":
      return day >= 1 && day <= 5;
    case "selected":
      return (schedule.days ?? []).includes(day);
    case "weekly":
      return false;
  }
}

/**
 * A fixed habit can be checked on its scheduled days. An old log on a day that
 * is no longer scheduled stays editable, so changing a schedule never traps
 * history. A weekly target can be checked on any day.
 */
export function habitCanCheckInOn(habit: Pick<Habit, "schedule" | "log">, date: string): boolean {
  if (habitIsFlexible(habit)) return true;
  return habitIsScheduledOn(habit, date) || habit.log.includes(date);
}

export function weekdayOptions(weekStartsOn: 0 | 1): { value: number; label: string; full: string }[] {
  return weekDays(todayKey(), weekStartsOn).map((date) => {
    const value = fromKey(date).getDay();
    return {
      value,
      label: formatWeekday(date),
      full: new Intl.DateTimeFormat(undefined, { weekday: "long" }).format(fromKey(date)),
    };
  });
}

export function habitScheduleLabel(schedule: HabitSchedule, weekStartsOn: 0 | 1): string {
  const normalized = normalizeHabitSchedule(schedule);
  if (normalized.type === "daily") return "Every day";
  if (normalized.type === "weekdays") return "Weekdays";
  if (normalized.type === "weekly") {
    const target = normalized.target ?? 3;
    return target === 1 ? "Once a week" : `${target} times a week`;
  }

  const days = normalized.days ?? [];
  if (days.length === 0) return "Selected days";
  if (days.length === 7) return "Every day";
  if (days.length === 5 && [1, 2, 3, 4, 5].every((day) => days.includes(day))) return "Weekdays";
  if (days.length === 2 && days.includes(0) && days.includes(6)) return "Weekends";

  return weekdayOptions(weekStartsOn)
    .filter((option) => days.includes(option.value))
    .map((option) => option.label)
    .join(", ");
}

export function habitWeekProgress(
  habit: Pick<Habit, "schedule" | "log">,
  weekStartsOn: 0 | 1,
  week: string[] = weekDays(todayKey(), weekStartsOn),
): HabitWeekProgress {
  const schedule = habitSchedule(habit);
  const log = new Set(habit.log);

  if (schedule.type === "weekly") {
    const target = schedule.target ?? 3;
    const done = week.filter((day) => log.has(day)).length;
    return {
      done,
      target,
      percent: target ? Math.min(1, done / target) : 0,
      scheduledDays: [],
    };
  }

  const scheduledDays = week.filter((day) => habitIsScheduledOn(habit, day));
  const done = scheduledDays.filter((day) => log.has(day)).length;
  return {
    done,
    target: scheduledDays.length,
    percent: scheduledDays.length ? done / scheduledDays.length : 0,
    scheduledDays,
  };
}

/**
 * Fixed schedules count consecutive scheduled days. A weekly target counts
 * consecutive weeks that reached the target. Today never counts as a miss
 * before it ends, and unscheduled days are skipped.
 */
export function habitStreak(habit: Pick<Habit, "schedule" | "log">, weekStartsOn: 0 | 1): HabitStreak {
  const schedule = habitSchedule(habit);
  const log = new Set(habit.log);
  const today = todayKey();

  if (schedule.type === "weekly") {
    const target = schedule.target ?? 3;
    let cursor = startOfWeek(today, weekStartsOn);
    let count = 0;
    const currentDone = weekDays(cursor, weekStartsOn).filter((day) => log.has(day)).length;
    if (currentDone >= target) count += 1;
    cursor = addDays(cursor, -7);
    while (true) {
      const done = weekDays(cursor, weekStartsOn).filter((day) => log.has(day)).length;
      if (done < target) break;
      count += 1;
      cursor = addDays(cursor, -7);
    }
    return { count, unit: "week" };
  }

  let cursor = today;
  // Today is not a miss until it ends. Start with the last scheduled day.
  if (habitIsScheduledOn(habit, cursor) && !log.has(cursor)) cursor = addDays(cursor, -1);

  let count = 0;
  while (true) {
    if (!habitIsScheduledOn(habit, cursor)) {
      cursor = addDays(cursor, -1);
      continue;
    }
    if (!log.has(cursor)) break;
    count += 1;
    cursor = addDays(cursor, -1);
  }
  return { count, unit: "day" };
}
