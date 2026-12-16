import type { AppState, Habit, Task } from "../types";
import { addDays, isoDayKey, isoDaysAgo, todayKey, weekDays } from "../lib/date";
import { habitIsScheduledOn, habitSchedule } from "../lib/habits";
import { compareByTime } from "../lib/recurrence";

export function activeTasks(tasks: Task[]): Task[] {
  return tasks.filter((task) => task.status !== "done");
}

export type TaskSort = "due" | "priority" | "recent";

export const TASK_SORTS: { id: TaskSort; label: string }[] = [
  { id: "due", label: "Due date" },
  { id: "priority", label: "Priority" },
  { id: "recent", label: "Recently added" },
];

export function sortTasks(tasks: Task[]): Task[] {
  return [...tasks].sort((a, b) => {
    if (a.status === "done" && b.status !== "done") return 1;
    if (b.status === "done" && a.status !== "done") return -1;
    if (a.dueDate && b.dueDate && a.dueDate !== b.dueDate) return a.dueDate.localeCompare(b.dueDate);
    if (a.dueDate && !b.dueDate) return -1;
    if (!a.dueDate && b.dueDate) return 1;
    const priorityRank = { high: 0, medium: 1, low: 2, none: 3 };
    if (a.status !== "done" && b.status !== "done") {
      const diff = priorityRank[a.priority] - priorityRank[b.priority];
      if (diff !== 0) return diff;
    }
    return a.createdAt.localeCompare(b.createdAt);
  });
}

export function sortTasksBy(tasks: Task[], sort: TaskSort): Task[] {
  if (sort === "recent") {
    return [...tasks].sort((a, b) => {
      if (a.status === "done" && b.status !== "done") return 1;
      if (b.status === "done" && a.status !== "done") return -1;
      return b.createdAt.localeCompare(a.createdAt);
    });
  }
  if (sort === "priority") {
    return sortTasks(tasks).sort((a, b) => {
      if (a.status === "done" && b.status !== "done") return 1;
      if (b.status === "done" && a.status !== "done") return -1;
      if (a.status === "done" || b.status === "done") return 0;
      const rank = { high: 0, medium: 1, low: 2, none: 3 };
      return rank[a.priority] - rank[b.priority];
    });
  }
  return sortTasks(tasks);
}

/**
 * True when an open task should also appear in Today before its due date.
 * The due date stays the same; only the visibility in Today changes.
 */
export function showsDailyUntilDue(task: Task, today = todayKey()): boolean {
  return (
    task.showDailyUntilDue === true &&
    task.status !== "done" &&
    task.dueDate !== null &&
    task.dueDate > today
  );
}

/** True when a task appears on a calendar day only as an early daily-until-due preview. */
export function isDailyPreview(task: Task, date: string, today = todayKey()): boolean {
  return showsDailyUntilDue(task, today) && date >= today && date < (task.dueDate ?? "");
}

/**
 * Group tasks for calendar dates. An active daily-until-due task appears on each
 * day from today to the day before its real due date. The same task record is
 * reused, so its due date never changes and no duplicate task is created.
 */
export function calendarTaskMap(tasks: Task[], dates: string[], today = todayKey()): Map<string, Task[]> {
  const wanted = new Set(dates.filter(Boolean));
  const map = new Map<string, Task[]>();
  const add = (date: string, task: Task) => {
    const bucket = map.get(date);
    if (bucket) bucket.push(task);
    else map.set(date, [task]);
  };
  for (const task of tasks) {
    const dueDate = task.dueDate;
    if (!dueDate) continue;
    if (wanted.has(dueDate)) add(dueDate, task);
    if (showsDailyUntilDue(task, today)) {
      for (const date of wanted) {
        if (date >= today && date < dueDate) add(date, task);
      }
    }
  }
  for (const bucket of map.values()) bucket.sort(compareByTime);
  return map;
}

/** A daily-until-due task completed today, before its due date. */
export function completedDailyUntilDueToday(task: Task, today = todayKey()): boolean {
  return (
    task.showDailyUntilDue === true &&
    task.status === "done" &&
    task.dueDate !== null &&
    task.dueDate > today &&
    isoDayKey(task.completedAt) === today
  );
}

export interface TodayOverview {
  /** Every task due today, open or done. */
  dueToday: Task[];
  /** Open tasks due today. */
  openDueToday: Task[];
  /** Tasks due today that are already done. */
  doneDueToday: number;
  /** Open tasks with a future due date that show in Today every day. */
  early: Task[];
  /** Daily-until-due tasks completed today, before their due date. */
  doneEarlyToday: number;
  /** Unfinished tasks past their due date. */
  overdue: Task[];
  /** Tasks completed today, counted once per task. */
  completedToday: number;
  /** Today's scheduled work: due-today tasks plus active or early-completed daily tasks. */
  total: number;
  done: number;
  left: number;
  progress: number;
}

