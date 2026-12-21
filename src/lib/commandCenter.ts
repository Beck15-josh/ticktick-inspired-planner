import type { AppState, Habit, ImportantEvent, Task, TaskList } from "../types";
import type { ExternalEvent } from "../calendar/types";
import { formatTime, formatWeekday, isoDayKey, relativeDay, todayKey } from "./date";
import {
  habitCountOn,
  habitDailyTarget,
  habitIsScheduledOn,
  habitSchedule,
} from "./habits";
import {
  focusMinutesToday,
  habitDoneToday,
  listProgress,
  todayOverview,
} from "../state/selectors";

export type CategoryId = "school" | "homework" | "personal" | "workout" | "routine" | "important";

export const CATEGORY_META: Record<CategoryId, { label: string; icon: string }> = {
  school: { label: "School", icon: "book" },
  homework: { label: "Assignment", icon: "pen" },
  personal: { label: "Personal", icon: "leaf" },
  workout: { label: "Workout", icon: "dumbbell" },
  routine: { label: "Routine", icon: "repeat" },
  important: { label: "Important", icon: "flag" },
};

const WORKOUT_RE =
  /\b(workout|workouts|gym|run|running|jog|jogging|yoga|swim|swimming|bike|biking|cycling|football|basketball|soccer|tennis|baseball|volleyball|hockey|golf|practice|training|pilates|hike|hiking|walk|walking|exercise|exercising|sport|sports|game|match|fitness|track|dance|dancing|climb|climbing)\b/i;
const SCHOOL_RE =
  /\b(school|class|classes|lecture|lectures|lesson|lessons|seminar|course|exam|exams|midterm|midterms|final|finals|quiz|quizzes|test|tests|homework|assignment|assignments|study|studying|biology|chemistry|physics|math|maths|algebra|geometry|calculus|statistics|history|english|science|spanish|french|german|lab|labs|canvas|university|college)\b/i;

/** Deterministic category for a readable calendar event. Canvas events are school. */
export function eventCategory(event: ExternalEvent): CategoryId {
  if (event.isCanvas) return "school";
  const text = `${event.title} ${event.calendarName} ${event.notes ?? ""}`;
  if (WORKOUT_RE.test(text)) return "workout";
  if (SCHOOL_RE.test(text)) return "school";
  return "personal";
}

export function taskCategory(task: Pick<Task, "kind">): CategoryId {
  return task.kind === "assignment" ? "homework" : "personal";
}

export function toMinutes(time: string): number {
  const [h, m] = time.split(":").map(Number);
  return (h || 0) * 60 + (m || 0);
}

export function currentMinutes(): number {
  const now = new Date();
  return now.getHours() * 60 + now.getMinutes();
}

/** True when a habit belongs on a day: fixed schedule, weekly target, or an existing log. */
export function habitActiveOn(habit: Pick<Habit, "schedule" | "log">, date: string): boolean {
  return habitIsScheduledOn(habit, date) || habitSchedule(habit).type === "weekly" || habit.log.includes(date);
}

export type TimelineSource = "event" | "task" | "habit" | "important";
export type TimelineStatus = "scheduled" | "upcoming" | "now" | "ended" | "due" | "overdue" | "done" | "open" | "important";

export interface TimelineItem {
  key: string;
  source: TimelineSource;
  id: string;
  category: CategoryId;
  title: string;
  /** Local HH:MM. Never created from a task's due date alone. */
  start: string;
  end: string | null;
  startMinutes: number;
  /** null when completion does not apply (calendar events and important dates). */
  done: boolean | null;
  status: TimelineStatus;
  statusLabel: string;
  meta: string;
  /** A task that is due at this time, not an activity with a duration. */
  deadline: boolean;
  event?: ExternalEvent;
  task?: Task;
  habit?: Habit;
  important?: ImportantEvent;
}

export interface AllDayItem {
  key: string;
  source: "event" | "important";
  id: string;
  category: CategoryId;
  title: string;
  meta: string;
  event?: ExternalEvent;
  important?: ImportantEvent;
}

