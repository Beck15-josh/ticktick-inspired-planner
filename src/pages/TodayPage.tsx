import { useEffect, useMemo, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import type { Habit, ImportantEvent, Task } from "../types";
import type { ExternalEvent } from "../calendar/types";
import { useApp } from "../state/AppContext";
import { calendarTaskMap, todayOverview } from "../state/selectors";
import { useCalendar } from "../calendar/CalendarContext";
import { useTaskDialog } from "../components/TaskDialog";
import { useToast } from "../components/Toast";
import { Icon } from "../components/Icon";
import { QuickAdd } from "../components/QuickAdd";
import { TaskViews } from "../components/task/TaskViews";
import { TodayQuickActions } from "../components/TodayQuickActions";
import { SelectDaySheet } from "../components/SelectDaySheet";
import { EventDialog } from "../components/calendar/EventDialog";
import { ImportantEventDialog } from "../components/calendar/ImportantEventDialog";
import { DailyTimeline } from "../components/dashboard/DailyTimeline";
import { BriefingCard } from "../components/dashboard/BriefingCard";
import {
  buildDaySummary,
  buildEveningDebrief,
  buildMorningBriefing,
  buildTimeline,
  currentMinutes,
  type AllDayItem,
  type TimelineItem,
} from "../lib/commandCenter";
import {
  habitCanCheckInOn,
  habitCountOn,
  habitDailyTarget,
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

  // One list for Today: overdue first, then today's open work, then daily-until-due.
  const planTasks = useMemo(
    () =>
      isToday
        ? [...overview.overdue, ...sortByTime(overview.openDueToday), ...sortByTime(overview.early)]
        : dayTasks,
    [isToday, overview, dayTasks],
  );

  // One daily progress value: tasks completed versus tasks still left.
  // Today counts every task completed today, so finishing overdue work still shows progress.
  const doneCount = isToday
    ? summary.completedToday
    : planTasks.filter((task) => task.status === "done").length;
  const leftCount = isToday
    ? planTasks.length
    : planTasks.filter((task) => task.status !== "done").length;
  const totalCount = doneCount + leftCount;
  const progressPercent = totalCount ? Math.round((doneCount / totalCount) * 100) : 0;

  const habitRows = useMemo(
    () => summary.habitRows.filter((row) => !row.restDay),
    [summary.habitRows],
  );
  const habitsDone = habitRows.filter((row) => row.done).length;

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
        habitRows.some((row) => row.habit.id === habit.id && row.scheduled) ||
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

  const taskAddDefaults = useMemo(() => ({ dueDate: selectedDate }), [selectedDate]);
  const dayLabel = isToday ? "today" : relativeDay(selectedDate);

  return (
    <div className="td-page">
      <section className={cx("today-hero td-hero", `scenery-${state.settings.scenery}`)} aria-label="Today scenery">
        <div className="today-hero-art" aria-hidden="true">
          <span className="hero-sun" />
          <span className="hero-sun-glow" />
          <svg viewBox="0 0 390 240" preserveAspectRatio="none">
            <polygon
              className="hero-mountain far"
              points="0,170 48,108 96,146 146,84 196,140 246,92 300,142 344,104 390,134 390,240 0,240"
            />
            <polygon
              className="hero-mountain mid"
              points="0,192 54,132 104,168 152,118 206,168 264,122 320,168 362,138 390,158 390,240 0,240"
            />
            <path
              className="hero-pines"
              d="M6 198l8-24 8 24zM26 199l9-28 9 28zM48 198l7-20 7 20zM66 199l9-26 9 26zM90 198l8-22 8 22zM114 198l7-18 7 18zM132 199l9-25 9 25zM156 198l8-21 8 21zM178 198l7-19 7 19zM198 199l9-26 9 26zM222 198l7-20 7 20zM242 198l8-24 8 24zM266 198l8-21 8 21zM290 198l7-19 7 19zM308 199l9-26 9 26zM334 198l8-22 8 22zM358 198l7-20 7 20zM378 199l8-25 8 25z"
            />
            <path
              className="hero-ridge"
              d="M0 190c54-10 98 6 152 2 58-4 96-14 150-6 34 5 58 4 88-2v56H0v-50Z"
            />
            <path
              className="hero-pines front"
              d="M10 214l10-30 10 30zM40 215l11-34 11 34zM78 214l9-26 9 26zM106 215l12-32 12 32zM146 214l9-25 9 25zM174 214l10-29 10 29zM206 215l12-34 12 34zM244 214l9-25 9 25zM270 214l11-31 11 31zM306 214l10-28 10 28zM338 215l12-34 12 34zM374 214l8-25 8 25z"
            />
            <path className="hero-ground" d="M0 211c68-10 122 4 190 0 68-4 122-10 200-2v31H0v-29Z" />
          </svg>
        </div>
        <div className="td-hero-inner">
          <header className="td-head">
            <div className="td-head-row">
              <p className="td-hello">{greeting()}</p>
              <div className="td-head-actions">
                <button type="button" onClick={openMobileNav} aria-label="Open all sections">
                  <Icon name="menu" size={19} />
                </button>
                <button type="button" onClick={() => setPickerOpen(true)} aria-label="Select day">
                  <Icon name="calendar" size={19} />
                </button>
                <button type="button" onClick={openSearchPalette} aria-label="Search">
                  <Icon name="search" size={19} />
                </button>
              </div>
            </div>
            <h1>{formatLongDate(selectedDate)}</h1>
            {!isToday ? (
              <div className="td-head-sub">
                <span className="td-back-chip">{relativeDay(selectedDate)}</span>
                <button type="button" className="td-link" onClick={() => setSelectedDate(today)}>
                  Back to today
                </button>
              </div>
            ) : null}
          </header>
        </div>
      </section>

      <div className="done-date-strip td-strip" role="group" aria-label="Days this week">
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

      <section className="td-overview" aria-label="Today overview">
        <div className="td-overview-line">
          <p>
            {totalCount > 0 ? (
              <>
                <strong>{doneCount}</strong> of {totalCount} tasks done
              </>
            ) : (
              <>{isToday ? "No tasks today" : `No tasks for ${dayLabel}`}</>
            )}
          </p>
          {totalCount > 0 ? (
            <span>{leftCount === 0 ? "All done" : `${leftCount} left`}</span>
          ) : null}
        </div>
        <div
          className="td-progress"
          role="progressbar"
          aria-label="Daily task progress"
          aria-valuemin={0}
          aria-valuemax={totalCount || 1}
          aria-valuenow={doneCount}
        >
          <span style={{ width: `${progressPercent}%` }} />
        </div>
      </section>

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

      <section className="td-section td-tasks" aria-label="Tasks">
        <header className="td-section-head">
          <h2>Tasks</h2>
          <button type="button" className="td-add-btn" onClick={() => openNew({ dueDate: selectedDate })}>
            <Icon name="plus" size={14} /> Add
          </button>
        </header>
        <div className="td-quickadd">
          <QuickAdd
            dueDate={selectedDate}
            placeholder={isToday ? "Add a task for today…" : "Add a task for this day…"}
          />
        </div>
        <TaskViews
          tasks={planTasks}
          showList
          earlyInToday={isToday}
          emptyTitle={isToday ? "Nothing to do today" : "Nothing scheduled"}
          emptyHint={
            isToday
              ? "Add a task or an assignment above. Overdue work will show here too."
              : "Add a task for this day, or pick another date above."
          }
          addDefaults={taskAddDefaults}
        />
      </section>

      <section className="td-section td-habits" aria-label="Habits">
        <header className="td-section-head">
          <h2>Habits</h2>
          <span className="td-section-meta">
            {habitRows.length > 0 ? `${habitsDone} of ${habitRows.length} done` : "None scheduled"}
          </span>
          <Link to="/habits" className="td-link">
            All habits
          </Link>
        </header>
        {habitRows.length > 0 ? (
          <ul className="td-habit-list">
            {habitRows.map((row) => {
              const { habit, target, count, done, scheduled, flexible } = row;
              const canCheck =
                selectedDate <= today &&
                habitCanCheckInOn(habit, selectedDate) &&
                (isToday || scheduled || flexible || done);
              return (
                <li key={habit.id} className={cx("td-habit-row", done && "is-done")}>
                  <button
                    type="button"
                    className={cx("td-check td-habit-check", done && "is-done")}
                    disabled={!canCheck}
                    aria-pressed={done}
                    aria-label={
                      done
                        ? `Reset ${habit.name} for ${isToday ? "today" : relativeDay(selectedDate)}`
                        : `Progress ${habit.name}, ${count} of ${target}`
                    }
                    onClick={() => toggleHabit(habit)}
                  >
                    <span className="td-check-inner">
                      <Icon name="check" size={13} />
                    </span>
                  </button>
                  <button type="button" className="td-habit-main" onClick={() => navigate("/habits")}>
                    <span className="td-habit-name">{habit.name}</span>
                    {habit.time ? <span className="td-habit-time">{formatTime(habit.time)}</span> : null}
                  </button>
                  <span className="td-habit-count">{done ? "Done" : target > 1 ? `${count}/${target}` : ""}</span>
                </li>
              );
            })}
          </ul>
        ) : (
          <div className="td-empty is-compact">
            <Icon name="sprout" size={17} />
            <p>
              <strong>No habits scheduled</strong>
              <span>Add a habit to build a steady routine.</span>
            </p>
            <Link to="/habits" className="td-link">
              Open habits
            </Link>
          </div>
        )}
      </section>

      <BriefingCard
        isToday={isToday}
        morning={morning}
        evening={evening}
        next={timeline.next}
        onOpenItem={handleOpenItem}
        onOpenTask={(task) => openTask(task.id)}
        onOpenImportant={openImportant}
        onMoveTask={moveTask}
      />

      <div className="td-quick-slot">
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
