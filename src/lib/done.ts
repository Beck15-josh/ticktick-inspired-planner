import type { AppState, MoodEntry, SceneryId } from "../types";
import {
  addDays,
  addMonths,
  diffDays,
  endOfMonth,
  formatLongDate,
  formatMonth,
  fromKey,
  isoDayKey,
  startOfMonth,
  startOfWeek,
  toKey,
  todayKey,
} from "./date";
import { habitEmoji } from "./entityIcons";

export const SCENERIES: { id: SceneryId; label: string; hint: string; premium: boolean }[] = [
  { id: "dusk", label: "Dusk peaks", hint: "Warm sunset mountains", premium: false },
  { id: "dawn", label: "Rose dawn", hint: "Soft lilac sunrise", premium: true },
  { id: "forest", label: "Pine mist", hint: "Cool green morning", premium: true },
  { id: "night", label: "Starry night", hint: "Deep blue moonlight", premium: true },
];

export function normalizeScenery(value: unknown): SceneryId {
  return value === "dusk" || value === "dawn" || value === "forest" || value === "night" ? value : "dusk";
}

export const MOOD_OPTIONS: { value: number; emoji: string; label: string }[] = [
  { value: 1, emoji: "😞", label: "Rough" },
  { value: 2, emoji: "😕", label: "Low" },
  { value: 3, emoji: "😐", label: "Okay" },
  { value: 4, emoji: "😊", label: "Good" },
  { value: 5, emoji: "🤩", label: "Great" },
];

export const ENERGY_OPTIONS: { value: number; label: string }[] = [
  { value: 1, label: "Empty" },
  { value: 2, label: "Low" },
  { value: 3, label: "Steady" },
  { value: 4, label: "High" },
  { value: 5, label: "Charged" },
];

export function moodOption(value: number) {
  return MOOD_OPTIONS.find((item) => item.value === value) ?? MOOD_OPTIONS[2];
}

export type DonePeriod = "day" | "week" | "month" | "year";

export const DONE_PERIODS: { id: DonePeriod; label: string }[] = [
  { id: "day", label: "Day" },
  { id: "week", label: "Week" },
  { id: "month", label: "Month" },
  { id: "year", label: "Year" },
];

export function shiftAnchor(anchor: string, period: DonePeriod, direction: number): string {
  if (period === "day") return addDays(anchor, direction);
  if (period === "week") return addDays(anchor, direction * 7);
  if (period === "month") return addMonths(anchor, direction);
  return addMonths(anchor, direction * 12);
}

function dayStartMs(key: string): number {
  const date = fromKey(key);
  date.setHours(0, 0, 0, 0);
  return date.getTime();
}

function weekRangeLabel(startKey: string, endKey: string): string {
  const start = fromKey(startKey);
  const end = fromKey(endKey);
  const longMonth = new Intl.DateTimeFormat(undefined, { month: "long" });
  const shortMonth = new Intl.DateTimeFormat(undefined, { month: "short" });
  if (start.getFullYear() === end.getFullYear() && start.getMonth() === end.getMonth()) {
    return `${longMonth.format(start)} ${start.getDate()}–${end.getDate()}`;
  }
  if (start.getFullYear() === end.getFullYear()) {
    return `${shortMonth.format(start)} ${start.getDate()} – ${shortMonth.format(end)} ${end.getDate()}`;
  }
  return `${shortMonth.format(start)} ${start.getDate()}, ${start.getFullYear()} – ${shortMonth.format(end)} ${end.getDate()}, ${end.getFullYear()}`;
}

interface RawRange {
  startKey: string;
  endKey: string;
  startMs: number;
  endMs: number;
  label: string;
  days: number;
}

