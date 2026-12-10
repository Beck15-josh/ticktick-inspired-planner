import { Link } from "react-router-dom";
import { PageHeader } from "../components/PageHeader";
import { Ring } from "../components/Ring";
import { Icon } from "../components/Icon";
import { useTaskDialog } from "../components/TaskDialog";
import { useApp } from "../state/AppContext";
import { usePomodoro } from "../hooks/usePomodoro";
import { focusMinutesToday } from "../state/selectors";
import { minutesToLabel, todayKey } from "../lib/date";
import { sortByTime } from "../lib/recurrence";
import { cx } from "../lib/utils";

const MODE_COPY = {
  focus: { label: "Focus", hint: "One task. No tabs." },
  short: { label: "Short break", hint: "Stand up. Look away." },
  long: { label: "Long break", hint: "Step out for a while." },
} as const;

export function FocusPage() {
  const { state } = useApp();
  const { openTask } = useTaskDialog();
  const timer = usePomodoro();
  const today = todayKey();
  const sessionsToday = state.sessions.filter((session) => session.endedAt.slice(0, 10) === today);
  const minutesToday = focusMinutesToday(state);
  const linkedTask = state.tasks.find((task) => task.id === timer.linkedTaskId);
  const openTasks = sortByTime(state.tasks.filter((task) => task.status !== "done"));
  const cycleCount = Math.max(1, state.settings.sessionsBeforeLongBreak);
  const filledCycles = timer.finishedFocus % cycleCount;
  const time = `${String(Math.floor(timer.remaining / 60)).padStart(2, "0")}:${String(timer.remaining % 60).padStart(2, "0")}`;

  return (
    <>
      <PageHeader
        eyebrow="Deep work"
        title="Focus"
        subtitle="A calm timer for one thing at a time. Sessions are saved with your planner."
        actions={
          <Link to="/settings" className="btn btn-ghost">
            <Icon name="settings" size={15} /> Timer settings
          </Link>
        }
      />

      <div className="focus-layout">
        <section className={cx("focus-timer-card", timer.running && "is-running")}>
          <div className="focus-mode-tabs" role="tablist" aria-label="Timer mode">
            {(["focus", "short", "long"] as const).map((mode) => (
              <button
                key={mode}
                type="button"
                role="tab"
                aria-selected={timer.mode === mode}
                className={cx(timer.mode === mode && "is-active")}
                onClick={() => timer.chooseMode(mode)}
              >
                {MODE_COPY[mode].label}
              </button>
            ))}
          </div>

          <div className="timer-stage">
            <Ring
              progress={timer.progress}
              size={300}
              stroke={7}
              className="timer-ring"
              trackColor="var(--timer-track)"
            >
              <div className="timer-content">
                <span className="timer-eyebrow">{MODE_COPY[timer.mode].label}</span>
                <span className="timer-digits" aria-live="polite">
                  {time}
                </span>
                <span className="timer-hint">{timer.running ? MODE_COPY[timer.mode].hint : "Ready when you are"}</span>
              </div>
            </Ring>
            <div className="timer-controls">
              <button
                type="button"
                className="icon-btn round"
                onClick={() => timer.reset()}
                aria-label="Reset timer"
                title="Reset"
              >
                <Icon name="reset" size={20} />
              </button>
              <button
                type="button"
                className={cx("timer-main-btn", timer.running && "is-running")}
                onClick={timer.running ? timer.pause : timer.start}
              >
                <Icon name={timer.running ? "pause" : "play"} size={22} />
                {timer.running ? "Pause" : "Start"}
              </button>
              <button
                type="button"
                className="icon-btn round"
                onClick={timer.skip}
                aria-label="Skip to next session"
                title="Skip"
              >
                <Icon name="skip" size={20} />
              </button>
            </div>
          </div>

          <div className="timer-linked">
            <p className="field-label">
              <Icon name="target" size={14} /> Focus on
            </p>
            {linkedTask ? (
              <div className="linked-task">
                <button type="button" className="linked-task-title" onClick={() => openTask(linkedTask)}>
                  {linkedTask.title}
                </button>
                <button
                  type="button"
                  className="btn btn-soft btn-sm"
                  onClick={() => timer.toggleLinkedTask(linkedTask.id)}
                >
                  <Icon name="check" size={14} /> Complete
                </button>
                <button
                  type="button"
                  className="icon-btn tiny"
                  aria-label="Unlink task"
                  onClick={() => timer.setLinkedTaskId(null)}
                >
                  <Icon name="close" size={14} />
                </button>
              </div>
            ) : (
              <select
                value=""
                onChange={(event) => timer.setLinkedTaskId(event.target.value || null)}
                aria-label="Choose a task to focus on"
              >
                <option value="">Choose a task (optional)</option>
                {openTasks.map((task) => (
                  <option key={task.id} value={task.id}>
                    {task.title}
                  </option>
                ))}
              </select>
            )}
          </div>

          <div className="timer-cycles">
            <div className="cycle-dots" aria-label={`${filledCycles} of ${cycleCount} focus sessions in this cycle`}>
              {Array.from({ length: cycleCount }, (_, index) => (
                <span key={index} className={cx("cycle-dot", index < filledCycles && "is-filled")} />
              ))}
            </div>
            <span>{filledCycles} / {cycleCount} sessions before a long break</span>
          </div>
        </section>

        <aside className="focus-aside">
          <section className="aside-card">
            <header className="aside-head">
              <div>
                <p className="aside-eyebrow">Today</p>
                <h2>Focus log</h2>
              </div>
            </header>
            <div className="focus-stats">
              <div>
                <strong>{minutesToLabel(minutesToday)}</strong>
                <span>focused</span>
              </div>
              <div>
                <strong>{sessionsToday.length}</strong>
                <span>sessions</span>
              </div>
            </div>
            {sessionsToday.length ? (
              <ul className="session-list">
                {sessionsToday.slice(0, 5).map((session) => {
                  const task = state.tasks.find((item) => item.id === session.taskId);
                  return (
                    <li key={session.id}>
                      <span className="session-dot" />
                      <span className="session-body">
                        <span>{task?.title ?? "Unlinked focus session"}</span>
                        <span className="session-meta">
                          {session.minutes} min ·{" "}
                          {new Date(session.endedAt).toLocaleTimeString([], { hour: "numeric", minute: "2-digit" })}
                        </span>
                      </span>
                    </li>
                  );
                })}
              </ul>
            ) : (
              <p className="aside-empty">No sessions yet today. Start small — ten minutes is enough.</p>
            )}
          </section>

          <section className="aside-card">
            <header className="aside-head">
              <div>
                <p className="aside-eyebrow">How it works</p>
                <h2>A gentle rhythm</h2>
              </div>
            </header>
            <ol className="focus-steps">
              <li>
                <span>1</span> Choose a task, then start the timer.
              </li>
              <li>
                <span>2</span> Work until the chime. Nothing else.
              </li>
              <li>
                <span>3</span> Take the break. Log the session automatically.
              </li>
            </ol>
            <p className="aside-footnote">
              {state.settings.focusMinutes} min focus · {state.settings.shortBreakMinutes} min short ·{" "}
              {state.settings.longBreakMinutes} min long
            </p>
            <Link to="/settings" className="aside-link">
              Adjust timer lengths <Icon name="arrowRight" size={14} />
            </Link>
          </section>

          <Link to="/settings" className="focus-test">
            <Icon name="bell" size={15} /> Reminder preferences
          </Link>
        </aside>
      </div>
    </>
  );
}
