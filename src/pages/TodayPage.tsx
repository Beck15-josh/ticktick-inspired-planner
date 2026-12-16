import { useMemo } from "react";
import { Link } from "react-router-dom";
import { PageHeader } from "../components/PageHeader";
import { QuickAdd } from "../components/QuickAdd";
import { TaskViews } from "../components/task/TaskViews";
import { Ring } from "../components/Ring";
import { Icon } from "../components/Icon";
import { HabitIcon } from "../components/EntityIcon";
import { TodayEvents } from "../components/calendar/EventSections";
import { useTaskDialog } from "../components/TaskDialog";
import { useApp } from "../state/AppContext";
import { useToast } from "../components/Toast";
import {
  focusMinutesToday,
  habitDoneToday,
  todayOverview,
  upcomingTasks,
} from "../state/selectors";
import { formatLongDate, formatTime, greeting, relativeDay, todayKey } from "../lib/date";
import {
  habitCanCheckInOn,
  habitIsScheduledOn,
  habitSchedule,
  habitScheduleLabel,
  habitWeekProgress,
} from "../lib/habits";
import { sortByTime } from "../lib/recurrence";
import { cx } from "../lib/utils";

export function TodayPage() {
  const today = todayKey();
  const { state, dispatch } = useApp();
  const { openTask } = useTaskDialog();
  const { notify } = useToast();

  const data = useMemo(() => {
    const overview = todayOverview(state, today);
    // Completed tasks move to their own section, so active lists stay active.
    const tasks = [...
      overview.overdue,
      ...sortByTime(overview.openDueToday),
      ...sortByTime(overview.early),
    ];
    const habits = habitDoneToday(state);
    return {
      ...overview,
      tasks,
      focus: focusMinutesToday(state),
      habits,
      habitPercent: habits.total ? habits.done / habits.total : 1,
      nextDeadlines: upcomingTasks(state).slice(0, 4),
      hasCheckInToday: state.habits.some((habit) => habit.log.includes(today)),
    };
  }, [state, today]);
  const {
    openDueToday,
    early,
    overdue,
    completedToday,
    tasks,
    focus,
    habits,
    habitPercent,
    nextDeadlines,
    hasCheckInToday,
    progress,
    done,
    total,
  } = data;

  return (
    <>
      <PageHeader
        eyebrow={formatLongDate(today)}
        title={`${greeting()}.`}
        subtitle={`${openDueToday.length} due today${early.length ? ` · ${early.length} daily until due` : ""} · ${overdue.length} overdue · ${completedToday} completed`}
      />

      <QuickAdd dueDate={today} placeholder="Add something for today…" />

      <div className="today-meter" role="group" aria-label="Today's progress">
        <div className="today-meter-copy">
          <span className="today-meter-stat">
            <strong key={`due-${openDueToday.length}`}>{openDueToday.length}</strong> due today
          </span>
          {early.length > 0 ? (
            <span className="today-meter-stat">
              <strong key={`daily-${early.length}`}>{early.length}</strong> daily until due
            </span>
          ) : null}
          <span className={cx("today-meter-stat", overdue.length > 0 && "is-overdue")}>
            <strong key={`overdue-${overdue.length}`}>{overdue.length}</strong> overdue
          </span>
          <span className="today-meter-stat">
            <strong key={`completed-${completedToday}`}>{completedToday}</strong> completed
          </span>
          {focus > 0 ? (
            <span className="today-meter-focus">
              <Icon name="timer" size={12} /> {focus}m
            </span>
          ) : null}
        </div>
        <div className="today-meter-progress">
          <div
            className="today-meter-track"
            role="progressbar"
            aria-label="Today's scheduled tasks completed"
            aria-valuemin={0}
            aria-valuemax={Math.max(total, 1)}
            aria-valuenow={total ? done : 0}
            aria-valuetext={total ? `${done} of ${total} scheduled tasks completed` : "Nothing scheduled today"}
          >
            <span style={{ width: `${progress}%` }} />
          </div>
          <span className="today-meter-fraction" aria-hidden="true">
            {total > 0 ? `${done} of ${total} today` : "Nothing scheduled today"}
          </span>
        </div>
      </div>

      <TodayEvents />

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
            earlyInToday
            emptyTitle="Today is clear"
            emptyHint="Nothing is due today. Add a task or an assignment, or take a break."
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
                  {habits.total ? `${habits.done}/${habits.total}` : "—"}
                </span>
              </Ring>
            </header>
            {state.habits.length ? (
              <ul className="habit-mini-list">
                {state.habits.map((habit) => {
                  const schedule = habitSchedule(habit);
                  const scheduleLabel = habitScheduleLabel(schedule, state.settings.weekStartsOn);
                  const progress = habitWeekProgress(habit, state.settings.weekStartsOn);
                  const done = habit.log.includes(today);
                  const scheduledToday = habitIsScheduledOn(habit, today);
                  const flexible = schedule.type === "weekly";
                  const canCheck = habitCanCheckInOn(habit, today);
                  const restDay = !scheduledToday && !flexible;
                  return (
                    <li
                      key={habit.id}
                      className={cx("habit-mini", done && "is-done", restDay && "is-rest")}
                    >
                      <button
                        type="button"
                        className="habit-mini-check"
                        disabled={!canCheck}
                        onClick={() => {
                          if (!canCheck) return;
                          dispatch({ type: "habit/toggle", id: habit.id, date: today });
                          if (!done) notify(`${habit.name} done today`, { tone: "success" });
                        }}
                        aria-pressed={done}
                        aria-label={
                          done
                            ? `Uncheck ${habit.name}`
                            : canCheck
                              ? `Check ${habit.name}`
                              : `${habit.name} is a rest day`
                        }
                      >
                        <Icon name="check" size={12} />
                      </button>
                      <span className="habit-mini-emoji" style={{ color: habit.color }}>
                        <HabitIcon habit={habit} size={14} />
                      </span>
                      <span className="habit-mini-copy">
                        <span className="habit-mini-name">{habit.name}</span>
                        <span className="habit-mini-meta">
                          {scheduleLabel} · {progress.done}/{progress.target} this week
                          {restDay ? " · Rest day" : ""}
                        </span>
                      </span>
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
            {hasCheckInToday ? <p className="aside-footnote">You have a habit checked today. Keep the chain going.</p> : null}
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

          <Link to="/focus" className="aside-card focus-cta">
            <span className="focus-cta-mark">
              <Icon name="timer" size={18} />
            </span>
            <span className="focus-cta-copy">
              <strong>Focus for {state.settings.focusMinutes} minutes</strong>
              <span>One task. No tabs.</span>
            </span>
            <Icon name="chevronRight" size={15} />
          </Link>
        </aside>
      </div>
    </>
  );
}