function rawRange(period: DonePeriod, anchor: string, weekStartsOn: 0 | 1): RawRange {
  if (period === "day") {
    return {
      startKey: anchor,
      endKey: anchor,
      startMs: dayStartMs(anchor),
      endMs: dayStartMs(addDays(anchor, 1)),
      label: formatLongDate(anchor),
      days: 1,
    };
  }
  if (period === "week") {
    const startKey = startOfWeek(anchor, weekStartsOn);
    const endKey = addDays(startKey, 6);
    return {
      startKey,
      endKey,
      startMs: dayStartMs(startKey),
      endMs: dayStartMs(addDays(endKey, 1)),
      label: weekRangeLabel(startKey, endKey),
      days: 7,
    };
  }
  if (period === "month") {
    const startKey = startOfMonth(anchor);
    const endKey = endOfMonth(anchor);
    return {
      startKey,
      endKey,
      startMs: dayStartMs(startKey),
      endMs: dayStartMs(addDays(endKey, 1)),
      label: formatMonth(anchor),
      days: diffDays(startKey, endKey) + 1,
    };
  }
  const year = Number(anchor.slice(0, 4));
  const startKey = `${year}-01-01`;
  const endKey = `${year}-12-31`;
  return {
    startKey,
    endKey,
    startMs: dayStartMs(startKey),
    endMs: dayStartMs(addDays(endKey, 1)),
    label: String(year),
    days: diffDays(startKey, endKey) + 1,
  };
}

export interface PeriodRange extends RawRange {
  period: DonePeriod;
  anchor: string;
  isCurrent: boolean;
  previousStartKey: string;
  previousEndKey: string;
  previousLabel: string;
  previousStartMs: number;
  previousEndMs: number;
}

export function periodRange(period: DonePeriod, anchor: string, weekStartsOn: 0 | 1): PeriodRange {
  const today = todayKey();
  const current = rawRange(period, anchor, weekStartsOn);
  const previous = rawRange(period, shiftAnchor(anchor, period, -1), weekStartsOn);
  return {
    ...current,
    period,
    anchor,
    isCurrent: today >= current.startKey && today <= current.endKey,
    previousStartKey: previous.startKey,
    previousEndKey: previous.endKey,
    previousLabel: previous.label,
    previousStartMs: previous.startMs,
    previousEndMs: previous.endMs,
  };
}

export interface CompletionItem {
  id: string;
  taskId: string;
  title: string;
  listId: string;
  at: string;
  ms: number;
  dateKey: string;
  tasks: number;
  subtasks: number;
  important: boolean;
  liked: boolean;
}

/** Completion records in a range, with old backups counted once per task and day. */
export function completionItems(state: AppState, range: RawRange): CompletionItem[] {
  const taskMap = new Map(state.tasks.map((task) => [task.id, task]));
  const seen = new Set<string>();
  const items: CompletionItem[] = [];

  const add = (
    id: string,
    taskId: string,
    title: string,
    listId: string,
    at: string,
    subtasks: number,
    important: boolean,
    liked: boolean,
  ) => {
    const date = new Date(at);
    if (Number.isNaN(date.getTime())) return;
    const ms = date.getTime();
    if (ms < range.startMs || ms >= range.endMs) return;
    const dateKey = toKey(date);
    const key = `${taskId || id}|${dateKey}`;
    if (seen.has(key)) return;
    seen.add(key);
    items.push({
      id,
      taskId,
      title,
      listId,
      at,
      ms,
      dateKey,
      tasks: 1,
      subtasks,
      important,
      liked,
    });
  };

  // Newest records come first in the store, so duplicates keep the latest one.
  state.completions.forEach((entry) => {
    const task = taskMap.get(entry.taskId);
    const subtasks = task ? task.subtasks.filter((sub) => sub.done).length : 0;
    add(
      entry.id,
      entry.taskId,
      entry.title || task?.title || "Completed task",
      entry.listId || task?.listId || "",
      entry.at,
      subtasks,
      Boolean(task?.important),
      Boolean(task?.liked),
    );
  });

  // Older backups can hold a finished task without a completion record.
  state.tasks.forEach((task) => {
    if (task.status !== "done" || !task.completedAt) return;
    add(
      `fallback-${task.id}`,
      task.id,
      task.title,
      task.listId,
      task.completedAt,
      task.subtasks.filter((sub) => sub.done).length,
      Boolean(task.important),
      Boolean(task.liked),
    );
  });

  return items.sort((a, b) => b.ms - a.ms);
}

export interface ChartBucket {
  key: string;
  label: string;
  tasks: number;
  subtasks: number;
  total: number;
}

function shortWeekday(key: string): string {
  return new Intl.DateTimeFormat(undefined, { weekday: "short" }).format(fromKey(key));
}

