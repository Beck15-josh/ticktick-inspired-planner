import type { AppState, HabitGroup, HabitSchedule, ImportantEvent, MoodEntry, Settings, Task } from "../types";
import { todayKey } from "../lib/date";
import { habitCanCheckInOn, habitCountOn, habitDailyTarget, normalizeHabitSchedule } from "../lib/habits";
import { nextRepeatDate } from "../lib/recurrence";
import { uid } from "../lib/utils";
import { INBOX_ID, makeEmptyState, makeSeedState } from "../data/seed";
import { repository } from "../data/repository";

export type AppAction =
  | { type: "task/add"; task: Task }
  | { type: "task/update"; id: string; patch: Partial<Task> }
  | { type: "task/toggle"; id: string }
  | { type: "task/status"; id: string; status: Task["status"] }
  | { type: "task/delete"; id: string }
  | { type: "task/duplicate"; id: string }
  | { type: "task/clearCompleted"; listId?: string }
  | { type: "subtask/toggle"; taskId: string; subtaskId: string }
  | { type: "list/add"; name: string; color: string; emoji: string; icon?: string }
  | { type: "list/update"; id: string; patch: Partial<Pick<AppState["lists"][number], "name" | "color" | "emoji" | "icon">> }
  | { type: "list/delete"; id: string }
  | {
      type: "habit/add";
      name: string;
      emoji: string;
      color: string;
      icon?: string;
      schedule?: HabitSchedule;
      dailyTarget?: number;
      time?: string | null;
      group?: HabitGroup;
    }
  | {
      type: "habit/update";
      id: string;
      patch: Partial<
        Pick<
          AppState["habits"][number],
          "name" | "emoji" | "color" | "icon" | "schedule" | "dailyTarget" | "time" | "group"
        >
      >;
    }
  | { type: "habit/toggle"; id: string; date: string }
  | { type: "habit/count"; id: string; date: string }
  | { type: "habit/delete"; id: string }
  | { type: "mood/save"; entry: MoodEntry }
  | { type: "mood/delete"; date: string }
  | { type: "event/add"; event: ImportantEvent }
  | { type: "event/update"; id: string; patch: Partial<Pick<ImportantEvent, "title" | "date" | "time" | "notes">> }
  | { type: "event/delete"; id: string }
  | { type: "settings/update"; patch: Partial<Settings> }
  | { type: "session/add"; minutes: number; taskId: string | null }
  | { type: "state/import"; state: AppState }
  | { type: "state/reset"; sample: boolean };

export function loadInitialState(): AppState {
  // New users start clean. Saved data always wins, so existing planners keep
  // every task, list, habit, setting, and calendar connection.
  return repository.load() ?? makeEmptyState();
}

function removeLatestCompletion(
  completions: AppState["completions"],
  taskId: string,
): AppState["completions"] {
  const index = completions.findIndex((entry) => entry.taskId === taskId);
  if (index === -1) return completions;
  return [...completions.slice(0, index), ...completions.slice(index + 1)];
}

function completionRecord(task: Task, at: string) {
  return { id: uid("comp"), taskId: task.id, title: task.title, listId: task.listId, at };
}

function completeTask(state: AppState, task: Task): AppState {
  const now = new Date().toISOString();
  const completion = completionRecord(task, now);
  const completions = [completion, ...state.completions].slice(0, 2000);

  if (task.repeat) {
    return {
      ...state,
      completions,
      tasks: state.tasks.map((item) =>
        item.id === task.id
          ? {
              ...item,
              dueDate: nextRepeatDate(item),
              status: "todo",
              completedAt: null,
              updatedAt: now,
            }
          : item,
      ),
    };
  }
  return {
    ...state,
    completions,
    tasks: state.tasks.map((item) =>
      item.id === task.id
        ? { ...item, status: "done", completedAt: now, updatedAt: now }
        : item,
    ),
  };
}