export interface DayTimeline {
  items: TimelineItem[];
  allDay: AllDayItem[];
  /** The next timed item that is not done. Null when the day has no later item. */
  next: TimelineItem | null;
}

interface TimelineInput {
  state: AppState;
  date: string;
  events: ExternalEvent[];
  nowMinutes: number;
  isToday: boolean;
}

export function buildTimeline({ state, date, events, nowMinutes, isToday }: TimelineInput): DayTimeline {
  const listNames = new Map(state.lists.map((list) => [list.id, list.name]));
  const items: TimelineItem[] = [];
  const allDay: AllDayItem[] = [];

  for (const event of events) {
    const category = eventCategory(event);
    if (event.allDay || !event.startTime) {
      allDay.push({
        key: `event-${event.id}`,
        source: "event",
        id: event.id,
        category,
        title: event.title,
        meta: event.calendarName,
        event,
      });
      continue;
    }
    const startMinutes = toMinutes(event.startTime);
    const rawEnd = event.endTime && event.endDate === date ? event.endTime : null;
    const end = rawEnd && toMinutes(rawEnd) > startMinutes ? rawEnd : null;
    const endMinutes = end ? toMinutes(end) : null;
    let status: TimelineStatus = "scheduled";
    let statusLabel = "Scheduled";
    if (isToday) {
      if (endMinutes !== null) {
        if (nowMinutes >= endMinutes) {
          status = "ended";
          statusLabel = "Ended";
        } else if (nowMinutes >= startMinutes) {
          status = "now";
          statusLabel = "Now";
        } else {
          status = "upcoming";
          statusLabel = "Upcoming";
        }
      } else if (nowMinutes >= startMinutes) {
        status = "now";
        statusLabel = "Started";
      } else {
        status = "upcoming";
        statusLabel = "Upcoming";
      }
    }
    items.push({
      key: `event-${event.id}`,
      source: "event",
      id: event.id,
      category,
      title: event.title,
      start: event.startTime,
      end,
      startMinutes,
      done: null,
      status,
      statusLabel,
      meta: [event.calendarName, event.location].filter(Boolean).join(" · "),
      deadline: false,
      event,
    });
  }

  for (const task of state.tasks) {
    // Only a task that is actually due on this day, with an explicit due time,
    // takes a place on the clock. A due date alone never becomes a start time.
    if (task.dueDate !== date || !task.dueTime) continue;
    const startMinutes = toMinutes(task.dueTime);
    const done = task.status === "done";
    let status: TimelineStatus = "due";
    let statusLabel = "";
    if (done) {
      status = "done";
      statusLabel = "Done";
    } else if (isToday && startMinutes < nowMinutes) {
      status = "overdue";
      statusLabel = "Overdue";
    }
    items.push({
      key: `task-${task.id}`,
      source: "task",
      id: task.id,
      category: taskCategory(task),
      title: task.title,
      start: task.dueTime,
      end: null,
      startMinutes,
      done,
      status,
      statusLabel,
      meta: listNames.get(task.listId) ?? "Inbox",
      deadline: true,
      task,
    });
  }

  for (const habit of state.habits) {
    if (!habit.time) continue;
    if (!habitActiveOn(habit, date)) continue;
    // A weekly-target habit has no fixed day. Only show it when its time exists and it is flexible.
    if (habitSchedule(habit).type !== "weekly" && !habitIsScheduledOn(habit, date) && !habit.log.includes(date)) {
      continue;
    }
    const target = habitDailyTarget(habit);
    const count = habitCountOn(habit, date);
    const done = count >= target;
    const startMinutes = toMinutes(habit.time);
    items.push({
      key: `habit-${habit.id}`,
      source: "habit",
      id: habit.id,
      category: "routine",
      title: habit.name,
      start: habit.time,
      end: null,
      startMinutes,
      done,
      status: done ? "done" : "open",
      statusLabel: done ? "Done" : `${count}/${target}`,
      meta: "Habit",
      deadline: false,
      habit,
    });
  }

  for (const event of state.events) {
    if (event.date !== date) continue;
    const note = event.notes.trim().split("\n")[0]?.slice(0, 60) ?? "";
    if (!event.time) {
      allDay.push({
        key: `important-${event.id}`,
        source: "important",
        id: event.id,
        category: "important",
        title: event.title,
        meta: note || "Important date",
        important: event,
      });
      continue;
    }
    const startMinutes = toMinutes(event.time);
    items.push({
      key: `important-${event.id}`,
      source: "important",
      id: event.id,
      category: "important",
      title: event.title,
      start: event.time,
      end: null,
      startMinutes,
      done: null,
      status: "important",
      statusLabel: isToday && startMinutes < nowMinutes ? "Time passed" : "Important",
      meta: note || "Important date",
      deadline: false,
      important: event,
    });
  }

  const sourceRank: Record<TimelineSource, number> = { event: 0, habit: 1, task: 2, important: 3 };
  items.sort(
    (a, b) =>
      a.startMinutes - b.startMinutes ||
      sourceRank[a.source] - sourceRank[b.source] ||
      a.title.localeCompare(b.title),
  );
  allDay.sort((a, b) => a.title.localeCompare(b.title));

  const today = todayKey();
  // Prefer a real activity for "Next up". A deadline shows only when no activity is left.
  let next: TimelineItem | null = null;
  if (isToday) {
    const later = items.filter((item) => item.startMinutes >= nowMinutes && item.done !== true);
    next = later.find((item) => !item.deadline) ?? later[0] ?? null;
  } else if (date > today) {
    next = items.find((item) => item.done !== true && !item.deadline) ?? items.find((item) => item.done !== true) ?? items[0] ?? null;
  }

  return { items, allDay, next };
}