function monthShort(index: number): string {
  return new Intl.DateTimeFormat(undefined, { month: "short" }).format(new Date(2024, index, 1));
}

export function buildBuckets(
  range: PeriodRange,
  items: CompletionItem[],
): ChartBucket[] {
  let buckets: ChartBucket[] = [];

  if (range.period === "day") {
    const labels = ["12a", "4a", "8a", "12p", "4p", "8p"];
    buckets = labels.map((label, index) => ({ key: String(index), label, tasks: 0, subtasks: 0, total: 0 }));
    items.forEach((item) => {
      const hour = new Date(item.ms).getHours();
      const bucket = buckets[Math.min(5, Math.floor(hour / 4))];
      bucket.tasks += item.tasks;
      bucket.subtasks += item.subtasks;
    });
  } else if (range.period === "week") {
    buckets = Array.from({ length: 7 }, (_, index) => {
      const key = addDays(range.startKey, index);
      return { key, label: shortWeekday(key), tasks: 0, subtasks: 0, total: 0 };
    });
    items.forEach((item) => {
      const index = diffDays(range.startKey, item.dateKey);
      const bucket = buckets[Math.max(0, Math.min(6, index))];
      bucket.tasks += item.tasks;
      bucket.subtasks += item.subtasks;
    });
  } else if (range.period === "month") {
    const count = Math.ceil(range.days / 7);
    buckets = Array.from({ length: count }, (_, index) => {
      const startDay = index * 7 + 1;
      const endDay = index === count - 1 ? range.days : Math.min(range.days, startDay + 6);
      return { key: String(index), label: `${startDay}–${endDay}`, tasks: 0, subtasks: 0, total: 0 };
    });
    items.forEach((item) => {
      const day = fromKey(item.dateKey).getDate();
      const bucket = buckets[Math.min(count - 1, Math.floor((day - 1) / 7))];
      bucket.tasks += item.tasks;
      bucket.subtasks += item.subtasks;
    });
  } else {
    buckets = Array.from({ length: 12 }, (_, index) => ({
      key: String(index),
      label: monthShort(index),
      tasks: 0,
      subtasks: 0,
      total: 0,
    }));
    items.forEach((item) => {
      const month = fromKey(item.dateKey).getMonth();
      const bucket = buckets[Math.max(0, Math.min(11, month))];
      bucket.tasks += item.tasks;
      bucket.subtasks += item.subtasks;
    });
  }

  buckets.forEach((bucket) => {
    bucket.total = bucket.tasks + bucket.subtasks;
  });
  return buckets;
}

export interface GoalTotal {
  listId: string;
  name: string;
  color: string;
  count: number;
}

export function goalTotals(state: AppState, items: CompletionItem[]): GoalTotal[] {
  const listMap = new Map(state.lists.map((list) => [list.id, list]));
  const totals = new Map<string, GoalTotal>();
  items.forEach((item) => {
    const list = listMap.get(item.listId);
    const key = item.listId || "none";
    const existing = totals.get(key);
    if (existing) existing.count += item.tasks;
    else {
      totals.set(key, {
        listId: key,
        name: list?.name ?? "No goal",
        color: list?.color ?? "#8e8e93",
        count: item.tasks,
      });
    }
  });
  return [...totals.values()].sort((a, b) => b.count - a.count || a.name.localeCompare(b.name));
}

export interface MostProductive {
  label: string;
  count: number;
  empty: boolean;
}

