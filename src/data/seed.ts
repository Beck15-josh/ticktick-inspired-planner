import type { AppState, Habit, Settings, Task, TaskDraft, TaskList } from "../types";
import { addDays, isoDaysAgo, todayKey } from "../lib/date";
import { uid } from "../lib/utils";

export const INBOX_ID = "list_inbox";

export const DEFAULT_SETTINGS: Settings = {
  theme: "light",
  accent: "forest",
  weekStartsOn: 1,
  defaultView: "list",
  gridDensity: "comfortable",
  showCompleted: false,
  focusMinutes: 25,
  shortBreakMinutes: 5,
  longBreakMinutes: 15,
  sessionsBeforeLongBreak: 4,
  autoStartBreaks: false,
  notifications: false,
};

export function makeTask(draft: TaskDraft, fallbackListId = INBOX_ID): Task {
  const now = new Date().toISOString();
  return {
    id: uid("task"),
    title: draft.title.trim(),
    notes: draft.notes ?? "",
    listId: draft.listId ?? fallbackListId,
    tags: draft.tags ?? [],
    dueDate: draft.dueDate ?? null,
    dueTime: draft.dueTime ?? null,
    reminder: draft.reminder ?? null,
    priority: draft.priority ?? "none",
    status: draft.status ?? "todo",
    completedAt: null,
    subtasks: draft.subtasks ?? [],
    repeat: draft.repeat ?? null,
    createdAt: now,
    updatedAt: now,
  };
}

export function makeList(name: string, color: string, emoji: string): TaskList {
  return { id: uid("list"), name: name.trim(), color, emoji, createdAt: new Date().toISOString() };
}

