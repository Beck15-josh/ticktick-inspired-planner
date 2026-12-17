import type { AppState, Habit, ImportantEvent, MoodEntry, Settings, Task, TaskDraft, TaskList } from "../types";
import { addDays, isoDaysAgo, todayKey } from "../lib/date";
import { uid } from "../lib/utils";

export const INBOX_ID = "list_inbox";

export const DEFAULT_SETTINGS: Settings = {
  theme: "dark",
  accent: "forest",
  weekStartsOn: 0,
  defaultView: "list",
  gridDensity: "comfortable",
  showCompleted: false,
  focusMinutes: 25,
  shortBreakMinutes: 5,
  longBreakMinutes: 15,
  sessionsBeforeLongBreak: 4,
  autoStartBreaks: false,
  notifications: false,
  premium: false,
  scenery: "forest",
  uiRevision: 3,
};

export function makeTask(draft: TaskDraft, fallbackListId = INBOX_ID): Task {
  const now = new Date().toISOString();
  const dueDate = draft.dueDate ?? null;
  return {
    id: uid("task"),
    title: draft.title.trim(),
    notes: draft.notes ?? "",
    listId: draft.listId ?? fallbackListId,
    kind: draft.kind ?? "task",
    source: draft.source,
    tags: [],
    dueDate,
    dueTime: draft.dueTime ?? null,
    // The daily option needs a due date. It never turns on by itself.
    showDailyUntilDue: dueDate !== null && draft.showDailyUntilDue === true,
    reminder: draft.reminder ?? null,
    priority: draft.priority ?? "none",
    important: draft.important === true,
    liked: draft.liked === true,
    status: draft.status ?? "todo",
    completedAt: null,
    subtasks: draft.subtasks ?? [],
    repeat: draft.repeat ?? null,
    createdAt: now,
    updatedAt: now,
  };
}

export function makeList(name: string, color: string, emoji: string, icon = "list"): TaskList {
  return { id: uid("list"), name: name.trim(), color, emoji, icon, createdAt: new Date().toISOString() };
}

/** A clean first launch: one Inbox, no sample work to delete. */
export function makeEmptyState(): AppState {
  return {
    version: 1,
    tasks: [],
    lists: [
      {
        id: INBOX_ID,
        name: "Inbox",
        color: "#3b82f6",
        emoji: "📥",
        icon: "inbox",
        createdAt: new Date().toISOString(),
      },
    ],
    habits: [],
    events: [],
    moods: [],
    completions: [],
    sessions: [],
    settings: { ...DEFAULT_SETTINGS },
  };
}