export function mostProductive(range: PeriodRange, items: CompletionItem[], _buckets: ChartBucket[]): MostProductive {
  if (items.length === 0) return { label: "—", count: 0, empty: true };

  const counts = new Map<number, number>();
  items.forEach((item) => {
    let index = 0;
    const date = new Date(item.ms);
    if (range.period === "day") index = Math.min(5, Math.floor(date.getHours() / 4));
    else if (range.period === "week") index = Math.max(0, Math.min(6, diffDays(range.startKey, item.dateKey)));
    else if (range.period === "month") {
      const day = fromKey(item.dateKey).getDate();
      index = Math.floor((day - 1) / 7);
    } else index = date.getMonth();
    counts.set(index, (counts.get(index) ?? 0) + 1);
  });
  let bestIndex = 0;
  let bestCount = -1;
  counts.forEach((count, index) => {
    if (count > bestCount) {
      bestCount = count;
      bestIndex = index;
    }
  });

  if (range.period === "day") {
    const blocks = ["Night", "Early morning", "Morning", "Afternoon", "Evening", "Night"];
    return { label: blocks[bestIndex] ?? "Day", count: bestCount, empty: false };
  }
  if (range.period === "week") {
    const key = addDays(range.startKey, bestIndex);
    return {
      label: new Intl.DateTimeFormat(undefined, { weekday: "long" }).format(fromKey(key)),
      count: bestCount,
      empty: false,
    };
  }
  if (range.period === "month") {
    const startDay = bestIndex * 7 + 1;
    const startKey = addDays(range.startKey, startDay - 1);
    const endDay = Math.min(range.days, startDay + 6);
    const endKey = addDays(range.startKey, endDay - 1);
    return {
      label: weekRangeLabel(startKey, endKey).replace(/, \d{4}/g, ""),
      count: bestCount,
      empty: false,
    };
  }
  return {
    label: new Intl.DateTimeFormat(undefined, { month: "long" }).format(new Date(2024, bestIndex, 1)),
    count: bestCount,
    empty: false,
  };
}

export function percentChange(current: number, previous: number): number {
  if (previous === 0) return current > 0 ? 100 : 0;
  return Math.round(((current - previous) / previous) * 100);
}

export function averagePerDay(range: PeriodRange, items: CompletionItem[], today = todayKey()): number {
  let days = range.days;
  if (range.isCurrent && today >= range.startKey && today <= range.endKey) {
    days = Math.max(1, diffDays(range.startKey, today) + 1);
  }
  return items.length ? items.length / Math.max(1, days) : 0;
}

export function countInPrevious(state: AppState, range: PeriodRange): number {
  return completionItems(state, {
    startKey: range.previousStartKey,
    endKey: range.previousEndKey,
    startMs: range.previousStartMs,
    endMs: range.previousEndMs,
    label: range.previousLabel,
    days: Math.max(1, diffDays(range.previousStartKey, range.previousEndKey) + 1),
  }).length;
}

export interface TimeBucket {
  id: "morning" | "afternoon" | "evening" | "night";
  label: string;
  count: number;
  percent: number;
}

export interface HeatCell {
  date: string;
  count: number;
  level: number;
}

export interface AdvancedInsights {
  bestTime: TimeBucket | null;
  timeBuckets: TimeBucket[];
  focusMinutes: number;
  focusSessions: number;
  heatmap: HeatCell[];
  heatmapTotal: number;
  moodEntries: number;
  averageMood: number | null;
  averageEnergy: number | null;
  highMoodPace: number | null;
  lowMoodPace: number | null;
  insights: string[];
  topGoals: GoalTotal[];
}

export function completionTotalsByDay(state: AppState): Map<string, number> {
  const counts = new Map<string, number>();
  const seen = new Set<string>();
  state.completions.forEach((entry) => {
    const key = isoDayKey(entry.at);
    if (!key) return;
    const unique = `${entry.taskId || entry.id}|${key}`;
    if (seen.has(unique)) return;
    seen.add(unique);
    counts.set(key, (counts.get(key) ?? 0) + 1);
  });
  state.tasks.forEach((task) => {
    if (task.status !== "done") return;
    const key = isoDayKey(task.completedAt);
    if (!key) return;
    const unique = `${task.id}|${key}`;
    if (seen.has(unique)) return;
    seen.add(unique);
    counts.set(key, (counts.get(key) ?? 0) + 1);
  });
  return counts;
}