/** One shared count for the Today page, its nav badge, and the daily pulse. */
export function todayOverview(state: AppState, today = todayKey()): TodayOverview {
  const dueToday: Task[] = [];
  const openDueToday: Task[] = [];
  const early: Task[] = [];
  const overdue: Task[] = [];
  let doneEarlyToday = 0;
  for (const task of state.tasks) {
    const open = task.status !== "done";
    if (open && task.dueDate !== null && task.dueDate < today) overdue.push(task);
    if (task.dueDate === today) {
      dueToday.push(task);
      if (open) openDueToday.push(task);
    } else if (task.showDailyUntilDue === true) {
      if (showsDailyUntilDue(task, today)) early.push(task);
      else if (completedDailyUntilDueToday(task, today)) doneEarlyToday += 1;
    }
  }
  const doneDueToday = dueToday.length - openDueToday.length;
  const total = dueToday.length + early.length + doneEarlyToday;
  const done = doneDueToday + doneEarlyToday;
  return {
    dueToday,
    openDueToday,
    doneDueToday,
    early,
    doneEarlyToday,
    overdue: sortTasks(overdue),
    completedToday: completedToday(state, today),
    total,
    done,
    left: openDueToday.length + early.length,
    progress: total ? Math.round((done / total) * 100) : 0,
  };
}

export function todayTasks(state: AppState, today = todayKey()): Task[] {
  const overview = todayOverview(state, today);
  return sortTasks([...overview.openDueToday, ...overview.early]);
}

export function overdueTasks(state: AppState, today = todayKey()): Task[] {
  return sortTasks(
    state.tasks.filter((task) => task.status !== "done" && task.dueDate !== null && task.dueDate < today),
  );
}

export function upcomingTasks(state: AppState): Task[] {
  const today = todayKey();
  return sortTasks(
    state.tasks.filter((task) => task.status !== "done" && task.dueDate !== null && task.dueDate > today),
  );
}

export function completedToday(state: AppState, today = todayKey()): number {
  const completed = new Set<string>();
  for (const entry of state.completions) {
    if (typeof entry.at === "string" && isoDayKey(entry.at) === today) {
      completed.add(entry.taskId || entry.id);
    }
  }
  // Older backups can have a finished task without a completion record.
  for (const task of state.tasks) {
    if (task.status === "done" && isoDayKey(task.completedAt) === today) {
      completed.add(task.id);
    }
  }
  return completed.size;
}

export function focusMinutesToday(state: AppState): number {
  const today = todayKey();
  return state.sessions
    .filter((session) => isoDayKey(session.endedAt) === today)
    .reduce((total, session) => total + session.minutes, 0);
}

export function habitWeek(
  habit: Pick<Habit, "schedule" | "log">,
  weekStartsOn: 0 | 1,
): { date: string; done: boolean; isToday: boolean; scheduled: boolean }[] {
  const today = todayKey();
  return weekDays(today, weekStartsOn).map((date) => ({
    date,
    done: habit.log.includes(date),
    isToday: date === today,
    scheduled: habitIsScheduledOn(habit, date),
  }));
}

/**
 * Today's fixed habits are the denominator. Weekly-target habits are flexible:
 * they can be checked any day, but they do not make a rest day look missed.
 */
export function habitDoneToday(
  state: AppState,
  date = todayKey(),
): { done: number; total: number; flexibleDone: number; flexibleTotal: number } {
  let done = 0;
  let total = 0;
  let flexibleDone = 0;
  let flexibleTotal = 0;
  for (const habit of state.habits) {
    if (habitSchedule(habit).type === "weekly") {
      flexibleTotal += 1;
      if (habit.log.includes(date)) flexibleDone += 1;
    } else if (habitIsScheduledOn(habit, date)) {
      total += 1;
      if (habit.log.includes(date)) done += 1;
    }
  }
  return { done, total, flexibleDone, flexibleTotal };
}

export function listTasks(tasks: Task[], listId: string): Task[] {
  return sortTasks(tasks.filter((task) => task.listId === listId));
}

export function listProgress(tasks: Task[], listId: string): { done: number; total: number } {
  const scoped = tasks.filter((task) => task.listId === listId);
  const done = scoped.filter((task) => task.status === "done").length;
  return { done, total: scoped.length };
}

export function recurringDueSoon(state: AppState): Task[] {
  const today = todayKey();
  return sortTasks(
    state.tasks.filter(
      (task) => task.repeat && task.status !== "done" && task.dueDate !== null && task.dueDate <= addDays(today, 7),
    ),
  );
}

export function recentCompletions(state: AppState, days = 7): AppState["completions"] {
  const window = new Set(isoDaysAgo(days));
  return state.completions.filter((entry) => window.has(isoDayKey(entry.at)));
}
