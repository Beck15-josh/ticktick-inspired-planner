import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import type { ImportantEvent, Task } from "../../types";
import type {
  EveningDebrief,
  MorningBriefing,
  MorningDeadline,
  MorningPriority,
  TimelineItem,
} from "../../lib/commandCenter";
import { CATEGORY_META, briefingScheduleTime } from "../../lib/commandCenter";
import { formatTime, minutesToLabel, relativeDay, todayKey } from "../../lib/date";
import { cx } from "../../lib/utils";
import { Icon } from "../Icon";

type BriefingMode = "morning" | "evening";

interface BriefingCardProps {
  isToday: boolean;
  morning: MorningBriefing;
  evening: EveningDebrief | null;
  onOpenItem: (item: TimelineItem) => void;
  onOpenTask: (task: Task) => void;
  onOpenImportant: (event: ImportantEvent) => void;
  onMoveTask: (task: Task, days: number) => void;
}

function openDeadline(item: MorningDeadline, onOpenTask: (task: Task) => void, onOpenImportant: (event: ImportantEvent) => void) {
  if (item.task) onOpenTask(item.task);
  else if (item.important) onOpenImportant(item.important);
}

function openPriority(item: MorningPriority, onOpenTask: (task: Task) => void, onOpenImportant: (event: ImportantEvent) => void) {
  if (item.task) onOpenTask(item.task);
  else if (item.important) onOpenImportant(item.important);
}

