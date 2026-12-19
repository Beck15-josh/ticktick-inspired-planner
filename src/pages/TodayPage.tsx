import { useEffect, useMemo, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import type { ImportantEvent } from "../types";
import type { ExternalEvent } from "../calendar/types";
import { useApp } from "../state/AppContext";
import {
  calendarTaskMap,
  focusMinutesToday,
  habitDoneToday,
  todayOverview,
  upcomingTasks,
} from "../state/selectors";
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
import { eventTimeLabel } from "../components/calendar/EventItem";
import {
  habitCanCheckInOn,
  habitIsScheduledOn,
  habitSchedule,
  habitScheduleLabel,
  habitCountOn,
  habitDailyTarget,
  habitWeekProgress,
} from "../lib/habits";
import { habitIconName } from "../lib/entityIcons";
import {
  dayNumber,
  formatDate,
  formatLongDate,
  formatTime,
  formatWeekday,
  relativeDay,
  todayKey,
  weekDays,
} from "../lib/date";
import { habitTimeIcon } from "../lib/done";
import { openMobileNav, openSearchPalette, openYearReview } from "../lib/uiEvents";
import { sortByTime } from "../lib/recurrence";
import { cx } from "../lib/utils";

const MONTH_SHORT = new Intl.DateTimeFormat(undefined, { month: "short" });

function monthAbbrev(key: string): string {
  const [y, m, d] = key.split("-").map(Number);
  return MONTH_SHORT.format(new Date(y, m - 1, d));
}

export function TodayPage() {
  const today = todayKey();
  const { state, dispatch } = useApp();
  const { eventsOnDate } = useCalendar();
  const { openTask } = useTaskDialog();
  const { notify } = useToast();
  const navigate = useNavigate();

  const [selectedDate, setSelectedDate] = useState(today);
  const [pickerOpen, setPickerOpen] = useState(false);
  const [eventsOpen, setEventsOpen] = useState(true);
  const [importantOpen, setImportantOpen] = useState(true);
  const [showAllImportant, setShowAllImportant] = useState(false);
  const [habitsOpen, setHabitsOpen] = useState(true);
  const [planOpen, setPlanOpen] = useState(true);
  const [showAllEvents, setShowAllEvents] = useState(false);
  const [eventDetail, setEventDetail] = useState<ExternalEvent | null>(null);
  const [importantDetail, setImportantDetail] = useState<{ event?: ImportantEvent; date: string } | null>(null);

  useEffect(() => {
    setShowAllEvents(false);
    setShowAllImportant(false);
  }, [selectedDate]);

  const stripDays = useMemo(
    () => weekDays(selectedDate, state.settings.weekStartsOn),
    [selectedDate, state.settings.weekStartsOn],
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

  const calendarEvents = useMemo(() => eventsOnDate(selectedDate), [eventsOnDate, selectedDate]);

  const sortedEvents = useMemo(() => {
    const list = [...calendarEvents];
    list.sort((a, b) => {
      const aAllDay = a.allDay || !a.startTime;
      const bAllDay = b.allDay || !b.startTime;
      if (aAllDay !== bAllDay) return aAllDay ? -1 : 1;
      return `${a.startTime ?? ""}${a.title}`.localeCompare(`${b.startTime ?? ""}${b.title}`);
    });
    return list;
  }, [calendarEvents]);

  const visibleEvents = showAllEvents ? sortedEvents : sortedEvents.slice(0, 4);

  const upcomingImportant = useMemo(
    () =>
      state.events
        .filter((item) => item.date >= selectedDate)
        .sort((a, b) => `${a.date}${a.time ?? ""}${a.title}`.localeCompare(`${b.date}${b.time ?? ""}${b.title}`)),
    [state.events, selectedDate],
  );

  const visibleImportant = showAllImportant ? upcomingImportant : upcomingImportant.slice(0, 4);

  const dayHabits = useMemo(() => {
    if (selectedDate === today) return state.habits;
    return state.habits.filter(
      (habit) =>
        habitIsScheduledOn(habit, selectedDate) ||
        habitSchedule(habit).type === "weekly" ||
        habit.log.includes(selectedDate),
    );
  }, [state.habits, selectedDate, today]);

  const toggleHabit = (habit: (typeof state.habits)[number]) => {
    const target = habitDailyTarget(habit);
    const count = habitCountOn(habit, selectedDate);
    const done = count >= target;
    const canCheck =
      selectedDate <= today &&
      habitCanCheckInOn(habit, selectedDate) &&
      (selectedDate === today || habitIsScheduledOn(habit, selectedDate) || habitSchedule(habit).type === "weekly" || done);
    if (!canCheck) return;
    dispatch({ type: "habit/count", id: habit.id, date: selectedDate });
    if (done) {
      notify(`${habit.name} reset for ${selectedDate === today ? "today" : formatDate(selectedDate)}`);
    } else if (count + 1 >= target) {
      notify(`${habit.name} done`, { tone: "success" });
    } else {
      notify(`${habit.name} ${count + 1}/${target}`);
    }
  };

  const overview = useMemo(() => todayOverview(state, today), [state, today]);
  const focusToday = useMemo(() => focusMinutesToday(state), [state]);
  const habitsToday = useMemo(() => habitDoneToday(state, today), [state, today]);
  const todayTasksForViews = useMemo(
    () => [...overview.overdue, ...sortByTime(overview.openDueToday), ...sortByTime(overview.early)],
    [overview],
  );
  const planTasks = selectedDate === today ? todayTasksForViews : dayTasks;
  const taskAddDefaults = useMemo(() => ({ dueDate: selectedDate }), [selectedDate]);
  const nextDeadlines = useMemo(() => upcomingTasks(state).slice(0, 4), [state]);

  const year = String(new Date().getFullYear());

  return (
    <div className="today-page">
      <section className={cx("today-hero", `scenery-${state.settings.scenery}`)}>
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
        <div className="today-hero-content">
          <div className="today-hero-top">
            <div className="today-hero-title">
              <h1>
                <button type="button" onClick={() => setSelectedDate(today)} aria-label="Back to today">
                  Today
                </button>
              </h1>
              <p className="today-hero-date">
                {selectedDate === today ? formatLongDate(today) : formatLongDate(selectedDate)}
              </p>
            </div>
            <div className="today-hero-actions">
              <button type="button" onClick={openMobileNav} aria-label="Open all sections">
                <Icon name="menu" size={22} />
              </button>
              <button type="button" onClick={() => setPickerOpen(true)} aria-label="Select day">
                <Icon name="calendar" size={22} />
              </button>
              <button type="button" onClick={openSearchPalette} aria-label="Search">
                <Icon name="search" size={22} />
              </button>
            </div>
          </div>
          <div className="today-hero-promos">
            <button type="button" className="hero-promo is-year" onClick={openYearReview}>
              <Icon name="sparkle" size={14} />
              <span>My {year}</span>
            </button>
            <button type="button" className="hero-promo is-flow" onClick={() => navigate("/focus")}>
              <span className="hero-flow-dot" aria-hidden="true">
                <Icon name="timer" size={12} />
              </span>
              <span>Flow timer</span>
            </button>
          </div>
        </div>
      </section>

      <div className="today-body">
        <div className="done-date-strip" role="group" aria-label="Days this week">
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

        <section className="today-overview-card" aria-label="Quick add and today's progress">
          <QuickAdd
            dueDate={selectedDate}
            placeholder={selectedDate === today ? "Add something for today…" : "Add something for this day…"}
          />
          <div className="today-meter" role="group" aria-label="Today's progress">
            <div className="today-meter-top">
              <span className="today-meter-label">Daily progress</span>
              <span className="today-meter-fraction">
                {overview.total ? `${overview.done} of ${overview.total} done · ${overview.progress}%` : "Nothing scheduled today"}
              </span>
            </div>
            <div
              className="today-meter-track"
              role="progressbar"
              aria-label="Today's scheduled tasks completed"
              aria-valuemin={0}
              aria-valuemax={Math.max(overview.total, 1)}
              aria-valuenow={overview.total ? overview.done : 0}
              aria-valuetext={
                overview.total ? `${overview.done} of ${overview.total} scheduled tasks completed` : "Nothing scheduled today"
              }
            >
              <span style={{ width: `${overview.progress}%` }} />
            </div>
            <div className="today-meter-copy">
              <span className="today-meter-stat">
                <strong>{overview.openDueToday.length}</strong> due today
              </span>
              {overview.early.length > 0 ? (
                <span className="today-meter-stat">
                  <strong>{overview.early.length}</strong> daily until due
                </span>
              ) : null}
              <span className={cx("today-meter-stat", overview.overdue.length > 0 && "is-overdue")}>
                <strong>{overview.overdue.length}</strong> overdue
              </span>
              <span className="today-meter-stat">
                <strong>{overview.completedToday}</strong> completed today
              </span>
            </div>
          </div>
        </section>

        <section className="done-section today-plan-section" aria-label="Task views">
          <header className="done-section-head">
            <div className="done-section-title">
              <h2>TASKS</h2>
              {selectedDate !== today ? <span className="done-selected-note">{formatWeekday(selectedDate)}</span> : null}
            </div>
            <button
              type="button"
              className="done-section-toggle"
              aria-expanded={planOpen}
              aria-label={planOpen ? "Collapse tasks" : "Expand tasks"}
              onClick={() => setPlanOpen((value) => !value)}
            >
              <Icon name="chevronDown" size={22} className={cx(!planOpen && "is-collapsed")} />
            </button>
          </header>
          {planOpen ? (
            <div className="done-section-body today-plan-body">
              <TaskViews
                tasks={planTasks}
                showList
                earlyInToday={selectedDate === today}
                emptyTitle={selectedDate === today ? "Today is clear" : "Nothing scheduled"}
                emptyHint={
                  selectedDate === today
                    ? "Nothing is due today. Add a task or an assignment, or take a break."
                    : "Add a task for this day, or pick another date above."
                }
                addDefaults={taskAddDefaults}
              />
            </div>
          ) : null}
        </section>

        <section className="done-section today-important-section" aria-label="Tests and important dates">
          <header className="done-section-head">
            <div className="done-section-title">
              <h2>TESTS &amp; IMPORTANT DATES</h2>
            </div>
            <div className="today-important-actions">
              <button
                type="button"
                className="btn btn-ghost btn-sm today-important-add"
                onClick={() => setImportantDetail({ date: selectedDate })}
              >
                <Icon name="plus" size={14} /> Add
              </button>
              <button
                type="button"
                className="done-section-toggle"
                aria-expanded={importantOpen}
                aria-label={importantOpen ? "Collapse tests and important dates" : "Expand tests and important dates"}
                onClick={() => setImportantOpen((value) => !value)}
              >
                <Icon name="chevronDown" size={22} className={cx(!importantOpen && "is-collapsed")} />
              </button>
            </div>
          </header>
          {importantOpen ? (
            <div className="done-section-body">
              {visibleImportant.length > 0 ? (
                <ul className="today-important-list">
                  {visibleImportant.map((item) => (
                    <li key={item.id}>
                      <button
                        type="button"
                        className="today-important-row"
                        onClick={() => setImportantDetail({ event: item, date: item.date })}
                      >
                        <span className="today-important-date" aria-hidden="true">
                          <strong>{dayNumber(item.date)}</strong>
                          <span>{monthAbbrev(item.date)}</span>
                        </span>
                        <span className="today-important-copy">
                          <strong>{item.title}</strong>
                          <span>
                            {relativeDay(item.date)}
                            {item.time ? ` · ${formatTime(item.time)}` : ""}
                          </span>
                        </span>
                        <Icon name="chevronRight" size={15} />
                      </button>
                    </li>
                  ))}
                </ul>
              ) : (
                <div className="done-empty-card">
                  <span className="done-empty-icon">
                    <Icon name="flag" size={20} />
                  </span>
                  <div>
                    <strong>No tests or important dates ahead</strong>
                    <p>Add tests, quizzes, exams, or other dates to remember.</p>
                  </div>
                  <button
                    type="button"
                    className="done-empty-add"
                    onClick={() => setImportantDetail({ date: selectedDate })}
                  >
                    <Icon name="plus" size={14} /> Add
                  </button>
                </div>
              )}

              {upcomingImportant.length > 4 ? (
                <button
                  type="button"
                  className="done-show-more"
                  onClick={() => setShowAllImportant((value) => !value)}
                >
                  {showAllImportant ? "Show fewer" : `Show ${upcomingImportant.length - 4} more`}
                </button>
              ) : null}
            </div>
          ) : null}
        </section>

        <div className="done-today-grid">
          <section className="done-section done-events-section" aria-label="Events for the selected day">
            <header className="done-section-head">
              <div className="done-section-title">
                <h2>EVENTS</h2>
                {selectedDate !== today ? (
                  <button type="button" className="done-selected-chip" onClick={() => setSelectedDate(today)}>
                    {relativeDay(selectedDate)} · Back to today
                  </button>
                ) : null}
              </div>
              <button
                type="button"
                className="done-section-toggle"
                aria-expanded={eventsOpen}
                aria-label={eventsOpen ? "Collapse events" : "Expand events"}
                onClick={() => setEventsOpen((value) => !value)}
              >
                <Icon name="chevronDown" size={22} className={cx(!eventsOpen && "is-collapsed")} />
              </button>
            </header>

            {eventsOpen ? (
              <div className="done-section-body">
                {sortedEvents.length > 0 ? (
                  <ul className="done-event-list">
                    {visibleEvents.map((event) => (
                      <li key={`event-${event.id}`} className="done-event-card is-event">
                        <button
                          type="button"
                          className="done-event-mark is-event"
                          aria-label={`Open ${event.title}`}
                          onClick={() => setEventDetail(event)}
                        >
                          <Icon name={event.isCanvas ? "book" : "calendar"} size={16} />
                        </button>
                        <div className="done-event-body">
                          <button type="button" className="done-event-title" onClick={() => setEventDetail(event)}>
                            {event.title}
                          </button>
                          <div className="done-event-meta">
                            <span className="done-time-pill">
                              <Icon name="clock" size={12} />
                              {eventTimeLabel(event)}
                            </span>
                            {event.isCanvas ? (
                              <span className="done-time-pill is-assignment">
                                <Icon name="book" size={12} /> Canvas
                              </span>
                            ) : event.calendarName ? (
                              <span className="done-time-pill">{event.calendarName}</span>
                            ) : null}
                          </div>
                        </div>
                      </li>
                    ))}
                  </ul>
                ) : (
                  <div className="done-empty-card">
                    <span className="done-empty-icon">
                      <Icon name="calendar" size={20} />
                    </span>
                    <div>
                      <strong>No events on this day</strong>
                      <p>Calendar events for this day appear here.</p>
                    </div>
                    <Link to="/calendar" className="done-empty-add">
                      <Icon name="calendar" size={14} /> Calendar
                    </Link>
                  </div>
                )}

                {sortedEvents.length > 4 ? (
                  <button
                    type="button"
                    className="done-show-more"
                    onClick={() => setShowAllEvents((value) => !value)}
                  >
                    {showAllEvents ? "Show fewer" : `Show ${sortedEvents.length - 4} more`}
                  </button>
                ) : null}
              </div>
            ) : null}
          </section>

          <section className="done-section done-habits-section" aria-label="Habits">
            <header className="done-section-head">
              <div className="done-section-title">
                <h2>HABITS</h2>
                {selectedDate !== today ? (
                  <span className="done-selected-note">{formatWeekday(selectedDate)}</span>
                ) : (
                  <span className="done-selected-note">
                    {habitsToday.total ? `${habitsToday.done}/${habitsToday.total} today` : "Rest day"}
                  </span>
                )}
              </div>
              <button
                type="button"
                className="done-section-toggle"
                aria-expanded={habitsOpen}
                aria-label={habitsOpen ? "Collapse habits" : "Expand habits"}
                onClick={() => setHabitsOpen((value) => !value)}
              >
                <Icon name="chevronDown" size={22} className={cx(!habitsOpen && "is-collapsed")} />
              </button>
            </header>

            {habitsOpen ? (
              <div className="done-section-body">
                {dayHabits.length > 0 ? (
                  <ul className="done-habit-list">
                    {dayHabits.map((habit) => {
                      const target = habitDailyTarget(habit);
                      const count = habitCountOn(habit, selectedDate);
                      const done = count >= target;
                      const scheduled = habitIsScheduledOn(habit, selectedDate);
                      const flexible = habitSchedule(habit).type === "weekly";
                      const scheduleLabel = habitScheduleLabel(habitSchedule(habit), state.settings.weekStartsOn);
                      const weekProgress = habitWeekProgress(habit, state.settings.weekStartsOn);
                      const restDay = !scheduled && !flexible && !done;
                      const canCheck =
                        selectedDate <= today &&
                        habitCanCheckInOn(habit, selectedDate) &&
                        (selectedDate === today || scheduled || flexible || done);
                      const percent = target > 0 ? Math.round((count / target) * 100) : 0;
                      return (
                        <li key={habit.id} className={cx("done-habit-row", done && "is-done", restDay && "is-rest")}>
                          <button
                            type="button"
                            className="done-habit-check"
                            style={{ ["--habit-progress" as string]: `${percent}%` }}
                            disabled={!canCheck}
                            aria-pressed={done}
                            aria-label={
                              restDay
                                ? `${habit.name} is a rest day`
                                : done
                                  ? `Reset ${habit.name} for ${selectedDate === today ? "today" : formatDate(selectedDate)}`
                                  : `Progress ${habit.name}, ${count} of ${target}`
                            }
                            onClick={() => toggleHabit(habit)}
                          >
                            <span className="done-habit-check-inner">
                              <Icon name="check" size={15} />
                            </span>
                          </button>
                          <button type="button" className="done-habit-main" onClick={() => navigate("/habits")}>
                            <span
                              className="done-habit-icon"
                              style={{ background: `${habit.color}1f`, color: habit.color }}
                              aria-hidden="true"
                            >
                              <Icon name={habitIconName(habit)} size={17} />
                            </span>
                            <span className="today-habit-copy">
                              <span className="done-habit-name">{habit.name}</span>
                              <span className="today-habit-meta">
                                {scheduleLabel} · {weekProgress.done}/{weekProgress.target} this week
                              </span>
                            </span>
                            <span className="done-habit-count">
                              {count}/{target}
                            </span>
                            {habit.time ? (
                              <span className="done-time-pill done-habit-time">
                                <Icon name={habitTimeIcon(habit.time)} size={12} />
                                {formatTime(habit.time)}
                              </span>
                            ) : null}
                          </button>
                        </li>
                      );
                    })}
                  </ul>
                ) : (
                  <div className="done-empty-card">
                    <span className="done-empty-icon">
                      <Icon name="sprout" size={20} />
                    </span>
                    <div>
                      <strong>No habits yet</strong>
                      <p>Start with one small action you can repeat.</p>
                    </div>
                    <Link to="/habits" className="done-empty-add">
                      <Icon name="plus" size={14} /> Add
                    </Link>
                  </div>
                )}
              </div>
            ) : null}
          </section>
        </div>

        <div className="today-extras">
          <section className="done-card today-extras-card">
            <header className="done-card-head">
              <h2>NEXT DEADLINES</h2>
              <Link to="/upcoming" className="today-extras-link">
                View all
              </Link>
            </header>
            {nextDeadlines.length ? (
              <ul className="today-deadline-list">
                {nextDeadlines.map((task) => {
                  const list = state.lists.find((item) => item.id === task.listId);
                  return (
                    <li key={task.id}>
                      <button type="button" className="today-deadline-item" onClick={() => openTask(task)}>
                        <span className="today-deadline-dot" style={{ background: list?.color ?? "var(--accent)" }} />
                        <span className="today-deadline-copy">
                          <strong>{task.title}</strong>
                          <small>
                            {relativeDay(task.dueDate)}
                            {task.dueTime ? ` · ${formatTime(task.dueTime)}` : ""} · {list?.name ?? "Inbox"}
                          </small>
                        </span>
                        <Icon name="chevronRight" size={15} />
                      </button>
                    </li>
                  );
                })}
              </ul>
            ) : (
              <p className="done-card-empty">Nothing ahead. Enjoy the open space.</p>
            )}
          </section>

          <Link to="/focus" className="done-card today-focus-card">
            <span className="today-focus-mark">
              <Icon name="timer" size={20} />
            </span>
            <span className="today-focus-copy">
              <strong>Focus for {state.settings.focusMinutes} minutes</strong>
              <small>{focusToday > 0 ? `${focusToday} min focused today` : "One task. No tabs."}</small>
            </span>
            <Icon name="chevronRight" size={17} />
          </Link>
        </div>

        <div className="today-quick-slot">
          <TodayQuickActions dueDate={selectedDate} />
        </div>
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
