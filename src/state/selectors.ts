import type { AppState, Task } from "../types";
import { addDays, isoDaysAgo, todayKey, weekDays } from "../lib/date";
import { tasksDueToday } from "../state/reducer";

export function activeTasks(tasks: Task[]): Task[] {
  return tasks.filter((task) => task.status !== "done");
}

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

export function todayTasks(state: AppState): Task[] {
  return sortTasks(tasksDueToday(state).filter((task) => task.status !== "done"));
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

export function habitStreak(log: string[]): number {
  const set = new Set(log);
  let streak = 0;
  let cursor = todayKey();
  if (!set.has(cursor)) cursor = addDays(cursor, -1);
  while (set.has(cursor)) {
    streak += 1;
    cursor = addDays(cursor, -1);
  }
  return streak;
}

export function habitWeek(habitLog: string[], weekStartsOn: 0 | 1): { date: string; done: boolean; isToday: boolean }[] {
  const today = todayKey();
  return weekDays(today, weekStartsOn).map((date) => ({
    date,
    done: habitLog.includes(date),
    isToday: date === today,
  }));
}

export function habitDoneToday(state: AppState, date = todayKey()): { done: number; total: number } {
  const total = state.habits.length;
  const done = state.habits.filter((habit) => habit.log.includes(date)).length;
  return { done, total };
}

export function listTasks(tasks: Task[], listId: string): Task[] {
  return sortTasks(tasks.filter((task) => task.listId === listId));
}

export function tagTasks(tasks: Task[], tag: string): Task[] {
  return sortTasks(tasks.filter((task) => task.tags.includes(tag)));
}

export function tagCounts(state: AppState): { tag: string; count: number }[] {
  const counts = new Map<string, number>();
  state.tasks.forEach((task) => {
    if (task.status === "done") return;
    task.tags.forEach((tag) => counts.set(tag, (counts.get(tag) ?? 0) + 1));
  });
  return [...counts.entries()]
    .map(([tag, count]) => ({ tag, count }))
    .sort((a, b) => b.count - a.count || a.tag.localeCompare(b.tag));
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