export function BriefingCard({
  isToday,
  morning,
  evening,
  onOpenItem,
  onOpenTask,
  onOpenImportant,
  onMoveTask,
}: BriefingCardProps) {
  const preferred: BriefingMode = evening
    ? (() => {
        const hour = new Date().getHours();
        return !isToday || hour >= 17 ? "evening" : "morning";
      })()
    : "morning";
  const [mode, setMode] = useState<BriefingMode>(preferred);

  useEffect(() => {
    setMode(preferred);
    // The preferred mode depends on the selected date and time of day only.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [preferred]);

  const showEvening = mode === "evening" && evening !== null;

  return (
    <section className="cc-card cc-briefing" aria-label={showEvening ? "Evening debrief" : "Morning briefing"}>
      <header className="cc-card-head">
        <div className="cc-card-head-main cc-brief-head">
          <span className="cc-brief-icon" aria-hidden="true">
            <Icon name={showEvening ? "moon" : "sunrise"} size={16} />
          </span>
          <div>
            <h2>{showEvening ? "Evening debrief" : "Morning briefing"}</h2>
            <span className="cc-card-sub">
              {evening
                ? showEvening
                  ? "Recorded results and next steps"
                  : "Your plan for the day"
                : "Your plan for the day"}
            </span>
          </div>
        </div>
        <div className="cc-seg" role="tablist" aria-label="Briefing mode">
          <button
            type="button"
            role="tab"
            aria-selected={!showEvening}
            className={cx(!showEvening && "is-active")}
            onClick={() => setMode("morning")}
          >
            Morning
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={showEvening}
            className={cx(showEvening && "is-active")}
            disabled={!evening}
            onClick={() => setMode("evening")}
          >
            Evening
          </button>
        </div>
      </header>

      {showEvening && evening ? (
        <div className="cc-brief-body">
          <div className="cc-assess" data-tone={evening.assessment.tone}>
            <span className="cc-assess-badge">
              <Icon
                name={
                  evening.assessment.tone === "good"
                    ? "checkCircle"
                    : evening.assessment.tone === "ok"
                      ? "trend"
                      : evening.assessment.tone === "low"
                        ? "info"
                        : "moon"
                }
                size={14}
              />
              {evening.assessment.label}
            </span>
            <p>{evening.assessment.text}</p>
          </div>

          <div className="cc-brief-stats" role="group" aria-label="Day results">
            <div className="cc-brief-stat">
              <span>Completed</span>
              <strong>{evening.completedTitles.length}</strong>
            </div>
            <div className="cc-brief-stat">
              <span>Unfinished</span>
              <strong>{evening.incomplete.length}</strong>
            </div>
            <div className="cc-brief-stat">
              <span>Habits</span>
              <strong>{evening.habitLabel}</strong>
            </div>
            <div className="cc-brief-stat">
              <span>Focus</span>
              <strong>{minutesToLabel(evening.focusMinutes)}</strong>
            </div>
            <div className="cc-brief-stat">
              <span>Due met</span>
              <strong>{evening.dueTotal > 0 ? `${evening.dueDone}/${evening.dueTotal}` : "None"}</strong>
            </div>
          </div>

          <div className="cc-brief-blocks">
            <div className="cc-brief-block">
              <h3>Completed</h3>
              {evening.completedTitles.length > 0 ? (
                <ul className="cc-brief-list">
                  {evening.completedTitles.slice(0, 5).map((title, index) => (
                    <li key={`${title}-${index}`} className="cc-brief-item is-done">
                      <Icon name="check" size={13} />
                      <span>{title}</span>
                    </li>
                  ))}
                  {evening.completedTitles.length > 5 ? (
                    <li className="cc-brief-more">+{evening.completedTitles.length - 5} more completed</li>
                  ) : null}
                </ul>
              ) : (
                <p className="cc-brief-none">No tasks were completed {evening.dayWord}.</p>
              )}
            </div>

            <div className="cc-brief-block">
              <h3>Habits completed</h3>
              {evening.habitsDone.length > 0 ? (
                <ul className="cc-brief-list">
                  {evening.habitsDone.slice(0, 5).map((habit) => (
                    <li key={habit.name} className={cx("cc-brief-item", habit.done && "is-done")}>
                      <Icon name={habit.done ? "checkCircle" : "clock"} size={13} />
                      <span>{habit.name}</span>
                      <small>{habit.done ? "Done" : `${habit.count}/${habit.target}`}</small>
                    </li>
                  ))}
                  {evening.habitsDone.length > 5 ? (
                    <li className="cc-brief-more">+{evening.habitsDone.length - 5} more habits</li>
                  ) : null}
                </ul>
              ) : (
                <p className="cc-brief-none">No habits are scheduled for {evening.dayWord}.</p>
              )}
            </div>

            <div className="cc-brief-block">
              <h3>Goals &amp; progress</h3>
              {evening.goals.length > 0 ? (
                <ul className="cc-brief-goals">
                  {evening.goals.slice(0, 4).map((goal) => {
                    const percent = goal.total ? Math.round((goal.done / goal.total) * 100) : 0;
                    return (
                      <li key={goal.list.id}>
                        <Link to={`/lists/${goal.list.id}`} className="cc-brief-goal">
                          <span className="cc-goal-line">
                            <span className="cc-goal-name">
                              <span className="list-dot" style={{ background: goal.list.color }} />
                              {goal.list.name}
                            </span>
                            <small>
                              {goal.done}/{goal.total}
                            </small>
                          </span>
                          <span className="cc-goal-track">
                            <span style={{ width: `${percent}%` }} />
                          </span>
                          <small className="cc-goal-note">
                            {goal.doneToday > 0 ? `${goal.doneToday} completed ${evening.dayWord}` : `No completions ${evening.dayWord}`}
                          </small>
                        </Link>
                      </li>
                    );
                  })}
                </ul>
              ) : (
                <p className="cc-brief-none">No goal progress recorded yet.</p>
              )}
            </div>

            <div className="cc-brief-block cc-brief-wide">
              <h3>Unfinished &amp; next steps</h3>
              {evening.incomplete.length === 0 ? (
                <p className="cc-brief-none">No open tasks are due or overdue.</p>
              ) : (
                <ul className="cc-move-list">
                  {evening.suggestions.map((task) => (
                    <li key={task.id} className="cc-move-row">
                      <button type="button" className="cc-move-open" onClick={() => onOpenTask(task)}>
                        <span className="cc-move-title">{task.title}</span>
                        <small>
                          {task.dueDate && task.dueDate < todayKey()
                            ? `Overdue · ${relativeDay(task.dueDate)}`
                            : `Due ${evening.dayWord}${task.dueTime ? ` · ${formatTime(task.dueTime)}` : ""}`}
                        </small>
                      </button>
                      <div className="cc-move-actions">
                        <button
                          type="button"
                          className="cc-move-btn"
                          aria-label={`Move ${task.title} to tomorrow`}
                          onClick={() => onMoveTask(task, 1)}
                        >
                          Tomorrow
                        </button>
                        <button
                          type="button"
                          className="cc-move-btn"
                          aria-label={`Move ${task.title} to next week`}
                          onClick={() => onMoveTask(task, 7)}
                        >
                          Next week
                        </button>
                      </div>
                    </li>
                  ))}
                  {evening.incomplete
                    .filter((entry) => entry.reason === "daily")
                    .map((entry) => (
                      <li key={`daily-${entry.task.id}`} className="cc-move-row is-static">
                        <span className="cc-move-open">
                          <span className="cc-move-title">{entry.task.title}</span>
                          <small>Daily until due</small>
                        </span>
                      </li>
                    ))}
                </ul>
              )}
              {evening.overdueCount > 0 ? (
                <p className="cc-brief-note">
                  {evening.overdueCount} overdue task{evening.overdueCount === 1 ? "" : "s"} can be moved forward from this list.
                </p>
              ) : null}
            </div>
          </div>
        </div>
      ) : (
        <div className="cc-brief-body">
          <div className="cc-brief-lead">
            <span className="cc-brief-mark" aria-hidden="true">
              <Icon name="sparkle" size={15} />
            </span>
            <p>{morning.lead}</p>
          </div>

          <div className="cc-brief-blocks">
            <div className="cc-brief-block">
              <h3>Schedule</h3>
              {morning.schedule.length > 0 ? (
                <ul className="cc-brief-list">
                  {morning.schedule.slice(0, 5).map((item) => (
                    <li key={item.key}>
                      <button
                        type="button"
                        className="cc-brief-item cc-brief-btn"
                        data-cat={item.category}
                        onClick={() => onOpenItem(item)}
                      >
                        <span className="cc-brief-time">{briefingScheduleTime(item)}</span>
                        <span className="cc-brief-title">{item.title}</span>
                        <span className="cc-brief-cat" aria-label={CATEGORY_META[item.category].label}>
                          <Icon name={CATEGORY_META[item.category].icon} size={12} />
                        </span>
                      </button>
                    </li>
                  ))}
                  {morning.schedule.length > 5 ? (
                    <li className="cc-brief-more">+{morning.schedule.length - 5} more in the timeline</li>
                  ) : null}
                </ul>
              ) : (
                <p className="cc-brief-none">No timed activities {morning.dayWord}.</p>
              )}
            </div>

            <div className="cc-brief-block">
              <h3>Assignments &amp; deadlines</h3>
              {morning.deadlines.length > 0 ? (
                <ul className="cc-brief-list">
                  {morning.deadlines.slice(0, 4).map((item) => (
                    <li key={item.key}>
                      <button
                        type="button"
                        className="cc-brief-item cc-brief-btn"
                        onClick={() => openDeadline(item, onOpenTask, onOpenImportant)}
                      >
                        <span className="cc-brief-title">{item.title}</span>
                        <small>{item.meta}</small>
                      </button>
                    </li>
                  ))}
                  {morning.deadlines.length > 4 ? (
                    <li className="cc-brief-more">+{morning.deadlines.length - 4} more deadlines</li>
                  ) : null}
                </ul>
              ) : (
                <p className="cc-brief-none">Nothing due {morning.dayWord}.</p>
              )}
            </div>

            <div className="cc-brief-block">
              <h3>Top priorities</h3>
              {morning.priorities.length > 0 ? (
                <ol className="cc-priority-list">
                  {morning.priorities.map((item, index) => (
                    <li key={item.key}>
                      <button
                        type="button"
                        className="cc-priority-item"
                        onClick={() => openPriority(item, onOpenTask, onOpenImportant)}
                        disabled={!item.task && !item.important}
                      >
                        <span className="cc-priority-num">{index + 1}</span>
                        <span className="cc-priority-copy">
                          <strong>{item.title}</strong>
                          <small>{item.reason}</small>
                        </span>
                      </button>
                    </li>
                  ))}
                </ol>
              ) : (
                <p className="cc-brief-none">No pressing priorities.</p>
              )}
            </div>

            <div className="cc-brief-block">
              <h3>Habits to complete</h3>
              {morning.habits.length > 0 ? (
                <ul className="cc-brief-list">
                  {morning.habits.slice(0, 4).map((row) => (
                    <li key={row.habit.id} className={cx("cc-brief-item", row.done && "is-done")}>
                      <Icon name={row.done ? "checkCircle" : "clock"} size={13} />
                      <span>{row.habit.name}</span>
                      <small>{row.restDay ? "Rest day" : row.done ? "Done" : `${row.count}/${row.target}`}</small>
                    </li>
                  ))}
                  {morning.habits.length > 4 ? (
                    <li className="cc-brief-more">+{morning.habits.length - 4} more habits</li>
                  ) : null}
                </ul>
              ) : (
                <p className="cc-brief-none">No habits are scheduled.</p>
              )}
            </div>

            <div className="cc-brief-block">
              <h3>Carried over</h3>
              {morning.carriedOver.length > 0 ? (
                <ul className="cc-brief-list">
                  {morning.carriedOver.slice(0, 3).map((task) => (
                    <li key={task.id}>
                      <button
                        type="button"
                        className="cc-brief-item cc-brief-btn is-overdue"
                        onClick={() => onOpenTask(task)}
                      >
                        <Icon name="flag" size={13} />
                        <span className="cc-brief-title">{task.title}</span>
                        <small>Overdue</small>
                      </button>
                    </li>
                  ))}
                  {morning.carriedOver.length > 3 ? (
                    <li className="cc-brief-more">+{morning.carriedOver.length - 3} more carried over</li>
                  ) : null}
                </ul>
              ) : (
                <p className="cc-brief-none">Nothing carried over.</p>
              )}
            </div>
          </div>
        </div>
      )}
    </section>
  );
}
