import type { AppState, Habit, Task } from "../types";
import { addDays, isoDaysAgo, todayKey, weekDays } from "../lib/date";
import { habitIsScheduledOn, habitSchedule } from "../lib/habits";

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

/** A daily-until-due task completed today, before its due date. */
export function completedDailyUntilDueToday(task: Task, today = todayKey()): boolean {
  return (
    task.showDailyUntilDue === true &&
    task.status === "done" &&
    task.dueDate !== null &&
    task.dueDate > today &&
    (task.completedAt ?? "").slice(0, 10) === today
  );
}

export interface TodayOverview {
  /** Every task due today, open or done. */
  dueToday: Task[];
  openDueToday: Task[];
  /** Open tasks with a future due date that show in Today every day. */
  early: Task[];
  /** Daily-until-due tasks completed today, before their due date. */
  doneEarlyToday: number;
  total: number;
  done: number;
  left: number;
  progress: number;
}

/** One shared count for the Today page, its nav badge, and the daily pulse. */
export function todayOverview(state: AppState, today = todayKey()): TodayOverview {
  const dueToday: Task[] = [];
  const early: Task[] = [];
  let doneEarlyToday = 0;
  for (const task of state.tasks) {
    if (task.dueDate === today) {
      dueToday.push(task);
    } else if (task.showDailyUntilDue === true) {
      if (showsDailyUntilDue(task, today)) early.push(task);
      else if (completedDailyUntilDueToday(task, today)) doneEarlyToday += 1;
    }
  }
  const openDueToday = dueToday.filter((task) => task.status !== "done");
  const doneDueToday = dueToday.length - openDueToday.length;
  const total = dueToday.length + early.length + doneEarlyToday;
  const done = doneDueToday + doneEarlyToday;
  return {
    dueToday,
    openDueToday,
    early,
    doneEarlyToday,
    total,
    done,
    left: openDueToday.length + early.length,
    progress: total ? Math.round((done / total) * 100) : 0,
  };
}

export function todayTasks(state: AppState): Task[] {
  const today = todayKey();
  return sortTasks(
    state.tasks.filter(
      (task) => task.status !== "done" && (task.dueDate === today || showsDailyUntilDue(task, today)),
    ),
  );
}

export function overdueTasks(state: AppState): Task[] {
  const today = todayKey();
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

export function completedToday(state: AppState): number {
  const today = todayKey();
  return state.completions.filter((entry) => entry.at.slice(0, 10) === today).length;
}

export function focusMinutesToday(state: AppState): number {
  const today = todayKey();
  return state.sessions
    .filter((session) => session.endedAt.slice(0, 10) === today)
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
  return state.completions.filter((entry) => window.has(entry.at.slice(0, 10)));
}
