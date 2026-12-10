import { useMemo, useState } from "react";
import type { CalendarMode, Task } from "../types";
import { PageHeader } from "../components/PageHeader";
import { Icon } from "../components/Icon";
import { TaskCheck } from "../components/TaskCheck";
import { TaskMenu } from "../components/task/TaskMenu";
import { TaskMeta } from "../components/task/TaskMeta";
import { useTaskDialog } from "../components/TaskDialog";
import { useApp } from "../state/AppContext";
import {
  addDays,
  addMonths,
  dayNumber,
  formatDate,
  formatLongDate,
  formatMonth,
  formatTime,
  formatWeekday,
  isSameMonth,
  isWeekend,
  monthMatrix,
  relativeDay,
  startOfMonth,
  timeToMinutes,
  todayKey,
  weekDays,
} from "../lib/date";
import { sortByTime } from "../lib/recurrence";
import { cx } from "../lib/utils";

const HOURS = Array.from({ length: 17 }, (_, index) => index + 6);

export function CalendarPage() {
  const { state, dispatch } = useApp();
  const { openNew, openTask } = useTaskDialog();
  const [mode, setMode] = useState<CalendarMode>("month");
  const [anchor, setAnchor] = useState(todayKey());
  const [selected, setSelected] = useState(todayKey());
  const weekStartsOn = state.settings.weekStartsOn;

  const listMap = useMemo(() => new Map(state.lists.map((list) => [list.id, list])), [state.lists]);
  const byDate = useMemo(() => {
    const map = new Map<string, Task[]>();
    state.tasks.forEach((task) => {
      if (!task.dueDate) return;
      const bucket = map.get(task.dueDate) ?? [];
      bucket.push(task);
      map.set(task.dueDate, bucket);
    });
    map.forEach((value, key) => map.set(key, sortByTime(value)));
    return map;
  }, [state.tasks]);

  const monthCells = monthMatrix(startOfMonth(anchor), weekStartsOn);
  const week = weekDays(anchor, weekStartsOn);
  const headerDays = weekDays(todayKey(), weekStartsOn);
  const selectedTasks = byDate.get(selected) ?? [];
  const untimed = (byDate.get(anchor) ?? []).filter((task) => !task.dueTime);
  const dateForNew = mode === "month" ? selected : anchor;

  const shift = (direction: number) => {
    if (mode === "month") setAnchor(addMonths(anchor, direction));
    else if (mode === "week") setAnchor(addDays(anchor, direction * 7));
    else setAnchor(addDays(anchor, direction));
  };

  const goToday = () => {
    const today = todayKey();
    setAnchor(today);
    setSelected(today);
  };

  const label =
    mode === "month"
      ? formatMonth(anchor)
      : mode === "week"
        ? `${formatDate(week[0])} – ${formatDate(week[6])}`
        : formatLongDate(anchor);

  return (
    <>
      <PageHeader
        eyebrow="Plan your time"
        title="Calendar"
        subtitle="See the shape of your month, week, and day — all from the same task list."
        actions={
          <button type="button" className="btn btn-primary" onClick={() => openNew({ dueDate: dateForNew })}>
            <Icon name="plus" size={16} /> Add task
          </button>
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
        <div className="segment" role="tablist" aria-label="Calendar layout">
          {(["month", "week", "day"] as CalendarMode[]).map((item) => (
            <button
              key={item}
              type="button"
              role="tab"
              aria-selected={mode === item}
              className={cx(mode === item && "is-active")}
              onClick={() => {
                setMode(item);
                if (item !== "month") setAnchor(item === "week" ? selected : anchor);
              }}
            >
              {item[0].toUpperCase() + item.slice(1)}
            </button>
          ))}
        </div>
      </div>

      {mode === "month" ? (
        <>
          <div className="month-cal" role="grid" aria-label={formatMonth(anchor)}>
            <div className="month-cal-days" role="row">
              {headerDays.map((day) => (
                <span key={day} role="columnheader">
                  {new Intl.DateTimeFormat(undefined, { weekday: "short" }).format(
                    new Date(Number(day.slice(0, 4)), Number(day.slice(5, 7)) - 1, Number(day.slice(8, 10))),
                  )}
                </span>
              ))}
            </div>
            <div className="month-cal-grid">
              {monthCells.map((key) => {
                const dayTasks = byDate.get(key) ?? [];
                const completed = dayTasks.filter((task) => task.status === "done").length;
                return (
                  <div
                    key={key}
                    role="gridcell"
                    className={cx(
                      "month-cell",
                      !isSameMonth(key, anchor) && "is-outside",
                      key === todayKey() && "is-today",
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
                          setAnchor(key);
                          setMode("day");
                        }}
                        aria-label={`Open ${formatDate(key)}`}
                      >
                        {dayNumber(key)}
                      </button>
                      {dayTasks.length > 0 ? (
                        <span className="month-cell-count">
                          {dayTasks.length - completed}/{dayTasks.length}
                        </span>
                      ) : null}
                    </div>
                    <div className="month-cell-tasks">
                      {dayTasks.slice(0, 3).map((task) => (
                        <button
                          type="button"
                          key={task.id}
                          className={cx("month-chip", task.status === "done" && "is-done", `prio-${task.priority}`)}
                          onClick={(event) => {
                            event.stopPropagation();
                            openTask(task);
                          }}
                          title={task.title}
                        >
                          <span className="month-chip-dot" />
                          {task.dueTime ? (
                            <span className="month-chip-time">{formatTime(task.dueTime)}</span>
                          ) : null}
                          <span className="month-chip-title">{task.title}</span>
                        </button>
                      ))}
                      {dayTasks.length > 3 ? (
                        <button
                          type="button"
                          className="month-more"
                          onClick={(event) => {
                            event.stopPropagation();
                            setSelected(key);
                          }}
                        >
                          +{dayTasks.length - 3} more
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
                <button
                  type="button"
                  className="btn btn-ghost btn-sm"
                  onClick={() => {
                    setAnchor(selected);
                    setMode("day");
                  }}
                >
                  Open day
                </button>
                <button type="button" className="btn btn-soft btn-sm" onClick={() => openNew({ dueDate: selected })}>
                  <Icon name="plus" size={14} /> Add
                </button>
              </div>
            </header>
            {selectedTasks.length ? (
              <ul className="task-list">
                {selectedTasks.map((task) => {
                  const list = listMap.get(task.listId);
                  return (
                    <li key={task.id} className={cx("task-row compact", task.status === "done" && "is-done", `prio-${task.priority}`)}>
                      <TaskCheck
                        task={task}
                        size="sm"
                        onToggle={() => dispatch({ type: "task/toggle", id: task.id })}
                      />
                      <div className="task-body">
                        <button type="button" className="task-title-btn" onClick={() => openTask(task)}>
                          <span className="task-title">{task.title}</span>
                        </button>
                        <TaskMeta task={task} showList hideDate listName={list?.name} listColor={list?.color} />
                      </div>
                      <TaskMenu task={task} />
                    </li>
                  );
                })}
              </ul>
            ) : (
              <p className="agenda-empty">A free day. Add a task if something belongs here.</p>
            )}
          </section>
        </>
      ) : null}

      {mode === "week" ? (
        <div className="week-cal">
          {week.map((key) => {
            const dayTasks = byDate.get(key) ?? [];
            return (
              <section
                key={key}
                className={cx("week-col", key === todayKey() && "is-today", isWeekend(key) && "is-weekend")}
              >
                <button
                  type="button"
                  className="week-col-head"
                  onClick={() => {
                    setAnchor(key);
                    setSelected(key);
                    setMode("day");
                  }}
                >
                  <span>{formatWeekday(key)}</span>
                  <strong>{dayNumber(key)}</strong>
                </button>
                <div className="week-col-tasks">
                  {dayTasks.map((task) => (
                    <button
                      type="button"
                      key={task.id}
                      className={cx("week-task", task.status === "done" && "is-done", `prio-${task.priority}`)}
                      onClick={() => openTask(task)}
                    >
                      {task.dueTime ? <span className="week-task-time">{formatTime(task.dueTime)}</span> : null}
                      <span className="week-task-title">{task.title}</span>
                      {task.subtasks.length ? (
                        <span className="week-task-sub">
                          {task.subtasks.filter((sub) => sub.done).length}/{task.subtasks.length}
                        </span>
                      ) : null}
                    </button>
                  ))}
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
        <div className="day-cal">
          <div className="day-section">
            <span className="day-section-label">All day</span>
            <div className="day-untimed">
              {untimed.length ? (
                untimed.map((task) => (
                  <button
                    type="button"
                    key={task.id}
                    className={cx("day-task", task.status === "done" && "is-done", `prio-${task.priority}`)}
                    onClick={() => openTask(task)}
                  >
                    <span className="day-task-dot" />
                    <span className="day-task-title">{task.title}</span>
                    <span className="day-task-list">{listMap.get(task.listId)?.name}</span>
                  </button>
                ))
              ) : (
                <button type="button" className="day-slot-add" onClick={() => openNew({ dueDate: anchor })}>
                  <Icon name="plus" size={13} /> Add an all-day task
                </button>
              )}
            </div>
          </div>

          <div className="day-hours">
            {HOURS.map((hour) => {
              const hourTasks = (byDate.get(anchor) ?? []).filter((task) => {
                if (!task.dueTime) return false;
                const taskHour = Math.floor(timeToMinutes(task.dueTime) / 60);
                if (hour === HOURS[0]) return taskHour <= HOURS[0];
                if (hour === HOURS[HOURS.length - 1]) return taskHour >= HOURS[HOURS.length - 1];
                return taskHour === hour;
              });
              const isNow = anchor === todayKey() && new Date().getHours() === hour;
              return (
                <div className={cx("day-hour", isNow && "is-now")} key={hour}>
                  <span className="day-hour-label">
                    {new Intl.DateTimeFormat(undefined, { hour: "numeric" }).format(
                      new Date(2020, 0, 1, hour, 0),
                    )}
                  </span>
                  <div className="day-hour-slot">
                    {hourTasks.map((task) => (
                      <button
                        type="button"
                        key={task.id}
                        className={cx("day-task", task.status === "done" && "is-done", `prio-${task.priority}`)}
                        onClick={() => openTask(task)}
                      >
                        <span className="day-task-dot" />
                        <span className="day-task-time">{formatTime(task.dueTime)}</span>
                        <span className="day-task-title">{task.title}</span>
                        <span className="day-task-list">{listMap.get(task.listId)?.name}</span>
                      </button>
                    ))}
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
      ) : null}
    </>
  );
}