export interface HabitRow {
  habit: Habit;
  target: number;
  count: number;
  done: boolean;
  scheduled: boolean;
  flexible: boolean;
  restDay: boolean;
}

export interface DaySummary {
  date: string;
  isToday: boolean;
  /** Tasks due on this date, open or done. */
  dueTotal: number;
  dueDone: number;
  openDue: Task[];
  /** Open daily-until-due tasks shown in Today before their real due date. */
  early: Task[];
  overdue: Task[];
  /** Tasks still to do: due today, daily-until-due, and carried over. */
  tasksLeft: number;
  completedToday: number;
  completedTitles: string[];
  habits: { done: number; total: number; flexibleDone: number; flexibleTotal: number };
  habitRows: HabitRow[];
  focusMinutes: number;
  progress: number;
  eventsCount: number;
}

export function buildDaySummary(state: AppState, date: string): DaySummary {
  const today = todayKey();
  const isToday = date === today;
  let dueTotal: number;
  let dueDone: number;
  let openDue: Task[];
  let early: Task[];
  let overdue: Task[];
  let tasksLeft: number;
  let progress: number;

  if (isToday) {
    const overview = todayOverview(state, today);
    dueTotal = overview.dueToday.length;
    dueDone = overview.doneDueToday;
    openDue = overview.openDueToday;
    early = overview.early;
    overdue = overview.overdue;
    // Left includes unfinished carried-over work so the number matches the task list below.
    tasksLeft = overview.left + overview.overdue.length;
    // Progress counts tasks due today, so the ring matches the "X of Y due today" note.
    progress = dueTotal ? Math.round((dueDone / dueTotal) * 100) : 0;
  } else {
    const due = state.tasks.filter((task) => task.dueDate === date);
    openDue = due.filter((task) => task.status !== "done");
    dueTotal = due.length;
    dueDone = dueTotal - openDue.length;
    early = [];
    overdue = state.tasks.filter(
      (task) => task.status !== "done" && task.dueDate !== null && task.dueDate < date,
    );
    tasksLeft = openDue.length;
    progress = dueTotal ? Math.round((dueDone / dueTotal) * 100) : 0;
  }

  const completed = new Map<string, string>();
  for (const entry of state.completions) {
    if (isoDayKey(entry.at) === date) completed.set(entry.taskId || entry.id, entry.title);
  }
  for (const task of state.tasks) {
    if (task.status === "done" && isoDayKey(task.completedAt) === date && !completed.has(task.id)) {
      completed.set(task.id, task.title);
    }
  }

  const habits = habitDoneToday(state, date);
  const dayHabits = isToday ? state.habits : state.habits.filter((habit) => habitActiveOn(habit, date));
  const habitRows: HabitRow[] = dayHabits.map((habit) => {
    const target = habitDailyTarget(habit);
    const count = habitCountOn(habit, date);
    const done = count >= target;
    const scheduled = habitIsScheduledOn(habit, date);
    const flexible = habitSchedule(habit).type === "weekly";
    return {
      habit,
      target,
      count,
      done,
      scheduled,
      flexible,
      restDay: !scheduled && !flexible && !done,
    };
  });

  const focusMinutes = isToday
    ? focusMinutesToday(state)
    : state.sessions
        .filter((session) => isoDayKey(session.endedAt) === date)
        .reduce((total, session) => total + session.minutes, 0);

  return {
    date,
    isToday,
    dueTotal,
    dueDone,
    openDue,
    early,
    overdue,
    tasksLeft,
    completedToday: completed.size,
    completedTitles: [...completed.values()],
    habits,
    habitRows,
    focusMinutes,
    progress,
    eventsCount: 0,
  };
}

