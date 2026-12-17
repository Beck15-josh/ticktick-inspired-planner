export type Theme = "light" | "dark" | "system";
export type Accent = string;
export type Priority = "none" | "low" | "medium" | "high";
export type TaskStatus = "todo" | "doing" | "done";
export type TaskKind = "task" | "assignment";
export type ViewMode = "list" | "board" | "calendar" | "timeline" | "grid";
export type RepeatFreq = "daily" | "weekdays" | "weekly" | "monthly" | "yearly";
export type CalendarMode = "month" | "week" | "day";
export type GridDensity = "compact" | "comfortable";
export type SceneryId = "dusk" | "dawn" | "forest" | "night";
export type HabitGroup = "morning" | "afternoon" | "evening";

export interface RepeatRule {
  freq: RepeatFreq;
  interval: number;
}

export interface Subtask {
  id: string;
  title: string;
  done: boolean;
}

/** Where an imported task came from. The task stays a normal Done! record. */
export interface TaskSource {
  type: "canvas" | "google" | "calendar";
  eventId?: string;
  calendarId?: string;
  /** Stable provider series id, for example a Google recurring event id or an ICS UID. */
  seriesId?: string;
  /** The occurrence inside a recurring series. */
  occurrenceId?: string;
  recurring?: boolean;
  calendarName?: string;
}

export interface Task {
  id: string;
  title: string;
  notes: string;
  listId: string;
  /** "assignment" marks schoolwork. Older saved tasks have no value. */
  kind?: TaskKind;
  /** Set only when a task was imported from a calendar event. */
  source?: TaskSource;
  /** Legacy field kept so old saves still load. Tags are no longer shown. */
  tags: string[];
  dueDate: string | null;
  dueTime: string | null;
  /** Show this item in Today and Calendar every day until its due date. Older tasks have no value and mean false. */
  showDailyUntilDue?: boolean;
  reminder: number | null;
  priority: Priority;
  /** Marked with a star as important. Older tasks have no value. */
  important?: boolean;
  /** Marked with a heart as liked. Older tasks have no value. */
  liked?: boolean;
  status: TaskStatus;
  completedAt: string | null;
  subtasks: Subtask[];
  repeat: RepeatRule | null;
  createdAt: string;
  updatedAt: string;
}

export interface TaskList {
  id: string;
  name: string;
  color: string;
  /** Legacy field kept so existing saved lists still load. */
  emoji: string;
  icon?: string;
  createdAt: string;
}

export type HabitScheduleType = "daily" | "weekdays" | "selected" | "weekly";

/** How often a habit is expected. Older habits have no value and mean daily. */
export interface HabitSchedule {
  type: HabitScheduleType;
  /** 0 = Sunday ... 6 = Saturday. Used by "selected". */
  days?: number[];
  /** 1-7 completions per week. Used by "weekly". */
  target?: number;
}

export interface Habit {
  id: string;
  name: string;
  /** Legacy field kept so existing saved habits still load. */
  emoji: string;
  icon?: string;
  color: string;
  createdAt: string;
  log: string[];
  /** Missing on older habits. They keep working as Every day. */
  schedule?: HabitSchedule;
  /** Times to complete each scheduled day. Older habits have no value and mean 1. */
  dailyTarget?: number;
  /** Optional daily reminder label shown on the habit row, for example "09:00". */
  time?: string | null;
  /** Time-of-day group used by the Habits filters. */
  group?: HabitGroup;
  /** Per-day completion counts for habits with a daily target above 1. */
  countLog?: Record<string, number>;
}

export interface ImportantEvent {
  id: string;
  title: string;
  date: string;
  time: string | null;
  notes: string;
  createdAt: string;
  updatedAt: string;
}

export interface MoodEntry {
  id: string;
  /** Local YYYY-MM-DD. One mood entry per day. */
  date: string;
  /** 1 = rough ... 5 = great. */
  mood: number;
  /** 1 = low ... 5 = charged. */
  energy: number;
  note: string;
  updatedAt: string;
}

export interface Completion {
  id: string;
  taskId: string;
  title: string;
  listId: string;
  at: string;
}

export interface FocusSession {
  id: string;
  minutes: number;
  taskId: string | null;
  endedAt: string;
}

export interface Settings {
  theme: Theme;
  accent: Accent;
  weekStartsOn: 0 | 1;
  defaultView: ViewMode;
  gridDensity: GridDensity;
  showCompleted: boolean;
  focusMinutes: number;
  shortBreakMinutes: number;
  longBreakMinutes: number;
  sessionsBeforeLongBreak: number;
  autoStartBreaks: boolean;
  notifications: boolean;
  /** Unlocks the local premium preview: mood tracker, advanced insights and sceneries. */
  premium: boolean;
  /** Artwork behind the Today header. */
  scenery: SceneryId;
  /** Internal marker for one-time visual migrations. */
  uiRevision?: number;
}

