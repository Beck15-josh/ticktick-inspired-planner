import type { AppState, FocusSession, Habit, ImportantEvent, Task, TaskList } from "../types";
import { DEFAULT_SETTINGS } from "./seed";
import { normalizeAccent } from "../lib/accent";
import { normalizeHabitSchedule } from "../lib/habits";

const STORAGE_KEY = "tempo.state.v1";

/**
 * Storage boundary for the app.
 *
 * Today the planner runs entirely on-device with LocalStorage so it works
 * offline and on Safari. When a Cloudflare Worker + D1 backend is added, a
 * second implementation of AppRepository can be selected here without touching
 * any UI code. See cloudflare/README.md for the planned schema.
 */
export interface AppRepository {
  load(): AppState | null;
  save(state: AppState): void;
  clear(): void;
}

function isObject(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null;
}

function pickList(value: unknown): TaskList[] {
  if (!Array.isArray(value)) return [];
  return value.filter(
    (item): item is TaskList =>
      isObject(item) &&
      typeof item.id === "string" &&
      typeof item.name === "string" &&
      typeof item.color === "string",
  ).map((item) => ({ ...item, emoji: item.emoji || "📋", createdAt: item.createdAt || new Date().toISOString() }));
}

function pickTasks(value: unknown): Task[] {
  if (!Array.isArray(value)) return [];
  return value.filter(
    (item): item is Task =>
      isObject(item) &&
      typeof item.id === "string" &&
      typeof item.title === "string" &&
      typeof item.listId === "string",
  ).map((item) => ({
    ...item,
    notes: item.notes ?? "",
    tags: Array.isArray(item.tags) ? item.tags.filter((t): t is string => typeof t === "string") : [],
    subtasks: Array.isArray(item.subtasks) ? item.subtasks : [],
    status: item.status === "done" || item.status === "doing" ? item.status : "todo",
    priority: item.priority ?? "none",
    kind: item.kind === "assignment" ? "assignment" : "task",
    source:
      isObject(item.source) &&
      (item.source.type === "canvas" || item.source.type === "google" || item.source.type === "calendar")
        ? {
            type: item.source.type,
            eventId: typeof item.source.eventId === "string" ? item.source.eventId.slice(0, 500) : undefined,
            calendarId:
              typeof item.source.calendarId === "string"
                ? item.source.calendarId.slice(0, 500)
                : undefined,
            seriesId:
              typeof item.source.seriesId === "string"
                ? item.source.seriesId.slice(0, 500)
                : undefined,
            occurrenceId:
              typeof item.source.occurrenceId === "string"
                ? item.source.occurrenceId.slice(0, 500)
                : undefined,
            recurring: item.source.recurring === true,
            calendarName:
              typeof item.source.calendarName === "string"
                ? item.source.calendarName.slice(0, 300)
                : undefined,
          }
        : undefined,
    dueDate: item.dueDate ?? null,
    dueTime: item.dueTime ?? null,
    // Older saves and backups have no value. They stay off.
    showDailyUntilDue: Boolean(item.dueDate) && item.showDailyUntilDue === true,
    reminder: item.reminder ?? null,
    repeat: item.repeat ?? null,
    completedAt: item.completedAt ?? null,
    createdAt: item.createdAt ?? new Date().toISOString(),
    updatedAt: item.updatedAt ?? new Date().toISOString(),
  }));
}

function pickHabits(value: unknown): Habit[] {
  if (!Array.isArray(value)) return [];
  return value.filter(
    (item): item is Habit =>
      isObject(item) && typeof item.id === "string" && typeof item.name === "string",
  ).map((item) => ({
    ...item,
    emoji: item.emoji || "🌱",
    color: item.color || "#1f7a55",
    log: Array.isArray(item.log) ? item.log.filter((d): d is string => typeof d === "string") : [],
    schedule: normalizeHabitSchedule(item.schedule),
    createdAt: item.createdAt || new Date().toISOString(),
  }));
}

function pickEvents(value: unknown): ImportantEvent[] {
  if (!Array.isArray(value)) return [];
  return value
    .filter(
      (item): item is ImportantEvent =>
        isObject(item) &&
        typeof item.id === "string" &&
        typeof item.title === "string" &&
        typeof item.date === "string" &&
        /^\d{4}-\d{2}-\d{2}$/.test(item.date),
    )
    .map((item) => ({
      id: item.id,
      title: item.title,
      date: item.date,
      time: typeof item.time === "string" && /^\d{2}:\d{2}$/.test(item.time) ? item.time : null,
      notes: typeof item.notes === "string" ? item.notes : "",
      createdAt: item.createdAt ?? new Date().toISOString(),
      updatedAt: item.updatedAt ?? new Date().toISOString(),
    }));
}

function pickSessions(value: unknown): FocusSession[] {
  if (!Array.isArray(value)) return [];
  return value.filter(
    (item): item is FocusSession =>
      isObject(item) && typeof item.id === "string" && typeof item.minutes === "number",
  );
}

function normalize(raw: unknown): AppState | null {
  if (!isObject(raw)) return null;
  const lists = pickList(raw.lists);
  const tasks = pickTasks(raw.tasks);
  if (lists.length === 0) return null;
  const settings = isObject(raw.settings) ? raw.settings : {};
  return {
    version: 1,
    lists,
    tasks,
    habits: pickHabits(raw.habits),
    events: pickEvents(raw.events),
    sessions: pickSessions(raw.sessions),
    completions: Array.isArray(raw.completions)
      ? raw.completions.filter(
          (item): item is AppState["completions"][number] =>
            isObject(item) && typeof item.id === "string" && typeof item.title === "string",
        )
      : [],
    settings: {
      ...DEFAULT_SETTINGS,
      ...settings,
      theme: settings.theme === "dark" || settings.theme === "system" ? settings.theme : "light",
      accent: normalizeAccent(settings.accent),
    },
  } as AppState;
}

class LocalRepository implements AppRepository {
  load(): AppState | null {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) return null;
      return normalize(JSON.parse(raw));
    } catch (error) {
      console.warn("Could not read saved planner data", error);
      return null;
    }
  }

  save(state: AppState): void {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
    } catch (error) {
      console.warn("Could not save planner data", error);
    }
  }

  clear(): void {
    try {
      localStorage.removeItem(STORAGE_KEY);
    } catch (error) {
      console.warn("Could not clear planner data", error);
    }
  }
}

export const repository: AppRepository = new LocalRepository();
export { normalize as normalizeState, STORAGE_KEY };
