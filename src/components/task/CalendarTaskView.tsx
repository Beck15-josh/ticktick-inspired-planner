import { useState } from "react";
import type { Task, TaskList } from "../../types";
import {
  dayNumber,
  formatDate,
  formatMonth,
  isSameMonth,
  isWeekend,
  monthMatrix,
  relativeDay,
  startOfMonth,
  todayKey,
  weekDays,
} from "../../lib/date";
import { useApp } from "../../state/AppContext";
import { calendarTaskMap, isDailyPreview } from "../../state/selectors";
import { useToast } from "../Toast";
import { useCalendar } from "../../calendar/CalendarContext";
import { EventItem } from "../calendar/EventItem";
import { useTaskDialog } from "../TaskDialog";
import { Icon } from "../Icon";
import { TaskCheck } from "../TaskCheck";
import { TaskMenu } from "./TaskMenu";
import { TaskMeta } from "./TaskMeta";
import { SwipeRow } from "./SwipeRow";
import { cx } from "../../lib/utils";
import { completionMessage } from "../../lib/taskText";

interface CalendarTaskViewProps {
  tasks: Task[];
  lists: TaskList[];
  showList?: boolean;
  listId?: string;
}

export function CalendarTaskView({ tasks, lists, showList, listId }: CalendarTaskViewProps) {
  const { state, dispatch } = useApp();
  const { notify } = useToast();
  const { eventsOnDate, convertEventToTask, isEventConverted } = useCalendar();
  const { openNew, openTask } = useTaskDialog();
  const today = todayKey();
  const [month, setMonth] = useState(startOfMonth(today));
  const [selected, setSelected] = useState<string | null>(today);
  const listMap = new Map(lists.map((list) => [list.id, list]));

  const cells = monthMatrix(month, state.settings.weekStartsOn);
  const headerDays = weekDays(today, state.settings.weekStartsOn);
  const byDate = calendarTaskMap(tasks, [...cells, today, ...(selected ? [selected] : [])], today);
  const selectedTasks = selected ? byDate.get(selected) ?? [] : [];
  const selectedEvents = selected ? eventsOnDate(selected) : [];
  const noDateTasks = tasks.filter((task) => !task.dueDate && task.status !== "done");

  const toggle = (task: Task) => {
    dispatch({ type: "task/toggle", id: task.id });
    if (task.status !== "done") {
      notify(completionMessage(task), { tone: "success" });
    }
  };

  const shiftMonth = (amount: number) => {
    const [year, monthNumber] = month.split("-").map(Number);
    const date = new Date(year, monthNumber - 1 + amount, 1);
    setMonth(`${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-01`);
  };

  return (
    <div className="cal-view">
      <header className="cal-view-head">
        <div className="cal-view-title">
          <h3>{formatMonth(month)}</h3>
          <button
            type="button"
            className="chip-btn"
            onClick={() => {
              setMonth(startOfMonth(todayKey()));
              setSelected(todayKey());
            }}
          >
            Today
          </button>
        </div>
        <div className="cal-view-nav">
          <button type="button" className="icon-btn" aria-label="Previous month" onClick={() => shiftMonth(-1)}>
            <Icon name="chevronLeft" size={17} />
          </button>
          <button type="button" className="icon-btn" aria-label="Next month" onClick={() => shiftMonth(1)}>
            <Icon name="chevronRight" size={17} />
          </button>
        </div>
      </header>

      <div className="mini-cal" role="grid" aria-label="Task calendar">
        <div className="mini-cal-weekdays" role="row">
          {headerDays.map((day) => (
            <span key={day} role="columnheader">
              {new Intl.DateTimeFormat(undefined, { weekday: "short" }).format(
                new Date(Number(day.slice(0, 4)), Number(day.slice(5, 7)) - 1, Number(day.slice(8, 10))),
              )}
            </span>
          ))}
        </div>
        <div className="mini-cal-grid">
          {cells.map((key) => {
            const dayTasks = byDate.get(key) ?? [];
            const isToday = key === todayKey();
            const outside = !isSameMonth(key, month);
            const visible = dayTasks.slice(0, 3);
            return (
              <div
                key={key}
                role="gridcell"
                className={cx(
                  "mini-cal-cell",
                  outside && "is-outside",
                  isToday && "is-today",
                  selected === key && "is-selected",
                  isWeekend(key) && "is-weekend",
                )}
              >
                <button
                  type="button"
                  className="mini-cal-date"
                  onClick={() => setSelected(key)}
                  aria-label={`Select ${formatDate(key)}`}
                >
                  {dayNumber(key)}
                </button>
                <div className="mini-cal-chips">
                  {visible.map((task) => {
                    const preview = isDailyPreview(task, key, today);
                    return (
                      <button
                        type="button"
                        key={task.id}
                        className={cx(
                          "cal-chip",
                          `prio-${task.priority}`,
                          task.status === "done" && "is-done",
                          preview && "is-daily-preview",
                        )}
                        onClick={() => openTask(task)}
                        title={
                          preview && task.dueDate
                            ? `${task.title} · Due ${formatDate(task.dueDate)} · Shows every day until due`
                            : task.title
                        }
                      >
                        <span className={cx("cal-chip-dot", task.status === "done" && "is-done")} />
                        {preview ? (
                          <span className="cal-chip-daily" aria-hidden="true">
                            <Icon name="sun" size={9} />
                          </span>
                        ) : null}
                        <span>{task.title}</span>
                      </button>
                    );
                  })}
                  {dayTasks.length > 3 ? (
                    <button type="button" className="cal-more" onClick={() => setSelected(key)}>
                      +{dayTasks.length - 3} more
                    </button>
                  ) : null}
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {selected ? (
        <section className="cal-day-panel">
          <header className="group-head">
            <div className="group-title">
              <h3>{relativeDay(selected)}</h3>
              <span className="group-count">{formatDate(selected)}</span>
            </div>
            <button
              type="button"
              className="btn btn-soft btn-sm"
              onClick={() => openNew({ dueDate: selected, listId })}
            >
              <Icon name="plus" size={14} /> Add task
            </button>
          </header>
          {selectedEvents.length ? (
            <div className="event-stack cal-view-events">
              {selectedEvents.map((event) => (
                <EventItem
                  key={event.id}
                  event={event}
                  compact
                  onConvert={convertEventToTask}
                  converted={isEventConverted(event.id)}
                />
              ))}
            </div>
          ) : null}
          {selectedTasks.length ? (
            <ul className="task-list">
              {selectedTasks.map((task) => {
                const list = listMap.get(task.listId);
                return (
                  <li
                    key={task.id}
                    className={cx(
                      "task-row compact",
                      task.status === "done" && "is-done",
                      task.kind === "assignment" && "is-assignment",
                      `prio-${task.priority}`,
                    )}
                  >
                    <SwipeRow
                      className="task-row-swipe"
                      onComplete={() => toggle(task)}
                      completed={task.status === "done"}
                      label={task.repeat ? "Done" : "Complete"}
                    >
                      <TaskCheck task={task} size="sm" onToggle={() => toggle(task)} />
                      <div className="task-body">
                        <button type="button" className="task-title-btn" onClick={() => openTask(task)}>
                          <span className="task-title">{task.title}</span>
                        </button>
                        <TaskMeta task={task} showList={showList} hideDate={task.dueDate === selected} listName={list?.name} listColor={list?.color} />
                      </div>
                      <TaskMenu task={task} lists={lists} />
                    </SwipeRow>
                  </li>
                );
              })}
            </ul>
          ) : selectedEvents.length ? (
            <p className="cal-day-empty">No tasks on this day. Calendar events are shown above.</p>
          ) : (
            <p className="cal-day-empty">Nothing scheduled. Keep the space, or add one small task.</p>
          )}
          {noDateTasks.length > 0 ? (
            <div className="cal-unscheduled">
              <p className="field-label">No date</p>
              <div className="unscheduled-chips">
                {noDateTasks.slice(0, 8).map((task) => (
                  <button type="button" key={task.id} className="chip-btn" onClick={() => openTask(task)}>
                    {task.title}
                  </button>
                ))}
              </div>
            </div>
          ) : null}
        </section>
      ) : null}
    </div>
  );
}
