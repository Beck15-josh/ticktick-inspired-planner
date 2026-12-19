import { useEffect, useMemo, useState, type MouseEvent as ReactMouseEvent } from "react";
import { Link } from "react-router-dom";
import type { CalendarMode, ImportantEvent, Task, TaskList } from "../types";
import type { ExternalEvent } from "../calendar/types";
import { useCalendar } from "../calendar/CalendarContext";
import { EventItem, eventTimeLabel } from "../components/calendar/EventItem";
import { EventDialog } from "../components/calendar/EventDialog";
import { ImportantEventDialog } from "../components/calendar/ImportantEventDialog";
import { PageHeader } from "../components/PageHeader";
import { Icon } from "../components/Icon";
import { TaskRow } from "../components/task/TaskRow";
import { DayCompletedPanel } from "../components/calendar/DayCompletedPanel";
import { useTaskDialog } from "../components/TaskDialog";
import { useApp } from "../state/AppContext";
import { calendarTaskMap, isDailyPreview } from "../state/selectors";
import {
  addDays,
  addMonths,
  dayNumber,
  formatDate,
  formatLongDate,
  formatMonth,
  formatTime,
  isSameMonth,
  isWeekend,
  monthMatrix,
  relativeDay,
  startOfMonth,
  timeToMinutes,
  todayKey,
  weekDays,
} from "../lib/date";
import { cx } from "../lib/utils";

const HOURS = Array.from({ length: 17 }, (_, index) => index + 6);
const NO_EVENTS: ExternalEvent[] = [];
const NO_IMPORTANT: ImportantEvent[] = [];
const WEEKDAY_SHORT = new Intl.DateTimeFormat(undefined, { weekday: "short" });
const MONTH_SHORT = new Intl.DateTimeFormat(undefined, { month: "short" });
const HOUR_LABEL = new Intl.DateTimeFormat(undefined, { hour: "numeric" });

function keyToDate(key: string): Date {
  return new Date(Number(key.slice(0, 4)), Number(key.slice(5, 7)) - 1, Number(key.slice(8, 10)));
}

function weekdayAbbrev(key: string): string {
  return WEEKDAY_SHORT.format(keyToDate(key));
}

function sortExternalEvents(a: ExternalEvent, b: ExternalEvent): number {
  if (a.allDay !== b.allDay) return a.allDay ? -1 : 1;
  return `${a.startTime ?? ""}${a.title}`.localeCompare(`${b.startTime ?? ""}${b.title}`);
}

function sortImportant(a: ImportantEvent, b: ImportantEvent): number {
  return `${a.date}${a.time ?? ""}${a.title}`.localeCompare(`${b.date}${b.time ?? ""}${b.title}`);
}

function monthAbbrev(key: string): string {
  return MONTH_SHORT.format(keyToDate(key));
}

/** Short list count for the mobile month dots, such as "Schoolwork (2), Personal (1)". */
function listDotSummary(tasks: Task[], listMap: Map<string, TaskList>): string {
  const counts = new Map<string, number>();
  for (const task of tasks) {
    const name = listMap.get(task.listId)?.name ?? "No list";
    counts.set(name, (counts.get(name) ?? 0) + 1);
  }
  return [...counts.entries()].map(([name, count]) => `${name} (${count})`).join(", ");
}