export function buildAdvancedInsights(
  state: AppState,
  range: PeriodRange,
  items: CompletionItem[],
  previousCount: number,
  goals: GoalTotal[],
  today = todayKey(),
): AdvancedInsights {
  const timeBuckets: TimeBucket[] = [
    { id: "morning", label: "Morning", count: 0, percent: 0 },
    { id: "afternoon", label: "Afternoon", count: 0, percent: 0 },
    { id: "evening", label: "Evening", count: 0, percent: 0 },
    { id: "night", label: "Night", count: 0, percent: 0 },
  ];
  items.forEach((item) => {
    const hour = new Date(item.ms).getHours();
    const id = hour >= 5 && hour < 12 ? "morning" : hour >= 12 && hour < 17 ? "afternoon" : hour >= 17 && hour < 22 ? "evening" : "night";
    const bucket = timeBuckets.find((entry) => entry.id === id)!;
    bucket.count += 1;
  });
  timeBuckets.forEach((bucket) => {
    bucket.percent = items.length ? Math.round((bucket.count / items.length) * 100) : 0;
  });
  const bestTime = items.length
    ? [...timeBuckets].sort((a, b) => b.count - a.count)[0]
    : null;

  // A 12-week consistency grid ending today.
  const gridStart = startOfWeek(addDays(today, -83), state.settings.weekStartsOn);
  const dayCounts = new Map<string, number>();
  state.completions.forEach((entry) => {
    const key = isoDayKey(entry.at);
    if (key) dayCounts.set(key, (dayCounts.get(key) ?? 0) + 1);
  });
  const cells = Array.from({ length: 84 }, (_, index) => {
    const date = addDays(gridStart, index);
    return { date, count: dayCounts.get(date) ?? 0, level: 0 };
  });
  const maxDay = Math.max(1, ...cells.map((cell) => cell.count));
  cells.forEach((cell) => {
    if (cell.count > 0) cell.level = Math.min(4, Math.max(1, Math.ceil((cell.count / maxDay) * 4)));
  });
  const heatmapTotal = cells.reduce((total, cell) => total + cell.count, 0);

  const sessions = state.sessions.filter((session) => {
    const ms = new Date(session.endedAt).getTime();
    return !Number.isNaN(ms) && ms >= range.startMs && ms < range.endMs;
  });
  const focusMinutes = sessions.reduce((total, session) => total + session.minutes, 0);

  const moodsInRange = state.moods.filter((entry) => entry.date >= range.startKey && entry.date <= range.endKey);
  const averageMood = moodsInRange.length
    ? moodsInRange.reduce((total, entry) => total + entry.mood, 0) / moodsInRange.length
    : null;
  const averageEnergy = moodsInRange.length
    ? moodsInRange.reduce((total, entry) => total + entry.energy, 0) / moodsInRange.length
    : null;

  const completionsByDay = completionTotalsByDay(state);
  const high = moodsInRange.filter((entry) => entry.mood >= 4 && completionsByDay.has(entry.date));
  const low = moodsInRange.filter((entry) => entry.mood <= 2 && completionsByDay.has(entry.date));
  const average = (values: number[]) => (values.length ? values.reduce((a, b) => a + b, 0) / values.length : null);
  const highMoodPace = average(high.map((entry) => completionsByDay.get(entry.date) ?? 0));
  const lowMoodPace = average(low.map((entry) => completionsByDay.get(entry.date) ?? 0));

  const insights: string[] = [];
  if (bestTime) {
    insights.push(
      `${bestTime.label} is your strongest time. ${bestTime.percent}% of your completed work happens then.`,
    );
  }
  if (goals[0]) {
    insights.push(`${goals[0].name} is your most active goal in this period.`);
  }
  if (highMoodPace !== null && lowMoodPace !== null) {
    const diff = highMoodPace - lowMoodPace;
    if (Math.abs(diff) >= 0.4) {
      insights.push(
        diff > 0
          ? `You finish ${diff.toFixed(1)} more tasks per day on higher-mood days.`
          : `You finish ${Math.abs(diff).toFixed(1)} fewer tasks per day on higher-mood days.`,
      );
    } else {
      insights.push("Your task pace stays steady across high and low mood days.");
    }
  } else if (moodsInRange.length === 0) {
    insights.push("Log a mood in Habits to see how your energy and task pace connect.");
  }
  if (focusMinutes > 0) {
    insights.push(`You focused for ${focusMinutes} minutes across ${sessions.length} session${sessions.length === 1 ? "" : "s"}.`);
  }
  if (previousCount > 0 || items.length > 0) {
    const change = percentChange(items.length, previousCount);
    if (change > 0) insights.push(`Completions are up ${change}% from the previous period.`);
    else if (change < 0) insights.push(`Completions are down ${Math.abs(change)}% from the previous period.`);
  }
  if (insights.length === 0) {
    insights.push("Complete a few tasks to unlock personal insights for this period.");
  }

  return {
    bestTime,
    timeBuckets,
    focusMinutes,
    focusSessions: sessions.length,
    heatmap: cells,
    heatmapTotal,
    moodEntries: moodsInRange.length,
    averageMood,
    averageEnergy,
    highMoodPace,
    lowMoodPace,
    insights: insights.slice(0, 4),
    topGoals: goals,
  };
}