export interface AppState {
  version: 1;
  tasks: Task[];
  lists: TaskList[];
  habits: Habit[];
  completions: Completion[];
  sessions: FocusSession[];
  /** Local tests, exams, appointments and other dates to remember. */
  events: ImportantEvent[];
  /** Daily mood and energy check-ins for the premium Mood Tracker. */
  moods: MoodEntry[];
  settings: Settings;
}

export interface TaskDraft {
  title: string;
  notes?: string;
  listId?: string;
  kind?: TaskKind;
  source?: TaskSource;
  dueDate?: string | null;
  dueTime?: string | null;
  showDailyUntilDue?: boolean;
  reminder?: number | null;
  priority?: Priority;
  important?: boolean;
  liked?: boolean;
  subtasks?: Subtask[];
  repeat?: RepeatRule | null;
  status?: TaskStatus;
}

export const PRIORITY_META: Record<Priority, { label: string; short: string; rank: number }> = {
  none: { label: "No priority", short: "None", rank: 0 },
  low: { label: "Low priority", short: "Low", rank: 1 },
  medium: { label: "Medium priority", short: "Medium", rank: 2 },
  high: { label: "High priority", short: "High", rank: 3 },
};

export const VIEW_META: { id: ViewMode; label: string; icon: string }[] = [
  { id: "list", label: "List", icon: "list" },
  { id: "board", label: "Board", icon: "board" },
  { id: "calendar", label: "Calendar", icon: "calendar" },
  { id: "timeline", label: "Timeline", icon: "timeline" },
  { id: "grid", label: "Grid", icon: "grid" },
];

export const REPEAT_META: { label: string; value: string; rule: RepeatRule | null }[] = [
  { label: "Does not repeat", value: "none", rule: null },
  { label: "Every day", value: "daily-1", rule: { freq: "daily", interval: 1 } },
  { label: "Every 2 days", value: "daily-2", rule: { freq: "daily", interval: 2 } },
  { label: "Every weekday", value: "weekdays-1", rule: { freq: "weekdays", interval: 1 } },
  { label: "Every week", value: "weekly-1", rule: { freq: "weekly", interval: 1 } },
  { label: "Every 2 weeks", value: "weekly-2", rule: { freq: "weekly", interval: 2 } },
  { label: "Every month", value: "monthly-1", rule: { freq: "monthly", interval: 1 } },
  { label: "Every year", value: "yearly-1", rule: { freq: "yearly", interval: 1 } },
];

export const REMINDER_META: { label: string; value: number | null }[] = [
  { label: "No reminder", value: null },
  { label: "At time of due", value: 0 },
  { label: "5 minutes before", value: 5 },
  { label: "10 minutes before", value: 10 },
  { label: "30 minutes before", value: 30 },
  { label: "1 hour before", value: 60 },
  { label: "1 day before", value: 1440 },
];

export const ACCENT_PRESETS: { id: string; label: string; color: string }[] = [
  { id: "sky", label: "Sky", color: "#2eaeea" },
  { id: "tickblue", label: "Blue", color: "#3b66e8" },
  { id: "forest", label: "Forest", color: "#1f7a55" },
  { id: "emerald", label: "Emerald", color: "#087a55" },
  { id: "purple", label: "Purple", color: "#7146c8" },
  { id: "lavender", label: "Lavender", color: "#7465b0" },
  { id: "red", label: "Red", color: "#cc4242" },
  { id: "orange", label: "Orange", color: "#b85a13" },
  { id: "pink", label: "Pink", color: "#c23d76" },
  { id: "teal", label: "Teal", color: "#0b7f81" },
  { id: "gray", label: "Gray", color: "#5c636e" },
];

export const LIST_COLORS = [
  "#3b66e8",
  "#1f7a55",
  "#c9651c",
  "#7146c8",
  "#c1841f",
  "#0b7f81",
  "#c23d76",
  "#5c636e",
];

export const HABIT_ICONS = ["sprout", "droplet", "book", "run", "lotus", "sun", "moon", "dumbbell", "guitar", "brain", "salad", "pen"];
export const LIST_ICONS = ["inbox", "home", "briefcase", "target", "book", "cart", "leaf", "palette", "plane", "puzzle", "bulb", "headphones"];