export function appReducer(state: AppState, action: AppAction): AppState {
  switch (action.type) {
    case "task/add": {
      // One record per task. A repeated submit must never add a second copy.
      if (state.tasks.some((task) => task.id === action.task.id)) return state;
      return { ...state, tasks: [action.task, ...state.tasks] };
    }

    case "task/update": {
      return {
        ...state,
        tasks: state.tasks.map((task) => {
          if (task.id !== action.id) return task;
          const next = { ...task, ...action.patch, updatedAt: new Date().toISOString() };
          // The daily option needs a due date. Removing the date clears it.
          if (!next.dueDate) next.showDailyUntilDue = false;
          return next;
        }),
      };
    }

    case "task/toggle": {
      const task = state.tasks.find((item) => item.id === action.id);
      if (!task) return state;
      if (task.status === "done") {
        return {
          ...state,
          tasks: state.tasks.map((item) =>
            item.id === task.id
              ? { ...item, status: "todo", completedAt: null, updatedAt: new Date().toISOString() }
              : item,
          ),
          completions: removeLatestCompletion(state.completions, task.id),
        };
      }
      return completeTask(state, task);
    }

    case "task/status": {
      const task = state.tasks.find((item) => item.id === action.id);
      if (!task) return state;
      if (action.status === "done" && task.status !== "done") {
        return completeTask(state, task);
      }
      if (action.status !== "done") {
        return {
          ...state,
          tasks: state.tasks.map((item) =>
            item.id === task.id
              ? { ...item, status: action.status, completedAt: null, updatedAt: new Date().toISOString() }
              : item,
          ),
          // Reopening from the status menu must undo today's completion count too.
          completions:
            task.status === "done" ? removeLatestCompletion(state.completions, task.id) : state.completions,
        };
      }
      return state;
    }

    case "task/delete":
      return {
        ...state,
        tasks: state.tasks.filter((task) => task.id !== action.id),
      };

    case "task/duplicate": {
      const task = state.tasks.find((item) => item.id === action.id);
      if (!task) return state;
      const copy: Task = {
        ...task,
        id: uid("task"),
        title: `${task.title} (copy)`,
        status: "todo",
        completedAt: null,
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
        subtasks: task.subtasks.map((sub) => ({ ...sub, id: uid("sub"), done: false })),
      };
      return { ...state, tasks: [copy, ...state.tasks] };
    }

    case "task/clearCompleted":
      return {
        ...state,
        tasks: state.tasks.filter(
          (task) => task.status !== "done" || (action.listId ? task.listId !== action.listId : false),
        ),
      };

    case "subtask/toggle":
      return {
        ...state,
        tasks: state.tasks.map((task) =>
          task.id === action.taskId
            ? {
                ...task,
                subtasks: task.subtasks.map((sub) =>
                  sub.id === action.subtaskId ? { ...sub, done: !sub.done } : sub,
                ),
                updatedAt: new Date().toISOString(),
              }
            : task,
        ),
      };

    case "list/add": {
      const list = {
        id: uid("list"),
        name: action.name.trim(),
        color: action.color,
        emoji: action.emoji,
        icon: action.icon,
        createdAt: new Date().toISOString(),
      };
      return { ...state, lists: [...state.lists, list] };
    }

    case "list/update":
      return {
        ...state,
        lists: state.lists.map((list) =>
          list.id === action.id ? { ...list, ...action.patch } : list,
        ),
      };

    case "list/delete": {
      if (action.id === INBOX_ID) return state;
      return {
        ...state,
        lists: state.lists.filter((list) => list.id !== action.id),
        tasks: state.tasks.map((task) =>
          task.listId === action.id ? { ...task, listId: INBOX_ID } : task,
        ),
      };
    }

    case "habit/add": {
      const habit = {
        id: uid("habit"),
        name: action.name.trim(),
        emoji: action.emoji,
        icon: action.icon,
        color: action.color,
        createdAt: new Date().toISOString(),
        log: [],
        schedule: normalizeHabitSchedule(action.schedule),
        dailyTarget: Math.min(12, Math.max(1, Math.round(action.dailyTarget ?? 1))),
        time: action.time && /^\d{2}:\d{2}$/.test(action.time) ? action.time : null,
        group: action.group,
        countLog: {},
      };
      return { ...state, habits: [...state.habits, habit] };
    }

    case "habit/update": {
      const patch = action.patch.schedule
        ? { ...action.patch, schedule: normalizeHabitSchedule(action.patch.schedule) }
        : action.patch;
      const normalized = {
        ...patch,
        ...(patch.dailyTarget !== undefined
          ? { dailyTarget: Math.min(12, Math.max(1, Math.round(patch.dailyTarget))) }
          : {}),
        ...(patch.time !== undefined
          ? { time: patch.time && /^\d{2}:\d{2}$/.test(patch.time) ? patch.time : null }
          : {}),
      };
      return {
        ...state,
        habits: state.habits.map((habit) =>
          habit.id === action.id ? { ...habit, ...normalized } : habit,
        ),
      };
    }

    case "habit/toggle":
      return {
        ...state,
        habits: state.habits.map((habit) => {
          if (habit.id !== action.id) return habit;
          const has = habit.log.includes(action.date);
          // Keep old logs editable, but do not add a check-in on a rest day.
          if (!has && !habitCanCheckInOn(habit, action.date)) return habit;
          const target = habitDailyTarget(habit);
          const countLog = { ...(habit.countLog ?? {}) };
          if (has) delete countLog[action.date];
          else if (target > 1) countLog[action.date] = target;
          return {
            ...habit,
            log: has ? habit.log.filter((date) => date !== action.date) : [...habit.log, action.date],
            countLog,
          };
        }),
      };

    case "habit/count":
      return {
        ...state,
        habits: state.habits.map((habit) => {
          if (habit.id !== action.id) return habit;
          const target = habitDailyTarget(habit);
          const current = habitCountOn(habit, action.date);
          const alreadyDone = habit.log.includes(action.date);
          if (!alreadyDone && !habitCanCheckInOn(habit, action.date)) return habit;
          const countLog = { ...(habit.countLog ?? {}) };
          const next = current >= target ? 0 : Math.min(target, current + 1);
          if (next <= 0) {
            delete countLog[action.date];
            return { ...habit, log: habit.log.filter((date) => date !== action.date), countLog };
          }
          countLog[action.date] = next;
          const complete = next >= target;
          const log = complete
            ? habit.log.includes(action.date)
              ? habit.log
              : [...habit.log, action.date]
            : habit.log.filter((date) => date !== action.date);
          return { ...habit, log, countLog };
        }),
      };

    case "mood/save": {
      const clean: MoodEntry = {
        ...action.entry,
        mood: Math.min(5, Math.max(1, Math.round(action.entry.mood))),
        energy: Math.min(5, Math.max(1, Math.round(action.entry.energy))),
        note: action.entry.note.trim().slice(0, 400),
        updatedAt: new Date().toISOString(),
      };
      const exists = state.moods.some((entry) => entry.date === clean.date);
      const moods = exists
        ? state.moods.map((entry) => (entry.date === clean.date ? { ...entry, ...clean } : entry))
        : [clean, ...state.moods];
      return { ...state, moods: moods.sort((a, b) => b.date.localeCompare(a.date)).slice(0, 400) };
    }

    case "mood/delete":
      return { ...state, moods: state.moods.filter((entry) => entry.date !== action.date) };

    case "habit/delete":
      return { ...state, habits: state.habits.filter((habit) => habit.id !== action.id) };

    case "event/add":
      return { ...state, events: [...state.events, action.event] };

    case "event/update":
      return {
        ...state,
        events: state.events.map((event) =>
          event.id === action.id
            ? { ...event, ...action.patch, updatedAt: new Date().toISOString() }
            : event,
        ),
      };

    case "event/delete":
      return { ...state, events: state.events.filter((event) => event.id !== action.id) };

    case "settings/update":
      return { ...state, settings: { ...state.settings, ...action.patch } };

    case "session/add":
      return {
        ...state,
        sessions: [
          { id: uid("session"), minutes: action.minutes, taskId: action.taskId, endedAt: new Date().toISOString() },
          ...state.sessions,
        ].slice(0, 500),
      };

    case "state/import":
      return action.state;

    case "state/reset": {
      repository.clear();
      return action.sample ? makeSeedState() : makeEmptyState();
    }

    default:
      return state;
  }
}

export function tasksDueToday(state: AppState): Task[] {
  const today = todayKey();
  return state.tasks.filter((task) => task.dueDate === today);
}