export interface YearReviewData {
  year: string;
  completed: number;
  subtasks: number;
  activeDays: number;
  topGoal: GoalTotal | null;
  busiestDay: { date: string; label: string; count: number } | null;
  bestMonth: { label: string; count: number } | null;
  habitsCheckins: number;
  bestHabit: { name: string; emoji: string; count: number } | null;
  focusMinutes: number;
  focusSessions: number;
  averageMood: number | null;
  topMood: { emoji: string; label: string } | null;
}

export function buildYearReview(state: AppState, year: string): YearReviewData {
  const range = periodRange("year", `${year}-07-01`, state.settings.weekStartsOn);
  const items = completionItems(state, range);
  const activeDays = new Set(items.map((item) => item.dateKey)).size;
  const goals = goalTotals(state, items);

  const days = new Map<string, number>();
  const months = new Map<number, number>();
  items.forEach((item) => {
    days.set(item.dateKey, (days.get(item.dateKey) ?? 0) + 1);
    const month = fromKey(item.dateKey).getMonth();
    months.set(month, (months.get(month) ?? 0) + 1);
  });

  let busiestDay: { date: string; label: string; count: number } | null = null;
  days.forEach((count, date) => {
    if (!busiestDay || count > busiestDay.count) {
      busiestDay = {
        date,
        label: new Intl.DateTimeFormat(undefined, { weekday: "long", month: "short", day: "numeric" }).format(fromKey(date)),
        count,
      };
    }
  });

  let bestMonth: { label: string; count: number } | null = null;
  months.forEach((count, month) => {
    if (!bestMonth || count > bestMonth.count) {
      bestMonth = {
        label: new Intl.DateTimeFormat(undefined, { month: "long" }).format(new Date(2024, month, 1)),
        count,
      };
    }
  });

  let habitsCheckins = 0;
  let bestHabit: YearReviewData["bestHabit"] = null;
  state.habits.forEach((habit) => {
    const count = habit.log.filter((date) => date.startsWith(`${year}-`)).length;
    habitsCheckins += count;
    if (count > 0 && (!bestHabit || count > bestHabit.count)) {
      bestHabit = { name: habit.name, emoji: habitEmoji(habit), count };
    }
  });

  const sessions = state.sessions.filter((session) => isoDayKey(session.endedAt).startsWith(`${year}-`));
  const focusMinutes = sessions.reduce((total, session) => total + session.minutes, 0);
  const moods = state.moods.filter((entry) => entry.date.startsWith(`${year}-`));
  const averageMood = moods.length
    ? moods.reduce((total, entry) => total + entry.mood, 0) / moods.length
    : null;
  const topMood = averageMood !== null ? moodOption(Math.round(averageMood)) : null;

  return {
    year,
    completed: items.length,
    subtasks: items.reduce((total, item) => total + item.subtasks, 0),
    activeDays,
    topGoal: goals[0] ?? null,
    busiestDay,
    bestMonth,
    habitsCheckins,
    bestHabit,
    focusMinutes,
    focusSessions: sessions.length,
    averageMood,
    topMood,
  };
}

/** A friendly label for a habit's time-of-day reminder. */
export function habitTimeIcon(time: string | null | undefined): "sunrise" | "sun" | "moon" {
  if (!time) return "sunrise";
  const hour = Number(time.slice(0, 2));
  if (hour < 12) return "sunrise";
  if (hour < 17) return "sun";
  return "moon";
}

/** Current mood entry for a date. */
export function moodForDate(moods: MoodEntry[], date: string): MoodEntry | undefined {
  return moods.find((entry) => entry.date === date);
}