export function CalendarPage() {
  const { state } = useApp();
  const { openNew, openTask } = useTaskDialog();
  const { visibleEvents: events, convertEventToTask, isEventConverted } = useCalendar();
  const [mode, setMode] = useState<CalendarMode>("month");
  const [anchor, setAnchor] = useState(todayKey());
  const [selected, setSelected] = useState(todayKey());
  const [eventDetail, setEventDetail] = useState<ExternalEvent | null>(null);
  const [importantEditor, setImportantEditor] = useState<{ event?: ImportantEvent; date: string } | null>(null);
  const weekStartsOn = state.settings.weekStartsOn;

  const listMap = useMemo(() => new Map(state.lists.map((list) => [list.id, list])), [state.lists]);
  const today = todayKey();
  const monthCells = useMemo(() => monthMatrix(startOfMonth(anchor), weekStartsOn), [anchor, weekStartsOn]);
  const week = useMemo(() => weekDays(anchor, weekStartsOn), [anchor, weekStartsOn]);
  const headerDays = useMemo(() => weekDays(today, weekStartsOn), [today, weekStartsOn]);
  // Visible dates include early daily-until-due previews without changing task records.
  const visibleDates = useMemo(
    () => [...monthCells, ...week, anchor, selected],
    [monthCells, week, anchor, selected],
  );
  const byDate = useMemo(
    () => calendarTaskMap(state.tasks, visibleDates, today),
    [state.tasks, visibleDates, today],
  );

  // One pass over the calendars builds a day index. The month grid then does
  // simple lookups instead of filtering every event for each of its 42 cells.
  const eventsByDate = useMemo(() => {
    const map = new Map<string, ExternalEvent[]>();
    events.forEach((event) => {
      let key = event.startDate;
      let guard = 0;
      while (key <= event.endDate && guard < 400) {
        const bucket = map.get(key);
        if (bucket) bucket.push(event);
        else map.set(key, [event]);
        key = addDays(key, 1);
        guard += 1;
      }
    });
    map.forEach((list) => list.sort(sortExternalEvents));
    return map;
  }, [events]);

  const importantByDate = useMemo(() => {
    const map = new Map<string, ImportantEvent[]>();
    state.events.forEach((item) => {
      const bucket = map.get(item.date);
      if (bucket) bucket.push(item);
      else map.set(item.date, [item]);
    });
    map.forEach((list) => list.sort(sortImportant));
    return map;
  }, [state.events]);

  const upcomingImportant = useMemo(
    () => state.events.filter((item) => item.date >= today).sort(sortImportant),
    [state.events, today],
  );

  const selectedTasks = byDate.get(selected) ?? [];
  const selectedOpenTasks = selectedTasks.filter((task) => task.status !== "done");
  const selectedCompletedTasks = selectedTasks.filter((task) => task.status === "done");
  const selectedEvents = eventsByDate.get(selected) ?? NO_EVENTS;
  const selectedImportant = importantByDate.get(selected) ?? NO_IMPORTANT;
  const dayTasks = byDate.get(anchor) ?? [];
  const dayCompletedTasks = dayTasks.filter((task) => task.status === "done");
  const untimed = dayTasks.filter((task) => !task.dueTime && task.status !== "done");
  const anchorEvents = eventsByDate.get(anchor) ?? NO_EVENTS;
  const anchorImportant = importantByDate.get(anchor) ?? NO_IMPORTANT;
  const allDayEvents = anchorEvents.filter((event) => event.allDay);
  const dateForNew = mode === "month" ? selected : anchor;

  // Moving the calendar also moves the selected day, so the day agenda never
  // points at a date that is no longer on screen.
  const shift = (direction: number) => {
    const next =
      mode === "month" ? addMonths(anchor, direction) : mode === "week" ? addDays(anchor, direction * 7) : addDays(anchor, direction);
    setAnchor(next);
    setSelected(next);
  };

  const changeMode = (next: CalendarMode) => {
    if (next === mode) return;
    setMode(next);
    if (next !== "month") setAnchor(selected);
  };

  const goToday = () => {
    const now = todayKey();
    setAnchor(now);
    setSelected(now);
  };

  const closeAddMenu = (event: ReactMouseEvent<HTMLButtonElement>) => {
    event.currentTarget.closest("details")?.removeAttribute("open");
  };

  useEffect(() => {
    const onPointerDown = (event: PointerEvent) => {
      document.querySelectorAll("details.add-menu-wrap[open]").forEach((node) => {
        if (!node.contains(event.target as Node)) node.removeAttribute("open");
      });
    };
    document.addEventListener("pointerdown", onPointerDown);
    return () => document.removeEventListener("pointerdown", onPointerDown);
  }, []);

  const label =
    mode === "month"
      ? formatMonth(anchor)
      : mode === "week"
        ? `${formatDate(week[0])} – ${formatDate(week[6])}`
        : formatLongDate(anchor);

  return (
    <>
      <PageHeader
        className="cal-page-head"
        title="Calendar"
        subtitle="Your calendars and tasks, together."
        actions={
          <>
            <Link to="/calendars" className="btn btn-ghost">
              <Icon name="link" size={15} /> Calendars
            </Link>
            <button type="button" className="btn btn-primary" onClick={() => openNew({ dueDate: dateForNew })}>
              <Icon name="plus" size={16} /> Add task
            </button>
          </>
        }
      />

      <div className="cal-toolbar">
        <div className="cal-nav">
          <button type="button" className="icon-btn" aria-label={`Previous ${mode}`} onClick={() => shift(-1)}>
            <Icon name="chevronLeft" size={18} />
          </button>
          <button type="button" className="chip-btn" onClick={goToday}>
            Today
          </button>
          <button type="button" className="icon-btn" aria-label={`Next ${mode}`} onClick={() => shift(1)}>
            <Icon name="chevronRight" size={18} />
          </button>
          <h2 className="cal-label">{label}</h2>
        </div>
        <div className="cal-view-controls">
          <div className="segment" role="tablist" aria-label="Calendar layout">
            {(["month", "week", "day"] as CalendarMode[]).map((item) => (
              <button
                key={item}
                type="button"
                role="tab"
                aria-selected={mode === item}
                className={cx(mode === item && "is-active")}
                onClick={() => changeMode(item)}
              >
                {item[0].toUpperCase() + item.slice(1)}
              </button>
            ))}
          </div>
          <Link to="/calendars" className="cal-calendars-link" aria-label="Calendars" title="Calendars">
            <Icon name="link" size={18} />
          </Link>
        </div>
      </div>

      {mode === "month" ? (
        <>
          <div className="month-cal" role="grid" aria-label={formatMonth(anchor)}>
            <div className="month-cal-days" role="row">
              {headerDays.map((day) => (
                <span key={day} role="columnheader">
                  {weekdayAbbrev(day)}
                </span>
              ))}
            </div>
            <div className="month-cal-grid">
              {monthCells.map((key) => {
                const dayTasks = byDate.get(key) ?? [];
                const dayEvents = eventsByDate.get(key) ?? NO_EVENTS;
                const dayImportant = importantByDate.get(key) ?? NO_IMPORTANT;
                const completed = dayTasks.filter((task) => task.status === "done").length;
                const shownImportant = dayImportant.slice(0, 1);
                const shownEvents = dayEvents.slice(0, 1);
                const shownTasks = dayTasks.slice(0, 2);
                const extra =
                  dayImportant.length +
                  dayEvents.length +
                  dayTasks.length -
                  shownImportant.length -
                  shownEvents.length -
                  shownTasks.length;
                return (
                  <div
                    key={key}
                    role="gridcell"
                    aria-selected={key === selected}
                    className={cx(
                      "month-cell",
                      !isSameMonth(key, anchor) && "is-outside",
                      key === today && "is-today",
                      key === selected && "is-selected",
                      isWeekend(key) && "is-weekend",
                    )}
                    onClick={() => setSelected(key)}
                  >
                    <div className="month-cell-head">
                      <button
                        type="button"
                        className="month-cell-date"
                        onClick={(event) => {
                          event.stopPropagation();
                          setSelected(key);
                        }}
                        aria-label={`Select ${formatDate(key)}`}
                      >
                        <span className="month-cell-date-label">{dayNumber(key)}</span>
                      </button>
                      {dayTasks.length > 0 ? (
                        <span className="month-cell-count">
                          {dayTasks.length - completed}/{dayTasks.length}
                        </span>
                      ) : null}
                    </div>
                    <div className="month-cell-tasks">
                      {shownImportant.map((item) => (
                        <button
                          type="button"
                          key={item.id}
                          className="month-important"
                          onClick={(event) => {
                            event.stopPropagation();
                            setImportantEditor({ event: item, date: key });
                          }}
                          title={item.title}
                        >
                          <span className="month-important-icon" aria-hidden="true">
                            <Icon name="flag" size={9} />
                          </span>
                          <span className="month-chip-title">{item.title}</span>
                        </button>
                      ))}
                      {shownEvents.map((calendarEvent) => (
                        <button
                          type="button"
                          key={calendarEvent.id}
                          className={cx("month-event", calendarEvent.isCanvas && "is-canvas")}
                          onClick={(event) => {
                            event.stopPropagation();
                            setEventDetail(calendarEvent);
                          }}
                          title={`${eventTimeLabel(calendarEvent)} · ${calendarEvent.title}`}
                        >
                          <span className="month-event-icon" aria-hidden="true">
                            <Icon name="calendar" size={9} />
                          </span>
                          {calendarEvent.startTime ? (
                            <span className="month-chip-time">{formatTime(calendarEvent.startTime)}</span>
                          ) : null}
                          <span className="month-chip-title">{calendarEvent.title}</span>
                        </button>
                      ))}
                      {shownTasks.map((task) => {
                        const preview = isDailyPreview(task, key, today);
                        return (
                          <button
                            type="button"
                            key={task.id}
                            className={cx(
                              "month-chip",
                              task.status === "done" && "is-done",
                              task.kind === "assignment" && "is-assignment",
                              preview && "is-daily-preview",
                              `prio-${task.priority}`,
                            )}
                            onClick={(event) => {
                              event.stopPropagation();
                              openTask(task);
                            }}
                            title={
                              preview && task.dueDate
                                ? `${task.title} · Due ${formatDate(task.dueDate)} · Shows every day until due`
                                : task.title
                            }
                          >
                            <span className="month-chip-dot" />
                            {preview ? (
                              <span className="month-chip-daily" aria-hidden="true">
                                <Icon name="sun" size={9} />
                              </span>
                            ) : null}
                            {task.dueTime ? (
                              <span className="month-chip-time">{formatTime(task.dueTime)}</span>
                            ) : null}
                            <span className="month-chip-title">{task.title}</span>
                          </button>
                        );
                      })}
                      {dayTasks.length > 0 ? (
                        <div
                          className="month-cell-dots"
                          role="img"
                          aria-label={`Tasks by list: ${listDotSummary(dayTasks, listMap)}`}
                        >
                          {dayTasks.map((task) => (
                            <span
                              key={task.id}
                              className={cx("month-list-dot", task.status === "done" && "is-done")}
                              style={{ background: listMap.get(task.listId)?.color ?? "var(--line-strong)" }}
                            />
                          ))}
                        </div>
                      ) : null}
                      {dayEvents.length || dayImportant.length ? (
                        <div className="month-cell-markers" aria-hidden="true">
                          {dayImportant.length ? <span className="month-marker is-important" /> : null}
                          {dayEvents.length ? <span className="month-marker is-event" /> : null}
                        </div>
                      ) : null}
                      {extra > 0 ? (
                        <button
                          type="button"
                          className="month-more"
                          onClick={(event) => {
                            event.stopPropagation();
                            setSelected(key);
                          }}
                        >
                          +{extra} more
                        </button>
                      ) : null}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          <section className="agenda-panel">
            <header className="agenda-head">
              <div>
                <p className="page-eyebrow">{relativeDay(selected)}</p>
                <h2>{formatLongDate(selected)}</h2>
              </div>
              <div className="agenda-actions">
                <details className="add-menu-wrap">
                  <summary className="btn btn-soft btn-sm">
                    <Icon name="plus" size={14} /> Add
                  </summary>
                  <div className="add-menu" role="menu">
                    <button
                      type="button"
                      role="menuitem"
                      onClick={(event) => {
                        closeAddMenu(event);
                        openNew({ dueDate: selected });
                      }}
                    >
                      <Icon name="check" size={15} /> Task
                    </button>
                    <button
                      type="button"
                      role="menuitem"
                      onClick={(event) => {
                        closeAddMenu(event);
                        openNew({ dueDate: selected, kind: "assignment" });
                      }}
                    >
                      <Icon name="book" size={15} /> Assignment
                    </button>
                    <button
                      type="button"
                      role="menuitem"
                      onClick={(event) => {
                        closeAddMenu(event);
                        setImportantEditor({ date: selected });
                      }}
                    >
                      <Icon name="flag" size={15} /> Important date
                    </button>
                  </div>
                </details>
              </div>
            </header>
            <div className="agenda-body" key={selected}>
              <div className="agenda-scroll">
                {selectedImportant.length ? (
                  <div className="agenda-events">
                    <p className="agenda-subhead">Important</p>
                    <div className="event-stack">
                      {selectedImportant.map((item) => (
                        <button
                          type="button"
                          key={item.id}
                          className="important-item"
                          onClick={() => setImportantEditor({ event: item, date: selected })}
                        >
                          <span className="important-item-icon" aria-hidden="true">
                            <Icon name="flag" size={15} />
                          </span>
                          <span className="important-item-body">
                            <span className="important-item-title">{item.title}</span>
                            <span className="important-item-meta">
                              {item.time ? formatTime(item.time) : "All day"}
                              {item.notes ? ` · ${item.notes}` : ""}
                            </span>
                          </span>
                          <Icon name="chevronRight" size={14} />
                        </button>
                      ))}
                    </div>
                  </div>
                ) : null}
                {selectedEvents.length ? (
                  <div className="agenda-events">
                    <p className="agenda-subhead">Calendar</p>
                    <div className="event-stack">
                      {selectedEvents.map((calendarEvent) => (
                        <EventItem
                          key={calendarEvent.id}
                          event={calendarEvent}
                          compact
                          onOpen={setEventDetail}
                          onConvert={convertEventToTask}
                          converted={isEventConverted(calendarEvent.id)}
                        />
                      ))}
                    </div>
                  </div>
                ) : null}
                {selectedOpenTasks.length ? (
                  <>
                    <p className="agenda-subhead">Tasks</p>
                    <ul className="task-list agenda-task-list">
                      {selectedOpenTasks.map((task) => (
                        <TaskRow
                          key={task.id}
                          task={task}
                          showList
                          compactMeta
                          listName={listMap.get(task.listId)?.name}
                          listColor={listMap.get(task.listId)?.color}
                          lists={state.lists}
                        />
                      ))}
                    </ul>
                  </>
                ) : null}
                {!selectedEvents.length &&
                !selectedOpenTasks.length &&
                !selectedImportant.length &&
                !selectedCompletedTasks.length ? (
                  <p className="agenda-empty">A free day. Add a task, assignment, or important date.</p>
                ) : (selectedEvents.length || selectedImportant.length) &&
                  !selectedOpenTasks.length &&
                  !selectedCompletedTasks.length ? (
                  <p className="agenda-empty small">No tasks on this day.</p>
                ) : null}
              </div>
            </div>
          </section>

          <DayCompletedPanel tasks={selectedCompletedTasks} lists={state.lists} />

          <section className="important-panel" aria-label="Tests and important dates">
            <header className="important-head">
              <div>
                <h2>Tests &amp; important dates</h2>
              </div>
              <button
                type="button"
                className="btn btn-ghost btn-sm"
                onClick={() => setImportantEditor({ date: selected })}
              >
                <Icon name="plus" size={14} /> New
              </button>
            </header>
            {upcomingImportant.length ? (
              <ul className="important-list">
                {upcomingImportant.map((item) => (
                  <li key={item.id}>
                    <button
                      type="button"
                      className="important-row"
                      onClick={() => setImportantEditor({ event: item, date: item.date })}
                    >
                      <span className="important-date">
                        <strong>{dayNumber(item.date)}</strong>
                        <span>{monthAbbrev(item.date)}</span>
                      </span>
                      <span className="important-copy">
                        <strong>{item.title}</strong>
                        <span>
                          {formatDate(item.date)}
                          {item.time ? ` · ${formatTime(item.time)}` : ""}
                          {item.notes ? ` · ${item.notes}` : ""}
                        </span>
                      </span>
                      <Icon name="chevronRight" size={14} />
                    </button>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="agenda-empty">No tests or important dates yet. Add a test, quiz, exam, or appointment.</p>
            )}
          </section>
        </>
      ) : null}

      {mode === "week" ? (
        <div className="week-cal">
          {week.map((key) => {
            const dayTasks = byDate.get(key) ?? [];
            const dayEvents = eventsByDate.get(key) ?? NO_EVENTS;
            const dayImportant = importantByDate.get(key) ?? NO_IMPORTANT;
            return (
              <section
                key={key}
                className={cx("week-col", key === today && "is-today", isWeekend(key) && "is-weekend")}
              >
                <button
                  type="button"
                  className="week-col-head"
                  aria-label={`Open ${formatLongDate(key)} in day view`}
                  onClick={() => {
                    setAnchor(key);
                    setSelected(key);
                    setMode("day");
                  }}
                >
                  <span>{weekdayAbbrev(key)}</span>
                  <strong>{dayNumber(key)}</strong>
                </button>
                <div className="week-col-tasks">
                  {dayImportant.map((item) => (
                    <button
                      type="button"
                      key={item.id}
                      className="week-event is-important"
                      onClick={() => setImportantEditor({ event: item, date: key })}
                      title={item.title}
                    >
                      <span className="week-event-time">{item.time ? formatTime(item.time) : "All day"}</span>
                      <span className="week-event-title">{item.title}</span>
                    </button>
                  ))}
                  {dayEvents.map((calendarEvent) => (
                    <button
                      type="button"
                      key={calendarEvent.id}
                      className={cx("week-event", calendarEvent.isCanvas && "is-canvas")}
                      onClick={() => setEventDetail(calendarEvent)}
                      title={`${calendarEvent.title} · ${calendarEvent.calendarName}`}
                    >
                      <span className="week-event-time">{eventTimeLabel(calendarEvent)}</span>
                      <span className="week-event-title">{calendarEvent.title}</span>
                      {calendarEvent.isCanvas ? <span className="week-event-canvas">Canvas</span> : null}
                    </button>
                  ))}
                  {dayTasks.map((task) => {
                    const preview = isDailyPreview(task, key, today);
                    return (
                      <button
                        type="button"
                        key={task.id}
                        className={cx(
                          "week-task",
                          task.status === "done" && "is-done",
                          task.kind === "assignment" && "is-assignment",
                          preview && "is-daily-preview",
                          `prio-${task.priority}`,
                        )}
                        onClick={() => openTask(task)}
                        title={
                          preview && task.dueDate
                            ? `${task.title} · Due ${formatDate(task.dueDate)} · Shows every day until due`
                            : task.title
                        }
                      >
                        {task.dueTime ? <span className="week-task-time">{formatTime(task.dueTime)}</span> : null}
                        <span className="week-task-title">{task.title}</span>
                        {preview && task.dueDate ? (
                          <span className="week-task-due">Due {relativeDay(task.dueDate)}</span>
                        ) : null}
                        {task.subtasks.length ? (
                          <span className="week-task-sub">
                            {task.subtasks.filter((sub) => sub.done).length}/{task.subtasks.length}
                          </span>
                        ) : null}
                      </button>
                    );
                  })}
                </div>
                <button
                  type="button"
                  className="week-add"
                  aria-label={`Add task on ${formatDate(key)}`}
                  onClick={() => openNew({ dueDate: key })}
                >
                  <Icon name="plus" size={14} />
                </button>
              </section>
            );
          })}
        </div>
      ) : null}

      {mode === "day" ? (
        <>
          <div className="day-cal">
          <div className="day-section">
            <span className="day-section-label">All day</span>
            <div className="day-untimed">
              {anchorImportant.map((item) => (
                <button
                  type="button"
                  key={item.id}
                  className="day-task day-important"
                  onClick={() => setImportantEditor({ event: item, date: anchor })}
                >
                  <span className="day-important-dot" />
                  <span className="day-task-time">{item.time ? formatTime(item.time) : "All day"}</span>
                  <span className="day-task-title">{item.title}</span>
                  <span className="day-task-list">Important</span>
                </button>
              ))}
              {allDayEvents.map((calendarEvent) => (
                <button
                  type="button"
                  key={calendarEvent.id}
                  className={cx("day-task day-event", calendarEvent.isCanvas && "is-canvas")}
                  onClick={() => setEventDetail(calendarEvent)}
                >
                  <span className="day-event-dot" />
                  <span className="day-task-title">{calendarEvent.title}</span>
                  {calendarEvent.isCanvas ? <span className="day-event-canvas">Canvas</span> : null}
                  <span className="day-task-list">{calendarEvent.calendarName}</span>
                </button>
              ))}
              {untimed.map((task) => {
                const preview = isDailyPreview(task, anchor, today);
                return (
                  <button
                    type="button"
                    key={task.id}
                    className={cx(
                      "day-task",
                      task.status === "done" && "is-done",
                      task.kind === "assignment" && "is-assignment",
                      preview && "is-daily-preview",
                      `prio-${task.priority}`,
                    )}
                    onClick={() => openTask(task)}
                    title={
                      preview && task.dueDate
                        ? `${task.title} · Due ${formatDate(task.dueDate)} · Shows every day until due`
                        : task.title
                    }
                  >
                    <span className="day-task-dot" />
                    {preview ? (
                      <span className="day-task-daily" aria-hidden="true">
                        <Icon name="sun" size={11} />
                      </span>
                    ) : null}
                    <span className="day-task-title">{task.title}</span>
                    <span className="day-task-list">
                      {preview && task.dueDate ? `Due ${relativeDay(task.dueDate)}` : listMap.get(task.listId)?.name}
                    </span>
                  </button>
                );
              })}
              {!allDayEvents.length && !untimed.length && !anchorImportant.length ? (
                <button type="button" className="day-slot-add" onClick={() => openNew({ dueDate: anchor })}>
                  <Icon name="plus" size={13} /> Add an all-day task
                </button>
              ) : null}
            </div>
          </div>

          <div className="day-hours">
            {HOURS.map((hour) => {
              const hourTasks = (byDate.get(anchor) ?? []).filter((task) => {
                if (task.status === "done" || !task.dueTime) return false;
                const taskHour = Math.floor(timeToMinutes(task.dueTime) / 60);
                if (hour === HOURS[0]) return taskHour <= HOURS[0];
                if (hour === HOURS[HOURS.length - 1]) return taskHour >= HOURS[HOURS.length - 1];
                return taskHour === hour;
              });
              const hourEvents = anchorEvents.filter((calendarEvent) => {
                if (calendarEvent.allDay || !calendarEvent.startTime) return false;
                const eventHour = Math.floor(timeToMinutes(calendarEvent.startTime) / 60);
                if (hour === HOURS[0]) return eventHour <= HOURS[0];
                if (hour === HOURS[HOURS.length - 1]) return eventHour >= HOURS[HOURS.length - 1];
                return eventHour === hour;
              });
              const isNow = anchor === today && new Date().getHours() === hour;
              return (
                <div className={cx("day-hour", isNow && "is-now")} key={hour}>
                  <span className="day-hour-label">
                    {HOUR_LABEL.format(new Date(2020, 0, 1, hour, 0))}
                  </span>
                  <div className="day-hour-slot">
                    {hourEvents.map((calendarEvent) => (
                      <button
                        type="button"
                        key={calendarEvent.id}
                        className={cx("day-task day-event", calendarEvent.isCanvas && "is-canvas")}
                        onClick={() => setEventDetail(calendarEvent)}
                      >
                        <span className="day-event-dot" />
                        <span className="day-task-time">{formatTime(calendarEvent.startTime)}</span>
                        <span className="day-task-title">{calendarEvent.title}</span>
                        {calendarEvent.isCanvas ? <span className="day-event-canvas">Canvas</span> : null}
                        <span className="day-task-list">{calendarEvent.calendarName}</span>
                      </button>
                    ))}
                    {hourTasks.map((task) => {
                      const preview = isDailyPreview(task, anchor, today);
                      return (
                        <button
                          type="button"
                          key={task.id}
                          className={cx(
                            "day-task",
                            task.status === "done" && "is-done",
                            task.kind === "assignment" && "is-assignment",
                            preview && "is-daily-preview",
                            `prio-${task.priority}`,
                          )}
                          onClick={() => openTask(task)}
                          title={
                            preview && task.dueDate
                              ? `${task.title} · Due ${formatDate(task.dueDate)} · Shows every day until due`
                              : task.title
                          }
                        >
                          <span className="day-task-dot" />
                          {preview ? (
                            <span className="day-task-daily" aria-hidden="true">
                              <Icon name="sun" size={11} />
                            </span>
                          ) : null}
                          <span className="day-task-time">{formatTime(task.dueTime)}</span>
                          <span className="day-task-title">{task.title}</span>
                          <span className="day-task-list">
                            {preview && task.dueDate ? `Due ${relativeDay(task.dueDate)}` : listMap.get(task.listId)?.name}
                          </span>
                        </button>
                      );
                    })}
                    <button
                      type="button"
                      className="day-slot-add"
                      onClick={() => openNew({ dueDate: anchor, dueTime: `${String(hour).padStart(2, "0")}:00` })}
                      aria-label={`Add task at ${hour}:00`}
                    >
                      <Icon name="plus" size={12} />
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
          </div>
          <DayCompletedPanel tasks={dayCompletedTasks} lists={state.lists} />
        </>
      ) : null}

      {eventDetail ? <EventDialog event={eventDetail} onClose={() => setEventDetail(null)} /> : null}
      {importantEditor ? (
        <ImportantEventDialog
          event={importantEditor.event}
          defaultDate={importantEditor.date}
          onClose={() => setImportantEditor(null)}
        />
      ) : null}
    </>
  );
}
