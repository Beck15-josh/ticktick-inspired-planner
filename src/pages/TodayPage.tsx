import { useEffect, useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import type { Habit, ImportantEvent, Task } from "../types";
import type { ExternalEvent } from "../calendar/types";
import { useApp } from "../state/AppContext";
import { calendarTaskMap, listProgress, todayOverview, upcomingTasks } from "../state/selectors";
import { useCalendar } from "../calendar/CalendarContext";
import { useTaskDialog } from "../components/TaskDialog";
import { useToast } from "../components/Toast";
import { Icon } from "../components/Icon";
import { Ring } from "../components/Ring";
import { QuickAdd } from "../components/QuickAdd";
import { TaskViews } from "../components/task/TaskViews";
import { TodayQuickActions } from "../components/TodayQuickActions";
import { SelectDaySheet } from "../components/SelectDaySheet";
import { EventDialog } from "../components/calendar/EventDialog";
import { ImportantEventDialog } from "../components/calendar/ImportantEventDialog";
import { DailyTimeline } from "../components/dashboard/DailyTimeline";
import { BriefingCard } from "../components/dashboard/BriefingCard";
import {
  DeadlinesWidget,
  FocusWidget,
  GoalsWidget,
  HabitsWidget,
  ImportantWidget,
} from "../components/dashboard/DashboardWidgets";
import {
  CATEGORY_META,
  buildDaySummary,
  buildEveningDebrief,
  buildMorningBriefing,
  buildTimeline,
  currentMinutes,
  nextUpCountdown,
  type AllDayItem,
  type TimelineItem,
} from "../lib/commandCenter";
import {
  habitCanCheckInOn,
  habitCountOn,
  habitDailyTarget,
  habitIsScheduledOn,
  habitSchedule,
} from "../lib/habits";
import {
  addDays,
  dayNumber,
  formatDate,
  formatLongDate,
  formatTime,
  formatWeekday,
  greeting,
  relativeDay,
  todayKey,
  weekDays,
} from "../lib/date";
import { completionMessage } from "../lib/taskText";
import { sortByTime } from "../lib/recurrence";
import { openMobileNav, openSearchPalette } from "../lib/uiEvents";
import { cx } from "../lib/utils";

type TodayLayout = "stacked" | "compact";
const LAYOUT_KEY = "tempo.todayLayout";

function initialLayout(): TodayLayout {
  try {
    const param = new URLSearchParams(window.location.search).get("layout");
    if (param === "compact" || param === "stacked") return param;
    const saved = window.localStorage.getItem(LAYOUT_KEY);
    if (saved === "compact" || saved === "stacked") return saved;
  } catch {
    // Storage can be blocked. Fall back to the stacked layout.
  }
  return "stacked";
}

function useNowMinutes(): number {
  const [now, setNow] = useState(currentMinutes);
  useEffect(() => {
    const tick = () => setNow(currentMinutes());
    const timer = window.setInterval(tick, 30_000);
    const onVisible = () => {
      if (document.visibilityState === "visible") tick();
    };
    document.addEventListener("visibilitychange", onVisible);
    return () => {
      window.clearInterval(timer);
      document.removeEventListener("visibilitychange", onVisible);
    };
  }, []);
  return now;
}

export function TodayPage() {
  const today = todayKey();
  const { state, dispatch } = useApp();
  const { eventsOnDate } = useCalendar();
  const { openTask, openNew } = useTaskDialog();
  const { notify } = useToast();
  const navigate = useNavigate();
  const nowMinutes = useNowMinutes();

  const [selectedDate, setSelectedDate] = useState(today);
  const [layout, setLayout] = useState<TodayLayout>(initialLayout);
  const [pickerOpen, setPickerOpen] = useState(false);
  const [eventDetail, setEventDetail] = useState<ExternalEvent | null>(null);
  const [importantDetail, setImportantDetail] = useState<{ event?: ImportantEvent; date: string } | null>(null);

  const isToday = selectedDate === today;

  const stripDays = useMemo(
    () => weekDays(selectedDate, state.settings.weekStartsOn),
    [selectedDate, state.settings.weekStartsOn],
  );

  const calendarEvents = useMemo(() => eventsOnDate(selectedDate), [eventsOnDate, selectedDate]);

  const timeline = useMemo(
    () => buildTimeline({ state, date: selectedDate, events: calendarEvents, nowMinutes, isToday }),
    [state, selectedDate, calendarEvents, nowMinutes, isToday],
  );

  const summary = useMemo(() => buildDaySummary(state, selectedDate), [state, selectedDate]);
  const overview = useMemo(() => todayOverview(state, today), [state, today]);

  const morning = useMemo(
    () => buildMorningBriefing(state, selectedDate, summary, timeline),
    [state, selectedDate, summary, timeline],
  );
  const evening = useMemo(
    () => (selectedDate <= today ? buildEveningDebrief(state, selectedDate, summary) : null),
    [state, selectedDate, summary, today],
  );

  const dayTasks = useMemo(() => {
    const map = calendarTaskMap(state.tasks, [selectedDate], today);
    const due = map.get(selectedDate) ?? [];
    if (selectedDate !== today) return due;
    const overdue = state.tasks.filter(
      (task) =>
        task.status !== "done" &&
        task.dueDate !== null &&
        task.dueDate < today &&
        !due.some((item) => item.id === task.id),
    );
    return [...overdue, ...due];
  }, [state.tasks, selectedDate, today]);

  const planTasks = useMemo(
    () =>
      isToday
        ? [...overview.overdue, ...sortByTime(overview.openDueToday), ...sortByTime(overview.early)]
        : dayTasks,
    [isToday, overview, dayTasks],
  );

  const upcomingImportant = useMemo(() => {
    const from = selectedDate >= today ? selectedDate : today;
    return state.events
      .filter((item) => item.date >= from)
      .sort((a, b) =>
        `${a.date}${a.time ?? ""}${a.title}`.localeCompare(`${b.date}${b.time ?? ""}${b.title}`),
      );
  }, [state.events, selectedDate, today]);

  const nextDeadlines = useMemo(() => upcomingTasks(state), [state]);
  const goalProgress = useMemo(
    () =>
      state.lists.map((list) => {
        const progress = listProgress(state.tasks, list.id);
        return { listId: list.id, done: progress.done, total: progress.total };
      }),
    [state.lists, state.tasks],
  );

  const toggleTask = (task: Task) => {
    const wasDone = task.status === "done";
    dispatch({ type: "task/toggle", id: task.id });
    if (wasDone) {
      notify(task.kind === "assignment" ? "Assignment reopened" : "Task reopened");
    } else {
      notify(completionMessage(task), { tone: "success" });
    }
  };

  const toggleHabit = (habit: Habit) => {
    const target = habitDailyTarget(habit);
    const count = habitCountOn(habit, selectedDate);
    const done = count >= target;
    const canCheck =
      selectedDate <= today &&
      habitCanCheckInOn(habit, selectedDate) &&
      (isToday ||
        habitIsScheduledOn(habit, selectedDate) ||
        habitSchedule(habit).type === "weekly" ||
        done);
    if (!canCheck) return;
    dispatch({ type: "habit/count", id: habit.id, date: selectedDate });
    if (done) {
      notify(`${habit.name} reset for ${isToday ? "today" : formatDate(selectedDate)}`);
    } else if (count + 1 >= target) {
      notify(`${habit.name} done`, { tone: "success" });
    } else {
      notify(`${habit.name} ${count + 1}/${target}`);
    }
  };

  const moveTask = (task: Task, days: number) => {
    const next = addDays(today, days);
    dispatch({ type: "task/update", id: task.id, patch: { dueDate: next } });
    notify(`Moved to ${relativeDay(next)} · ${formatDate(next)}`, { tone: "success" });
  };

  const chooseLayout = (next: TodayLayout) => {
    setLayout(next);
    try {
      window.localStorage.setItem(LAYOUT_KEY, next);
    } catch {
      // Ignore blocked storage.
    }
  };

  const openImportant = (event: ImportantEvent) => {
    setImportantDetail({ event, date: event.date });
  };

  const handleOpenItem = (item: TimelineItem) => {
    if (item.source === "event" && item.event) setEventDetail(item.event);
    else if (item.source === "task" && item.task) openTask(item.task.id);
    else if (item.source === "habit") navigate("/habits");
    else if (item.source === "important" && item.important) openImportant(item.important);
  };

  const handleOpenAllDay = (item: AllDayItem) => {
    if (item.source === "event" && item.event) setEventDetail(item.event);
    else if (item.source === "important" && item.important) openImportant(item.important);
  };

  const activityCount = timeline.items.length + timeline.allDay.length;
  const habitStat = summary.habits.total
    ? `${summary.habits.done}/${summary.habits.total}`
    : summary.habits.flexibleTotal
      ? `${summary.habits.flexibleDone}/${summary.habits.flexibleTotal}`
      : "—";
  const headParts = [
    `${activityCount} ${activityCount === 1 ? "activity" : "activities"}`,
    `${summary.tasksLeft} task${summary.tasksLeft === 1 ? "" : "s"} left`,
  ];
  if (habitStat !== "—") headParts.push(`${habitStat} habits`);

  const next = timeline.next;
  const nextMeta = next ? nextUpCountdown(next, nowMinutes, selectedDate) : "";
  const nextEmpty = isToday
    ? timeline.items.length > 0
      ? "No more timed activities today"
      : "No timed activities scheduled today"
    : selectedDate < today
      ? "This day has passed"
      : "No timed activities scheduled";

  const taskAddDefaults = useMemo(() => ({ dueDate: selectedDate }), [selectedDate]);

  return (
    <div className="cc-page" data-layout={layout}>
      <header className="cc-head">
        <div className="cc-head-row">
          <p className="cc-hello">{greeting()}</p>
          <div className="cc-head-actions">
            <button type="button" onClick={openMobileNav} aria-label="Open all sections">
              <Icon name="menu" size={20} />
            </button>
            <button type="button" onClick={() => setPickerOpen(true)} aria-label="Select day">
              <Icon name="calendar" size={20} />
            </button>
            <button type="button" onClick={openSearchPalette} aria-label="Search">
              <Icon name="search" size={20} />
            </button>
          </div>
        </div>
        <h1>{formatLongDate(selectedDate)}</h1>
        <div className="cc-head-sub">
          {!isToday ? (
            <>
              <span className="cc-back-chip">{relativeDay(selectedDate)}</span>
              <button type="button" className="cc-textbtn" onClick={() => setSelectedDate(today)}>
                Back to today
              </button>
            </>
          ) : null}
          <span>{headParts.join(" · ")}</span>
        </div>
        <div className="cc-layout-bar" role="group" aria-label="Today layout">
          <span className="cc-layout-label">Layout</span>
          <div className="cc-seg">
            <button
              type="button"
              aria-pressed={layout === "stacked"}
              className={cx(layout === "stacked" && "is-active")}
              onClick={() => chooseLayout("stacked")}
            >
              List
            </button>
            <button
              type="button"
              aria-pressed={layout === "compact"}
              className={cx(layout === "compact" && "is-active")}
              onClick={() => chooseLayout("compact")}
            >
              Side by side
            </button>
          </div>
        </div>
      </header>

      <div className="done-date-strip cc-strip" role="group" aria-label="Days this week">
        {stripDays.map((day) => (
          <button
            key={day}
            type="button"
            className={cx(
              "date-tile",
              day === selectedDate && "is-selected",
              day === today && "is-today",
            )}
            aria-pressed={day === selectedDate}
            aria-label={formatDate(day)}
            onClick={() => setSelectedDate(day)}
          >
            <span className="date-tile-day">{formatWeekday(day)}</span>
            <span className="date-tile-num">{dayNumber(day)}</span>
          </button>
        ))}
      </div>

      <section className="cc-glance" aria-label="Day at a glance">
        <div className="cc-glance-top">
          <Ring progress={summary.progress / 100} size={64} stroke={6}>
            <span className="cc-ring-text">
              <strong>{summary.dueTotal ? `${summary.progress}%` : "—"}</strong>
              <small>done</small>
            </span>
          </Ring>
          <div className="cc-stats">
            <div className="cc-stat" title="Tasks remaining">
              <span>Left</span>
              <strong>{summary.tasksLeft}</strong>
            </div>
            <div className="cc-stat" title="Tasks completed">
              <span>Done</span>
              <strong>{summary.completedToday}</strong>
            </div>
            <div className="cc-stat" title="Habits done">
              <span>Habits</span>
              <strong>{habitStat}</strong>
            </div>
            <div className="cc-stat" title="Focus minutes">
              <span>Focus</span>
              <strong>{summary.focusMinutes}m</strong>
            </div>
          </div>
        </div>
        <div className="cc-glance-note">
          <span>
            {summary.dueTotal > 0
              ? `${summary.dueDone} of ${summary.dueTotal} due ${isToday ? "today" : relativeDay(selectedDate)} done`
              : `No tasks due ${isToday ? "today" : relativeDay(selectedDate)}`}
          </span>
          {summary.overdue.length > 0 ? (
            <span className="cc-glance-overdue">{summary.overdue.length} overdue</span>
          ) : null}
          {summary.early.length > 0 ? <span>{summary.early.length} daily until due</span> : null}
        </div>
        {next ? (
          <button
            type="button"
            className="cc-nextup"
            data-cat={next.category}
            onClick={() => handleOpenItem(next)}
          >
            <span className="cc-nextup-mark" aria-hidden="true">
              <Icon name={CATEGORY_META[next.category].icon} size={15} />
            </span>
            <span className="cc-nextup-copy">
              <span className="cc-nextup-label">Next up</span>
              <strong>{next.title}</strong>
            </span>
            <span className="cc-nextup-time">
              <strong>
                {formatTime(next.start)}
                {next.end ? `–${formatTime(next.end)}` : next.deadline ? " due" : ""}
              </strong>
              {nextMeta ? <small>{nextMeta}</small> : null}
            </span>
            <Icon name="chevronRight" size={15} />
          </button>
        ) : (
          <div className="cc-nextup is-empty">
            <span className="cc-nextup-mark" aria-hidden="true">
              <Icon name="checkCircle" size={15} />
            </span>
            <span className="cc-nextup-copy">
              <span className="cc-nextup-label">Next up</span>
              <strong>{nextEmpty}</strong>
            </span>
          </div>
        )}
      </section>

      <section className="cc-quickadd" aria-label="Quick add">
        <QuickAdd
          dueDate={selectedDate}
          placeholder={isToday ? "Add something for today…" : "Add something for this day…"}
        />
      </section>

      <div className="cc-grid">
        <section className="cc-card cc-tasks" aria-label="Tasks and assignments">
          <header className="cc-card-head">
            <div className="cc-card-head-main">
              <h2>Tasks &amp; assignments</h2>
              <span className="cc-card-sub">
                {isToday ? "Today" : relativeDay(selectedDate)} · {planTasks.length} item
                {planTasks.length === 1 ? "" : "s"}
              </span>
            </div>
            <div className="cc-head-tools">
              <button type="button" className="cc-btn is-small" onClick={() => openNew({ dueDate: selectedDate })}>
                <Icon name="plus" size={13} /> Add
              </button>
            </div>
          </header>
          <TaskViews
            tasks={planTasks}
            showList
            earlyInToday={isToday}
            emptyTitle={isToday ? "Today is clear" : "Nothing scheduled"}
            emptyHint={
              isToday
                ? "Nothing is due today. Add a task or an assignment, or take a break."
                : "Add a task for this day, or pick another date above."
            }
            addDefaults={taskAddDefaults}
          />
        </section>

        <ImportantWidget
          events={upcomingImportant}
          onOpen={(event) => openImportant(event)}
          onAdd={() => setImportantDetail({ date: selectedDate })}
        />
        <HabitsWidget
          date={selectedDate}
          isToday={isToday}
          rows={summary.habitRows}
          summary={summary.habits}
          weekStartsOn={state.settings.weekStartsOn}
          onToggle={toggleHabit}
        />
        <DeadlinesWidget
          tasks={nextDeadlines}
          lists={state.lists}
          onOpenTask={(task) => openTask(task.id)}
        />
        <GoalsWidget lists={state.lists} progress={goalProgress} />

        <DailyTimeline
          date={selectedDate}
          isToday={isToday}
          nowMinutes={nowMinutes}
          items={timeline.items}
          allDay={timeline.allDay}
          onOpenItem={handleOpenItem}
          onOpenAllDay={handleOpenAllDay}
          onToggleTask={toggleTask}
          onToggleHabit={toggleHabit}
        />

        <FocusWidget
          focusMinutes={summary.focusMinutes}
          sessionMinutes={state.settings.focusMinutes}
        />

        <BriefingCard
          isToday={isToday}
          morning={morning}
          evening={evening}
          onOpenItem={handleOpenItem}
          onOpenTask={(task) => openTask(task.id)}
          onOpenImportant={openImportant}
          onMoveTask={moveTask}
        />
      </div>

      <div className="cc-quick-slot">
        <TodayQuickActions dueDate={selectedDate} />
      </div>

      <SelectDaySheet
        open={pickerOpen}
        selected={selectedDate}
        onSelect={setSelectedDate}
        onClose={() => setPickerOpen(false)}
        onOpenCalendar={() => navigate("/calendar")}
      />
      {eventDetail ? <EventDialog event={eventDetail} onClose={() => setEventDetail(null)} /> : null}
      {importantDetail ? (
        <ImportantEventDialog
          event={importantDetail.event}
          defaultDate={importantDetail.date}
          onClose={() => setImportantDetail(null)}
        />
      ) : null}
    </div>
  );
}
