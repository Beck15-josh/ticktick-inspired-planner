import { useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import type { Habit, ImportantEvent, Task } from "../../types";
import type { HabitRow } from "../../lib/commandCenter";
import {
  habitCountOn,
  habitCanCheckInOn,
  habitIsScheduledOn,
  habitSchedule,
  habitScheduleLabel,
  habitWeekProgress,
  habitDailyTarget,
} from "../../lib/habits";
import { habitIconName } from "../../lib/entityIcons";
import {
  dayNumber,
  formatTime,
  relativeDay,
  todayKey,
} from "../../lib/date";
import { cx } from "../../lib/utils";
import { Icon } from "../Icon";

const MONTH_SHORT = new Intl.DateTimeFormat(undefined, { month: "short" });

export function monthAbbrev(key: string): string {
  const [y, m, d] = key.split("-").map(Number);
  return MONTH_SHORT.format(new Date(y, m - 1, d));
}

/* ------------------------------------------------------------------ */
/* Habits                                                              */
/* ------------------------------------------------------------------ */

interface HabitsWidgetProps {
  date: string;
  isToday: boolean;
  rows: HabitRow[];
  summary: { done: number; total: number; flexibleDone: number; flexibleTotal: number };
  weekStartsOn: 0 | 1;
  onToggle: (habit: Habit) => void;
}

export function HabitsWidget({ date, isToday, rows, summary, weekStartsOn, onToggle }: HabitsWidgetProps) {
  const navigate = useNavigate();
  const today = todayKey();
  const meta = summary.total
    ? `${summary.done}/${summary.total} today`
    : summary.flexibleTotal
      ? `${summary.flexibleDone}/${summary.flexibleTotal} this week`
      : "None scheduled";

  return (
    <section className="cc-card cc-widget cc-widget-habits" aria-label="Habits and routines">
      <header className="cc-card-head">
        <div className="cc-card-head-main">
          <h2>Habits &amp; routines</h2>
          <span className="cc-card-sub">{isToday ? meta : relativeDay(date)}</span>
        </div>
        <Link to="/habits" className="cc-textbtn">
          All habits
        </Link>
      </header>
      {rows.length > 0 ? (
        <ul className="cc-habit-list">
          {rows.map((row) => {
            const { habit, target, count, done, scheduled, flexible, restDay } = row;
            const canCheck =
              date <= today &&
              habitCanCheckInOn(habit, date) &&
              (isToday || scheduled || flexible || done);
            const scheduleLabel = habitScheduleLabel(habitSchedule(habit), weekStartsOn);
            const weekProgress = habitWeekProgress(habit, weekStartsOn);
            const percent = target > 0 ? Math.round((count / target) * 100) : 0;
            return (
              <li key={habit.id} className={cx("cc-habit-row", done && "is-done", restDay && "is-rest")}>
                <button
                  type="button"
                  className={cx("cc-check cc-habit-check", done && "is-done")}
                  disabled={!canCheck}
                  aria-pressed={done}
                  aria-label={
                    restDay
                      ? `${habit.name} is a rest day`
                      : done
                        ? `Reset ${habit.name} for ${isToday ? "today" : relativeDay(date)}`
                        : `Progress ${habit.name}, ${count} of ${target}`
                  }
                  onClick={() => onToggle(habit)}
                >
                  <span className="cc-check-inner" style={{ ["--habit-progress" as string]: `${percent}%` }}>
                    <Icon name="check" size={13} />
                  </span>
                </button>
                <button type="button" className="cc-habit-main" onClick={() => navigate("/habits")}>
                  <span
                    className="cc-habit-icon"
                    style={{ background: `${habit.color}1f`, color: habit.color }}
                    aria-hidden="true"
                  >
                    <Icon name={habitIconName(habit)} size={15} />
                  </span>
                  <span className="cc-habit-copy">
                    <strong>{habit.name}</strong>
                    <small>
                      {scheduleLabel} · {weekProgress.done}/{weekProgress.target} this week
                    </small>
                  </span>
                  <span className="cc-habit-count">
                    {count}/{target}
                  </span>
                  {habit.time ? <span className="cc-habit-time">{formatTime(habit.time)}</span> : null}
                </button>
              </li>
            );
          })}
        </ul>
      ) : (
        <div className="cc-empty is-compact">
          <span className="cc-empty-icon">
            <Icon name="sprout" size={17} />
          </span>
          <p>
            <strong>No habits yet</strong>
            <span>Start with one small action you can repeat.</span>
          </p>
          <Link to="/habits" className="cc-btn">
            <Icon name="plus" size={13} /> Add
          </Link>
        </div>
      )}
    </section>
  );
}

/* ------------------------------------------------------------------ */
/* Goals                                                               */
/* ------------------------------------------------------------------ */

interface GoalsWidgetProps {
  lists: { id: string; name: string; color: string; icon?: string }[];
  progress: { listId: string; done: number; total: number }[];
}

export function GoalsWidget({ lists, progress }: GoalsWidgetProps) {
  const byList = new Map(progress.map((item) => [item.listId, item]));
  const sorted = [...lists].sort((a, b) => {
    const aTotal = byList.get(a.id)?.total ?? 0;
    const bTotal = byList.get(b.id)?.total ?? 0;
    return bTotal - aTotal;
  });
  return (
    <section className="cc-card cc-widget cc-widget-goals" aria-label="Goals and progress">
      <header className="cc-card-head">
        <div className="cc-card-head-main">
          <h2>Goals &amp; progress</h2>
          <span className="cc-card-sub">{lists.length} goal{lists.length === 1 ? "" : "s"}</span>
        </div>
        <Link to="/lists" className="cc-textbtn">
          All goals
        </Link>
      </header>
      {sorted.length > 0 ? (
        <ul className="cc-goal-list">
          {sorted.slice(0, 5).map((list) => {
            const stat = byList.get(list.id) ?? { done: 0, total: 0 };
            const percent = stat.total ? Math.round((stat.done / stat.total) * 100) : 0;
            return (
              <li key={list.id}>
                <Link to={`/lists/${list.id}`} className="cc-goal-row">
                  <span className="cc-goal-line">
                    <span className="cc-goal-name">
                      <span className="list-dot" style={{ background: list.color }} />
                      {list.name}
                    </span>
                    <small>{stat.total ? `${stat.done}/${stat.total}` : "Empty"}</small>
                  </span>
                  <span
                    className="cc-goal-track"
                    role="progressbar"
                    aria-label={`${list.name} progress`}
                    aria-valuemin={0}
                    aria-valuemax={Math.max(stat.total, 1)}
                    aria-valuenow={stat.done}
                  >
                    <span style={{ width: `${percent}%`, background: list.color }} />
                  </span>
                </Link>
              </li>
            );
          })}
          {sorted.length > 5 ? (
            <li className="cc-widget-more">
              <Link to="/lists" className="cc-textbtn">
                +{sorted.length - 5} more goals
              </Link>
            </li>
          ) : null}
        </ul>
      ) : (
        <div className="cc-empty is-compact">
          <span className="cc-empty-icon">
            <Icon name="target" size={17} />
          </span>
          <p>
            <strong>No goals yet</strong>
            <span>Group related tasks into a goal to track progress.</span>
          </p>
          <Link to="/lists" className="cc-btn">
            <Icon name="plus" size={13} /> New goal
          </Link>
        </div>
      )}
    </section>
  );
}

/* ------------------------------------------------------------------ */
/* Upcoming deadlines                                                  */
/* ------------------------------------------------------------------ */

interface DeadlinesWidgetProps {
  tasks: Task[];
  lists: { id: string; name: string; color: string }[];
  onOpenTask: (task: Task) => void;
}

export function DeadlinesWidget({ tasks, lists, onOpenTask }: DeadlinesWidgetProps) {
  const listMap = new Map(lists.map((list) => [list.id, list]));
  return (
    <section className="cc-card cc-widget cc-widget-deadlines" aria-label="Upcoming deadlines">
      <header className="cc-card-head">
        <div className="cc-card-head-main">
          <h2>Upcoming deadlines</h2>
          <span className="cc-card-sub">Assignments &amp; tasks</span>
        </div>
        <Link to="/upcoming" className="cc-textbtn">
          View all
        </Link>
      </header>
      {tasks.length > 0 ? (
        <ul className="cc-deadline-list">
          {tasks.slice(0, 4).map((task) => {
            const list = listMap.get(task.listId);
            return (
              <li key={task.id}>
                <button type="button" className="cc-deadline-row" onClick={() => onOpenTask(task)}>
                  <span
                    className="cc-deadline-mark"
                    style={{ background: list?.color ?? "var(--accent)" }}
                    aria-hidden="true"
                  />
                  <span className="cc-deadline-copy">
                    <strong>{task.title}</strong>
                    <small>
                      {relativeDay(task.dueDate)}
                      {task.dueTime ? ` · ${formatTime(task.dueTime)}` : ""} · {list?.name ?? "Inbox"}
                    </small>
                  </span>
                  {task.kind === "assignment" ? (
                    <span className="cc-mini-tag">
                      <Icon name="pen" size={11} /> Assignment
                    </span>
                  ) : null}
                  <Icon name="chevronRight" size={15} />
                </button>
              </li>
            );
          })}
        </ul>
      ) : (
        <div className="cc-empty is-compact">
          <span className="cc-empty-icon">
            <Icon name="flag" size={17} />
          </span>
          <p>
            <strong>Nothing ahead</strong>
            <span>Open assignments and tasks with a future date appear here.</span>
          </p>
        </div>
      )}
    </section>
  );
}

/* ------------------------------------------------------------------ */
/* Important events                                                    */
/* ------------------------------------------------------------------ */

interface ImportantWidgetProps {
  events: ImportantEvent[];
  onOpen: (event: ImportantEvent) => void;
  onAdd: () => void;
}

export function ImportantWidget({ events, onOpen, onAdd }: ImportantWidgetProps) {
  const [showAll, setShowAll] = useState(false);
  const visible = showAll ? events : events.slice(0, 4);
  return (
    <section className="cc-card cc-widget cc-widget-important" aria-label="Important events">
      <header className="cc-card-head">
        <div className="cc-card-head-main">
          <h2>Important events</h2>
          <span className="cc-card-sub">Tests, quizzes &amp; key dates</span>
        </div>
        <button type="button" className="cc-btn is-small" onClick={onAdd}>
          <Icon name="plus" size={13} /> Add
        </button>
      </header>
      {visible.length > 0 ? (
        <>
          <ul className="cc-important-list">
            {visible.map((item) => (
              <li key={item.id}>
                <button type="button" className="cc-important-row" onClick={() => onOpen(item)}>
                  <span className="cc-important-date" aria-hidden="true">
                    <strong>{dayNumber(item.date)}</strong>
                    <span>{monthAbbrev(item.date)}</span>
                  </span>
                  <span className="cc-important-copy">
                    <strong>{item.title}</strong>
                    <small>
                      {relativeDay(item.date)}
                      {item.time ? ` · ${formatTime(item.time)}` : ""}
                    </small>
                  </span>
                  <Icon name="chevronRight" size={15} />
                </button>
              </li>
            ))}
          </ul>
          {events.length > 4 ? (
            <button type="button" className="cc-show-more" onClick={() => setShowAll((value) => !value)}>
              {showAll ? "Show fewer" : `Show ${events.length - 4} more`}
            </button>
          ) : null}
        </>
      ) : (
        <div className="cc-empty is-compact">
          <span className="cc-empty-icon">
            <Icon name="flag" size={17} />
          </span>
          <p>
            <strong>No important dates ahead</strong>
            <span>Add tests, quizzes, exams, or other dates to remember.</span>
          </p>
          <button type="button" className="cc-btn" onClick={onAdd}>
            <Icon name="plus" size={13} /> Add
          </button>
        </div>
      )}
    </section>
  );
}

/* ------------------------------------------------------------------ */
/* Focus timer                                                         */
/* ------------------------------------------------------------------ */

interface FocusWidgetProps {
  focusMinutes: number;
  sessionMinutes: number;
}

export function FocusWidget({ focusMinutes, sessionMinutes }: FocusWidgetProps) {
  return (
    <Link to="/focus" className="cc-card cc-widget cc-focus-widget" aria-label="Focus timer">
      <span className="cc-focus-mark" aria-hidden="true">
        <Icon name="timer" size={19} />
      </span>
      <span className="cc-focus-copy">
        <span className="cc-focus-eyebrow">Focus timer</span>
        <strong>{focusMinutes > 0 ? `${focusMinutes} min focused today` : `Start a ${sessionMinutes}-minute session`}</strong>
        <small>One task. No tabs. Sessions are saved with your planner.</small>
      </span>
      <span className="cc-focus-go">
        <Icon name="play" size={14} />
      </span>
    </Link>
  );
}

/** Shared helper for a single habit's completion state on a date. */
export function habitDoneFor(habit: Habit, date: string): { count: number; target: number; done: boolean } {
  const target = habitDailyTarget(habit);
  const count = habitCountOn(habit, date);
  return { count, target, done: count >= target };
}

export function habitScheduled(habit: Habit, date: string): boolean {
  return habitIsScheduledOn(habit, date) || habitSchedule(habit).type === "weekly";
}