export interface MorningDeadline {
  key: string;
  title: string;
  meta: string;
  task?: Task;
  important?: ImportantEvent;
}

export interface MorningPriority {
  key: string;
  title: string;
  reason: string;
  task?: Task;
  important?: ImportantEvent;
}

export interface MorningBriefing {
  dayWord: string;
  lead: string;
  schedule: TimelineItem[];
  deadlines: MorningDeadline[];
  habits: HabitRow[];
  carriedOver: Task[];
  priorities: MorningPriority[];
}

export interface EveningGoal {
  list: TaskList;
  doneToday: number;
  done: number;
  total: number;
}

export interface EveningDebrief {
  dayWord: string;
  assessment: { label: string; tone: "good" | "ok" | "low" | "none"; text: string };
  completedTitles: string[];
  incomplete: { task: Task; reason: "overdue" | "due" | "daily" }[];
  habitsDone: { name: string; done: boolean; count: number; target: number }[];
  habitLabel: string;
  focusMinutes: number;
  dueDone: number;
  dueTotal: number;
  overdueCount: number;
  goals: EveningGoal[];
  /** Open tasks due on or before this day, best candidates to move forward. */
  suggestions: Task[];
}

export function buildMorningBriefing(
  state: AppState,
  date: string,
  summary: DaySummary,
  timeline: DayTimeline,
): MorningBriefing {
  const today = todayKey();
  const dayWord = date === today ? "today" : formatWeekday(date);
  const first = timeline.items[0];
  const scheduled = timeline.items.filter((item) => !item.deadline).length;
  const deadlineCount = timeline.items.length - scheduled;
  const deadlinePart = deadlineCount > 0 ? ` and ${deadlineCount} deadline${deadlineCount === 1 ? "" : "s"}` : "";
  const lead = !first
    ? `No timed activities are scheduled ${dayWord}.`
    : scheduled === 0
      ? `${deadlineCount} deadline${deadlineCount === 1 ? "" : "s"} ${dayWord}, with no timed activities. First at ${formatTime(first.start)}: ${first.title}.`
      : `${scheduled} scheduled activit${scheduled === 1 ? "y" : "ies"}${deadlinePart} ${dayWord}. First at ${formatTime(first.start)}: ${first.title}.`;

  const openDueTasks = state.tasks
    .filter((task) => task.dueDate === date && task.status !== "done")
    .sort(
      (a, b) =>
        Number(b.kind === "assignment") - Number(a.kind === "assignment") ||
        `${a.dueTime ?? "99:99"}${a.title}`.localeCompare(`${b.dueTime ?? "99:99"}${b.title}`),
    );

  const deadlines: MorningDeadline[] = [];
  for (const task of openDueTasks) {
    deadlines.push({
      key: `task-${task.id}`,
      title: task.title,
      meta: `${task.kind === "assignment" ? "Assignment" : "Task"} due ${dayWord}${task.dueTime ? ` · ${formatTime(task.dueTime)}` : ""}`,
      task,
    });
  }
  const importantToday = state.events
    .filter((event) => event.date === date)
    .sort((a, b) => `${a.time ?? "99:99"}${a.title}`.localeCompare(`${b.time ?? "99:99"}${b.title}`));
  for (const event of importantToday) {
    deadlines.push({
      key: `important-${event.id}`,
      title: event.title,
      meta: `Important date ${dayWord}${event.time ? ` · ${formatTime(event.time)}` : ""}`,
      important: event,
    });
  }

  const carriedOver: Task[] = date <= today
    ? state.tasks
        .filter((task) => task.status !== "done" && task.dueDate !== null && task.dueDate < date)
        .sort((a, b) => `${a.dueDate}${a.dueTime ?? "99:99"}${a.title}`.localeCompare(`${b.dueDate}${b.dueTime ?? "99:99"}${b.title}`))
    : [];

  const priorities: MorningPriority[] = [];
  const seen = new Set<string>();
  const addPriority = (item: MorningPriority) => {
    if (priorities.length >= 3 || seen.has(item.key)) return;
    seen.add(item.key);
    priorities.push(item);
  };
  for (const task of carriedOver) {
    addPriority({ key: `task-${task.id}`, title: task.title, reason: "Overdue", task });
  }
  for (const task of openDueTasks.filter((item) => item.kind === "assignment")) {
    addPriority({ key: `task-${task.id}`, title: task.title, reason: "Assignment due", task });
  }
  for (const task of openDueTasks.filter((item) => item.priority === "high")) {
    addPriority({ key: `task-${task.id}`, title: task.title, reason: "High priority", task });
  }
  for (const event of importantToday) {
    addPriority({ key: `important-${event.id}`, title: event.title, reason: "Important date", important: event });
  }
  const nextTimed = timeline.items.find((item) => item.startMinutes >= currentMinutes() && item.done !== true);
  if (nextTimed && (state.tasks.some((task) => task.id === nextTimed.id) || nextTimed.source === "event")) {
    if (nextTimed.task) {
      addPriority({ key: `task-${nextTimed.task.id}`, title: nextTimed.title, reason: `Due ${formatTime(nextTimed.start)}`, task: nextTimed.task });
    }
  }
  for (const task of openDueTasks) {
    addPriority({ key: `task-${task.id}`, title: task.title, reason: "Due today", task });
  }
  for (const row of summary.habitRows.filter((item) => !item.done && !item.restDay)) {
    addPriority({
      key: `habit-${row.habit.id}`,
      title: row.habit.name,
      reason: "Habit to complete",
    });
  }

  return {
    dayWord,
    lead,
    schedule: timeline.items,
    deadlines,
    habits: summary.habitRows,
    carriedOver,
    priorities,
  };
}