/** Optional sample planner, loaded only when the user asks for it. */
export function makeSeedState(): AppState {
  const today = todayKey();
  const now = new Date();
  const stamp = (offsetMinutes = 0) =>
    new Date(now.getTime() - offsetMinutes * 60_000).toISOString();
  const atLocal = (daysAgo: number, hour: number, minute = 0) => {
    const date = new Date(now);
    date.setDate(date.getDate() - daysAgo);
    date.setHours(hour, minute, 0, 0);
    return date.toISOString();
  };

  const inbox: TaskList = {
    id: INBOX_ID,
    name: "Inbox",
    color: "#3b82f6",
    emoji: "📥",
    icon: "inbox",
    createdAt: stamp(9000),
  };
  const work: TaskList = {
    id: "list_work",
    name: "Work",
    color: "#3b66e8",
    emoji: "💼",
    icon: "briefcase",
    createdAt: stamp(8000),
  };
  const personal: TaskList = {
    id: "list_personal",
    name: "Personal",
    color: "#c9651c",
    emoji: "🌿",
    icon: "leaf",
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
      dueDate: addDays(today, 1),
      priority: "medium",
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
      important: true,
      liked: true,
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
      dueDate: addDays(today, 1),
      dueTime: "14:00",
      reminder: 10,
      priority: "medium",
      createdAt: stamp(500),
    }),
    task({
      title: "Send invoice #104",
      listId: work.id,
      dueDate: addDays(today, 1),
      priority: "high",
      createdAt: stamp(3000),
    }),
    task({
      title: "Write launch notes",
      listId: work.id,
      dueDate: addDays(today, 1),
      priority: "medium",
      createdAt: stamp(700),
    }),
    task({
      title: "Weekly planning",
      listId: work.id,
      dueDate: addDays(today, 4),
      dueTime: "09:30",
      repeat: { freq: "weekly", interval: 1 },
      priority: "low",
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
      important: true,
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
      dueDate: addDays(today, 1),
      dueTime: "19:30",
      repeat: { freq: "weekly", interval: 1 },
      priority: "medium",
      liked: true,
      createdAt: stamp(1600),
    }),
    task({
      title: "Yoga class",
      listId: personal.id,
      dueDate: addDays(today, 2),
      dueTime: "07:30",
      repeat: { freq: "weekly", interval: 1 },
      createdAt: stamp(2000),
    }),
    task({
      title: "Water the plants",
      listId: personal.id,
      dueDate: addDays(today, 2),
      repeat: { freq: "daily", interval: 2 },
      priority: "low",
      createdAt: stamp(2200),
    }),
  ];

  const waterLog = isoDaysAgo(6).slice(1, 5);
  const studyLog = isoDaysAgo(5).slice(1, 3);
  const movementLog = isoDaysAgo(4).slice(0, 3);
  const noPhoneLog = isoDaysAgo(4).filter((_, index) => index !== 1);
  const habits: Habit[] = [
    {
      id: uid("habit"),
      name: "Drink water",
      emoji: "💧",
      icon: "droplet",
      color: "#3b82f6",
      createdAt: stamp(2500),
      log: waterLog,
      schedule: { type: "daily" },
      dailyTarget: 3,
      time: "09:00",
      group: "morning",
      countLog: Object.fromEntries(waterLog.map((date) => [date, 3])),
    },
    {
      id: uid("habit"),
      name: "Study",
      emoji: "📚",
      icon: "book",
      color: "#7146c8",
      createdAt: stamp(2550),
      log: studyLog,
      schedule: { type: "daily" },
      dailyTarget: 1,
      time: null,
      group: "evening",
    },
    {
      id: uid("habit"),
      name: "Move for 20 minutes",
      emoji: "🏃",
      icon: "run",
      color: "#1f7a55",
      createdAt: stamp(2700),
      log: movementLog,
      schedule: { type: "daily" },
      dailyTarget: 1,
      time: "07:30",
      group: "morning",
    },
    {
      id: uid("habit"),
      name: "No phone after 10pm",
      emoji: "🌙",
      icon: "moon",
      color: "#8b5cf6",
      createdAt: stamp(2800),
      log: noPhoneLog,
      schedule: { type: "daily" },
      dailyTarget: 1,
      time: "22:00",
      group: "evening",
    },
  ];
  const habitsWithUniqueLogs = habits.map((h) => ({ ...h, log: Array.from(new Set(h.log)) }));
  const events: ImportantEvent[] = [
    {
      id: uid("event"),
      title: "Biology midterm",
      date: addDays(today, 4),
      time: "09:00",
      notes: "Unit 4 and 5. Bring a pencil and a calculator.",
      createdAt: stamp(1800),
      updatedAt: stamp(1800),
    },
    {
      id: uid("event"),
      title: "Dentist appointment",
      date: addDays(today, 9),
      time: "15:30",
      notes: "",
      createdAt: stamp(1900),
      updatedAt: stamp(1900),
    },
  ];

  const pastTitles = [
    "Clear inbox",
    "Read chapter 4",
    "30 minute walk",
    "Draft project outline",
    "Review notes",
    "Plan the weekend",
    "Submit worksheet",
    "Weekly review",
    "Call Mum",
    "Tidy desk",
    "Practice Spanish",
    "Meal prep",
  ];
  const pastDays = [1, 1, 2, 2, 3, 4, 5, 6, 8, 9, 11, 13];
  const pastHours = [9, 15, 10, 17, 8, 14, 11, 16, 10, 18, 9, 13];
  const pastCompletions = pastTitles.map((title, index) => ({
    id: uid("comp"),
    taskId: `seed_past_${index + 1}`,
    title,
    listId: index % 3 === 0 ? personal.id : work.id,
    at: atLocal(pastDays[index], pastHours[index], (index * 7) % 60),
  }));
  const completions = [
    { id: uid("comp"), taskId: tasks[8].id, title: tasks[8].title, listId: work.id, at: stamp(90) },
    ...pastCompletions,
  ];
  const moods: MoodEntry[] = [
    { id: uid("mood"), date: today, mood: 4, energy: 4, note: "Good rhythm today.", updatedAt: stamp(45) },
    { id: uid("mood"), date: addDays(today, -1), mood: 3, energy: 3, note: "Steady day.", updatedAt: atLocal(1, 21) },
    { id: uid("mood"), date: addDays(today, -2), mood: 5, energy: 4, note: "Felt focused after a walk.", updatedAt: atLocal(2, 21) },
    { id: uid("mood"), date: addDays(today, -3), mood: 3, energy: 2, note: "A slower day.", updatedAt: atLocal(3, 21) },
    { id: uid("mood"), date: addDays(today, -5), mood: 4, energy: 4, note: "A clear plan helped.", updatedAt: atLocal(5, 21) },
  ];

  return {
    version: 1,
    tasks,
    lists: [inbox, work, personal],
    habits: habitsWithUniqueLogs,
    events,
    moods,
    completions,
    sessions: [
      { id: uid("session"), minutes: 25, taskId: tasks[2].id, endedAt: stamp(150) },
      { id: uid("session"), minutes: 25, taskId: tasks[3].id, endedAt: stamp(240) },
    ],
    settings: { ...DEFAULT_SETTINGS },
  };
}
