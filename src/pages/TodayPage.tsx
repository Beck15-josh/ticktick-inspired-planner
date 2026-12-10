import { Link } from "react-router-dom";
import { PageHeader } from "../components/PageHeader";
import { QuickAdd } from "../components/QuickAdd";
import { StatCard } from "../components/StatCard";
import { TaskViews } from "../components/task/TaskViews";
import { Ring } from "../components/Ring";
import { Icon } from "../components/Icon";
import { useTaskDialog } from "../components/TaskDialog";
import { useApp } from "../state/AppContext";
import { useToast } from "../components/Toast";
import {
  completedToday,
  focusMinutesToday,
  habitDoneToday,
  overdueTasks,
  upcomingTasks,
} from "../state/selectors";
import { formatLongDate, formatTime, greeting, relativeDay, todayKey } from "../lib/date";
import { sortByTime } from "../lib/recurrence";
import { cx } from "../lib/utils";

export function TodayPage() {
  const today = todayKey();
  const { state, dispatch } = useApp();
  const { openNew, openTask } = useTaskDialog();
  const { notify } = useToast();

  const dueToday = state.tasks.filter((task) => task.dueDate === today);
  const openDueToday = dueToday.filter((task) => task.status !== "done");
  const overdue = overdueTasks(state);
  const tasks = [...overdue, ...sortByTime(dueToday)];
  const doneToday = completedToday(state);
  const focus = focusMinutesToday(state);
  const habits = habitDoneToday(state);
  const habitPercent = habits.total ? habits.done / habits.total : 0;
  const nextDeadlines = upcomingTasks(state).slice(0, 4);
  const keptStreak = state.habits.length
    ? Math.max(...state.habits.map((habit) => (habit.log.includes(today) ? 1 : 0)))
    : 0;

  return (
    <>
      <PageHeader
        eyebrow={formatLongDate(today)}
        title={`${greeting()}.`}
        subtitle="A steady plan beats a busy day. Start with what matters."
        actions={
          <>
            <Link to="/focus" className="btn btn-ghost hide-mobile">
              <Icon name="timer" size={16} /> Start focus
            </Link>
            <button type="button" className="btn btn-primary" onClick={() => openNew({ dueDate: today })}>
              <Icon name="plus" size={16} /> Add task
            </button>
          </>
        }
      />

      <div className="stat-grid">
        <StatCard
          label="Due today"
          value={openDueToday.length}
          hint={`${dueToday.length - openDueToday.length} done`}
          icon="sun"
          tone="accent"
        />
        <StatCard label="Completed" value={doneToday} hint="today" icon="check" />
        <StatCard
          label="Overdue"
          value={overdue.length}
          hint={overdue.length ? "needs a look" : "all clear"}
          icon="clock"
          tone={overdue.length ? "danger" : "muted"}
        />
        <StatCard label="Focus" value={`${focus}m`} hint="logged today" icon="timer" />
      </div>

      <QuickAdd dueDate={today} placeholder="Add something for today…" />

      <div
        className={cx(
          "today-layout",
          (state.settings.defaultView === "board" ||
            state.settings.defaultView === "calendar" ||
            state.settings.defaultView === "grid") &&
            "is-wide",
        )}
      >
        <div className="today-main">
          <TaskViews
            tasks={tasks}
            showList
            emptyTitle="Today is clear"
            emptyHint="Nothing is due. Capture a thought, or take a real break."
            addDefaults={{ dueDate: today }}
          />
        </div>

        <aside className="today-aside">
          <section className="aside-card">
            <header className="aside-head">
              <div>
                <p className="aside-eyebrow">Rituals</p>
                <h2>Habits</h2>
              </div>
              <Ring progress={habitPercent} size={44} stroke={4}>
                <span className="ring-count">
                  {habits.done}/{habits.total}
                </span>
              </Ring>
            </header>
            {state.habits.length ? (
              <ul className="habit-mini-list">
                {state.habits.map((habit) => {
                  const done = habit.log.includes(today);
                  return (
                    <li key={habit.id} className={cx("habit-mini", done && "is-done")}>
                      <button
                        type="button"
                        className="habit-mini-check"
                        style={done ? { background: habit.color, borderColor: habit.color } : undefined}
                        onClick={() => {
                          dispatch({ type: "habit/toggle", id: habit.id, date: today });
                          if (!done) notify(`${habit.name} done today`, { tone: "success" });
                        }}
                        aria-pressed={done}
                        aria-label={done ? `Uncheck ${habit.name}` : `Check ${habit.name}`}
                      >
                        <Icon name="check" size={12} />
                      </button>
                      <span className="habit-mini-emoji">{habit.emoji}</span>
                      <span className="habit-mini-name">{habit.name}</span>
                    </li>
                  );
                })}
              </ul>
            ) : (
              <p className="aside-empty">No habits yet. Start with one small daily action.</p>
            )}
            <Link to="/habits" className="aside-link">
              {state.habits.length ? "Manage habits" : "Create a habit"} <Icon name="arrowRight" size={14} />
            </Link>
            {keptStreak > 0 ? <p className="aside-footnote">You have a habit checked today. Keep the chain going.</p> : null}
          </section>

          <section className="aside-card">
            <header className="aside-head">
              <div>
                <p className="aside-eyebrow">Look ahead</p>
                <h2>Next deadlines</h2>
              </div>
            </header>
            {nextDeadlines.length ? (
              <ul className="deadline-list">
                {nextDeadlines.map((task) => {
                  const list = state.lists.find((item) => item.id === task.listId);
                  return (
                    <li key={task.id}>
                      <button type="button" className="deadline-item" onClick={() => openTask(task)}>
                        <span className="deadline-dot" style={{ background: list?.color ?? "var(--accent)" }} />
                        <span className="deadline-body">
                          <span className="deadline-title">{task.title}</span>
                          <span className="deadline-meta">
                            {relativeDay(task.dueDate)}
                            {task.dueTime ? ` · ${formatTime(task.dueTime)}` : ""} · {list?.name}
                          </span>
                        </span>
                        <Icon name="chevronRight" size={14} />
                      </button>
                    </li>
                  );
                })}
              </ul>
            ) : (
              <p className="aside-empty">Nothing ahead. Enjoy the open space.</p>
            )}
            <Link to="/upcoming" className="aside-link">
              View upcoming <Icon name="arrowRight" size={14} />
            </Link>
          </section>

          <section className="aside-card focus-cta">
            <span className="focus-cta-mark">
              <Icon name="timer" size={20} />
            </span>
            <h2>One thing at a time</h2>
            <p>Start a calm {state.settings.focusMinutes}-minute session and let the rest wait.</p>
            <Link to="/focus" className="btn btn-soft">
              Open focus timer <Icon name="arrowRight" size={15} />
            </Link>
          </section>
        </aside>
      </div>
    </>
  );
}