export function buildEveningDebrief(
  state: AppState,
  date: string,
  summary: DaySummary,
): EveningDebrief {
  const today = todayKey();
  const dayWord = date === today ? "today" : formatWeekday(date);
  const overdueRelative = date <= today ? summary.overdue : [];

  const incomplete: EveningDebrief["incomplete"] = [];
  for (const task of overdueRelative) incomplete.push({ task, reason: "overdue" });
  for (const task of summary.openDue) incomplete.push({ task, reason: "due" });
  for (const task of summary.early) {
    if (!incomplete.some((entry) => entry.task.id === task.id)) incomplete.push({ task, reason: "daily" });
  }

  const habitLabel =
    summary.habits.total > 0
      ? `${summary.habits.done}/${summary.habits.total}`
      : summary.habits.flexibleTotal > 0
        ? `${summary.habits.flexibleDone}/${summary.habits.flexibleTotal}`
        : "—";

  const totalHabits = summary.habits.total + summary.habits.flexibleTotal;
  const doneHabits = summary.habits.done + summary.habits.flexibleDone;
  const allHabitsDone = totalHabits > 0 ? doneHabits === totalHabits : null;
  const overdueCount = overdueRelative.length;

  let assessment: EveningDebrief["assessment"];
  if (
    summary.dueTotal === 0 &&
    summary.completedToday === 0 &&
    summary.early.length === 0 &&
    overdueCount === 0 &&
    totalHabits === 0
  ) {
    assessment = {
      label: "Quiet day",
      tone: "none",
      text: `No tasks or habits were scheduled ${dayWord}, so there is no completion data to compare.`,
    };
  } else if (summary.dueTotal > 0 && summary.dueDone === summary.dueTotal && overdueCount === 0) {
    assessment = {
      label: allHabitsDone === false ? "Tasks clear" : "Complete day",
      tone: "good",
      text: `All ${summary.dueTotal} task${summary.dueTotal === 1 ? "" : "s"} due ${dayWord} ${summary.dueTotal === 1 ? "is" : "are"} complete${
        allHabitsDone === true
          ? ", and every habit scheduled is done."
          : allHabitsDone === false
            ? `. ${doneHabits} of ${totalHabits} habits are done.`
            : "."
      }`,
    };
  } else if (summary.dueTotal > 0) {
    const open = summary.dueTotal - summary.dueDone;
    assessment = {
      label: summary.progress >= 50 ? "On track" : "Still open",
      tone: summary.progress >= 50 ? "ok" : "low",
      text: `${summary.dueDone} of ${summary.dueTotal} tasks due ${dayWord} are complete. ${open} still open${
        overdueCount > 0 ? `, plus ${overdueCount} overdue from earlier` : ""
      }.`,
    };
  } else if (summary.completedToday > 0) {
    assessment = {
      label: "Progress logged",
      tone: "good",
      text: `You completed ${summary.completedToday} task${summary.completedToday === 1 ? "" : "s"} ${dayWord}${
        overdueCount > 0 ? `, with ${overdueCount} overdue task${overdueCount === 1 ? "" : "s"} still open` : ""
      }.`,
    };
  } else {
    assessment = {
      label: "Open day",
      tone: "low",
      text: `No tasks were due ${dayWord}, and none were completed.${
        overdueCount > 0 ? ` ${overdueCount} overdue task${overdueCount === 1 ? "" : "s"} still need a new date.` : ""
      }`,
    };
  }

  const goals: EveningGoal[] = state.lists
    .map((list) => {
      const doneToday = state.completions.filter(
        (entry) => entry.listId === list.id && isoDayKey(entry.at) === date,
      ).length;
      const progress = listProgress(state.tasks, list.id);
      return { list, doneToday, done: progress.done, total: progress.total };
    })
    .filter((goal) => goal.total > 0 || goal.doneToday > 0);

  const suggestions = state.tasks
    .filter((task) => task.status !== "done" && task.dueDate !== null && task.dueDate <= date)
    .sort(
      (a, b) =>
        `${a.dueDate}${a.kind === "assignment" ? "0" : "1"}${a.title}`.localeCompare(
          `${b.dueDate}${b.kind === "assignment" ? "0" : "1"}${b.title}`,
        ),
    )
    .slice(0, 4);

  return {
    dayWord,
    assessment,
    completedTitles: summary.completedTitles,
    incomplete,
    habitsDone: summary.habitRows
      .filter((row) => !row.restDay)
      .map((row) => ({ name: row.habit.name, done: row.done, count: row.count, target: row.target })),
    habitLabel,
    focusMinutes: summary.focusMinutes,
    dueDone: summary.dueDone,
    dueTotal: summary.dueTotal,
    overdueCount,
    goals,
    suggestions,
  };
}

export function nextUpCountdown(next: TimelineItem | null, nowMinutes: number, date: string): string {
  if (!next) return "";
  const today = todayKey();
  if (date === today) {
    const diff = next.startMinutes - nowMinutes;
    if (diff <= 0) return "now";
    const mins = Math.max(1, Math.round(diff));
    if (mins < 60) return `in ${mins} min`;
    const hours = Math.floor(mins / 60);
    const rest = mins % 60;
    return rest === 0 ? `in ${hours}h` : `in ${hours}h ${rest}m`;
  }
  return date > today ? relativeDay(date) : "";
}

export function briefingScheduleTime(item: TimelineItem): string {
  if (item.end) return `${formatTime(item.start)} – ${formatTime(item.end)}`;
  return formatTime(item.start);
}