/** Demo content so the first launch feels alive. Replaced by real user data on save. */
export function makeSeedState(): AppState {
  const today = todayKey();
  const now = new Date();
  const stamp = (offsetMinutes = 0) =>
    new Date(now.getTime() - offsetMinutes * 60_000).toISOString();

  const inbox: TaskList = {
    id: INBOX_ID,
    name: "Inbox",
    color: "#1f6f4f",
    emoji: "📥",
    createdAt: stamp(9000),
  };
  const work: TaskList = {
    id: "list_work",
    name: "Work",
    color: "#3b6ea5",
    emoji: "💼",
    createdAt: stamp(8000),
  };
  const personal: TaskList = {
    id: "list_personal",
    name: "Personal",
    color: "#a35a3c",
    emoji: "🌿",
    createdAt: stamp(7000),
  };

  const task = (partial: Partial<Task> & Pick<Task, "title" | "listId">): Task => ({
    ...makeTask({ title: partial.title, listId: partial.listId }),
    ...partial,
    title: partial.title,
  });

  const tasks: Task[] = [
    task({
      title: "Polish the today overview",
      listId: INBOX_ID,
      notes: "Give the stats row a little more breathing room and check the empty state copy.",
      dueDate: today,
      priority: "medium",
      tags: ["design"],
      subtasks: [
        { id: uid("sub"), title: "Tighten stat tiles", done: true },
        { id: uid("sub"), title: "Check narrow screens", done: false },
      ],
      createdAt: stamp(240),
    }),
    task({
      title: "Book dentist appointment",
      listId: INBOX_ID,
      dueDate: addDays(today, 3),
      priority: "low",
      createdAt: stamp(300),
    }),
    task({
      title: "Ship planner v1.0",
      listId: work.id,
      notes: "Final pass on the five task views, then tag the release.",
      dueDate: today,
      dueTime: "16:00",
      reminder: 30,
      priority: "high",
      tags: ["launch"],
      subtasks: [
        { id: uid("sub"), title: "Five views synced", done: true },
        { id: uid("sub"), title: "Calendar month, week, day", done: true },
        { id: uid("sub"), title: "Offline check on iPhone", done: false },
      ],
      createdAt: stamp(400),
    }),
    task({
      title: "Review pull request #42",
      listId: work.id,
      dueDate: today,
      dueTime: "14:00",
      reminder: 10,
      priority: "medium",
      tags: ["code"],
      createdAt: stamp(500),
    }),
    task({
      title: "Send invoice #104",
      listId: work.id,
      dueDate: addDays(today, -2),
      priority: "high",
      tags: ["admin"],
      createdAt: stamp(3000),
    }),
    task({
      title: "Write launch notes",
      listId: work.id,
      dueDate: addDays(today, 1),
      priority: "medium",
      tags: ["writing", "launch"],
      createdAt: stamp(700),
    }),
    task({
      title: "Weekly planning",
      listId: work.id,
      dueDate: addDays(today, 4),
      dueTime: "09:30",
      repeat: { freq: "weekly", interval: 1 },
      priority: "low",
      tags: ["ritual"],
      subtasks: [
        { id: uid("sub"), title: "Review last week", done: false },
        { id: uid("sub"), title: "Choose three priorities", done: false },
      ],
      createdAt: stamp(1100),
    }),
    task({
      title: "Prepare Q1 roadmap",
      listId: work.id,
      dueDate: addDays(today, 6),
      priority: "high",
      tags: ["strategy"],
      createdAt: stamp(1300),
    }),
    task({
      title: "Morning inbox cleanup",
      listId: work.id,
      status: "done",
      completedAt: stamp(90),
      dueDate: today,
      createdAt: stamp(500),
    }),
    task({
      title: "Pick up groceries",
      listId: personal.id,
      dueDate: addDays(today, 1),
      dueTime: "18:00",
      reminder: 60,
      tags: ["errands"],
      subtasks: [
        { id: uid("sub"), title: "Oat milk", done: false },
        { id: uid("sub"), title: "Lemons", done: false },
        { id: uid("sub"), title: "Coffee beans", done: true },
      ],
      createdAt: stamp(900),
    }),
    task({
      title: "Call Mum",
      listId: personal.id,
      dueDate: today,
      dueTime: "19:30",
      repeat: { freq: "weekly", interval: 1 },
      priority: "medium",
      tags: ["family"],
      createdAt: stamp(1600),
    }),
    task({
      title: "Yoga class",
      listId: personal.id,
      dueDate: addDays(today, 2),
      dueTime: "07:30",
      repeat: { freq: "weekly", interval: 1 },
      tags: ["health"],
      createdAt: stamp(2000),
    }),
    task({
      title: "Water the plants",
      listId: personal.id,
      dueDate: today,
      repeat: { freq: "daily", interval: 2 },
      priority: "low",
      createdAt: stamp(2200),
    }),
  ];

  const readLog = isoDaysAgo(6).slice(0, 6);
  const movementLog = isoDaysAgo(4).slice(0, 3);
  const noPhoneLog = isoDaysAgo(4).filter((_, index) => index !== 1);
  const habits: Habit[] = [
    {
      id: uid("habit"),
      name: "Read 10 pages",
      emoji: "📖",
      color: "#3b6ea5",
      createdAt: stamp(2600),
      log: readLog,
    },
    {
      id: uid("habit"),
      name: "Move for 20 minutes",
      emoji: "🏃",
      color: "#1f6f4f",
      createdAt: stamp(2700),
      log: movementLog,
    },
    {
      id: uid("habit"),
      name: "No phone after 10pm",
      emoji: "🌙",
      color: "#7a5aa6",
      createdAt: stamp(2800),
      log: noPhoneLog,
    },
  ];
  const habitsWithUniqueLogs = habits.map((h) => ({ ...h, log: Array.from(new Set(h.log)) }));

  return {
    version: 1,
    tasks,
    lists: [inbox, work, personal],
    habits: habitsWithUniqueLogs,
    completions: [
      { id: uid("comp"), taskId: tasks[8].id, title: tasks[8].title, listId: work.id, at: stamp(90) },
      { id: uid("comp"), taskId: "seed_past_1", title: "Clear inbox", listId: work.id, at: stamp(1500) },
      { id: uid("comp"), taskId: "seed_past_2", title: "30 minute walk", listId: personal.id, at: stamp(1600) },
    ],
    sessions: [
      { id: uid("session"), minutes: 25, taskId: tasks[2].id, endedAt: stamp(150) },
      { id: uid("session"), minutes: 25, taskId: tasks[3].id, endedAt: stamp(240) },
    ],
    settings: { ...DEFAULT_SETTINGS },
  };
}
