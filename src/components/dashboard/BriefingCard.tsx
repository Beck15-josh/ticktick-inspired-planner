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
import { briefingScheduleTime } from "../../lib/commandCenter";
import { formatTime, minutesToLabel, relativeDay, todayKey } from "../../lib/date";
import { cx } from "../../lib/utils";
import { Icon } from "../Icon";

type BriefingMode = "morning" | "evening";

interface BriefingCardProps {
  isToday: boolean;
  morning: MorningBriefing;
  evening: EveningDebrief | null;
  /** The next timed item that is not done, from the day timeline. */
  next: TimelineItem | null;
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
  next,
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
  const [expanded, setExpanded] = useState(false);

  useEffect(() => {
    setMode(preferred);
    setExpanded(false);
    // The preferred mode depends on the selected date and time of day only.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [preferred]);

  const showEvening = mode === "evening" && evening !== null;

  return (
    <section className="td-section td-briefing" aria-label="Daily briefing">
      <header className="td-section-head">
        <div className="td-brief-title">
          <span className="td-brief-icon" aria-hidden="true">
            <Icon name={showEvening ? "moon" : "sunrise"} size={15} />
          </span>
          <h2>Daily briefing</h2>
        </div>
        <div className="td-seg" role="tablist" aria-label="Briefing mode">
          <button
            type="button"
            role="tab"
            aria-selected={!showEvening}
            className={cx(!showEvening && "is-active")}
            onClick={() => {
              setMode("morning");
              setExpanded(false);
            }}
          >
            Morning
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={showEvening}
            className={cx(showEvening && "is-active")}
            disabled={!evening}
            onClick={() => {
              setMode("evening");
              setExpanded(false);
            }}
          >
            Evening
          </button>
        </div>
      </header>

      {showEvening && evening ? (
        <div className="td-brief-body">
          <div className="td-assess" data-tone={evening.assessment.tone}>
            <span className="td-assess-label">{evening.assessment.label}</span>
            <p>{evening.assessment.text}</p>
          </div>

          <div className="td-brief-stats" role="group" aria-label="Day results">
            <div className="td-brief-stat">
              <strong>{evening.completedTitles.length}</strong>
              <span>Completed</span>
            </div>
            <div className="td-brief-stat">
              <strong>{evening.incomplete.length}</strong>
              <span>Unfinished</span>
            </div>
            <div className="td-brief-stat">
              <strong>{evening.habitLabel}</strong>
              <span>Habits</span>
            </div>
            <div className="td-brief-stat">
              <strong>{minutesToLabel(evening.focusMinutes)}</strong>
              <span>Focus</span>
            </div>
          </div>

          {!expanded ? (
            <ul className="td-brief-quick">
              {evening.incomplete.length > 0 ? (
                evening.incomplete.slice(0, 3).map((entry) => (
                  <li key={entry.task.id}>
                    <button
                      type="button"
                      className="td-brief-row"
                      onClick={() => onOpenTask(entry.task)}
                    >
                      <span className="td-brief-row-title">{entry.task.title}</span>
                      <small className={cx(entry.reason === "overdue" && "is-overdue")}>
                        {entry.reason === "overdue"
                          ? `Overdue · ${relativeDay(entry.task.dueDate)}`
                          : entry.reason === "daily"
                            ? "Daily until due"
                            : `Due ${evening.dayWord}${entry.task.dueTime ? ` · ${formatTime(entry.task.dueTime)}` : ""}`}
                      </small>
                    </button>
                  </li>
                ))
              ) : (
                <li className="td-brief-none">No open tasks left.</li>
              )}
              {evening.incomplete.length > 3 ? (
                <li className="td-brief-more">+{evening.incomplete.length - 3} more unfinished</li>
              ) : null}
            </ul>
          ) : null}

          {expanded ? (
            <div className="td-brief-details">
              <div className="td-brief-stat-line">
                <span>Due met</span>
                <strong>{evening.dueTotal > 0 ? `${evening.dueDone}/${evening.dueTotal}` : "None"}</strong>
              </div>

              <div className="td-brief-block">
                <h3>Completed</h3>
                {evening.completedTitles.length > 0 ? (
                  <ul className="td-brief-list">
                    {evening.completedTitles.slice(0, 5).map((title, index) => (
                      <li key={`${title}-${index}`} className="td-brief-item is-done">
                        <Icon name="check" size={13} />
                        <span>{title}</span>
                      </li>
                    ))}
                    {evening.completedTitles.length > 5 ? (
                      <li className="td-brief-more">+{evening.completedTitles.length - 5} more completed</li>
                    ) : null}
                  </ul>
                ) : (
                  <p className="td-brief-none">No tasks were completed {evening.dayWord}.</p>
                )}
              </div>

              <div className="td-brief-block">
                <h3>Habits completed</h3>
                {evening.habitsDone.length > 0 ? (
                  <ul className="td-brief-list">
                    {evening.habitsDone.slice(0, 5).map((habit) => (
                      <li key={habit.name} className={cx("td-brief-item", habit.done && "is-done")}>
                        <Icon name={habit.done ? "checkCircle" : "clock"} size={13} />
                        <span>{habit.name}</span>
                        <small>{habit.done ? "Done" : `${habit.count}/${habit.target}`}</small>
                      </li>
                    ))}
                    {evening.habitsDone.length > 5 ? (
                      <li className="td-brief-more">+{evening.habitsDone.length - 5} more habits</li>
                    ) : null}
                  </ul>
                ) : (
                  <p className="td-brief-none">No habits are scheduled for {evening.dayWord}.</p>
                )}
              </div>

              <div className="td-brief-block">
                <h3>Goals &amp; progress</h3>
                {evening.goals.length > 0 ? (
                  <ul className="td-brief-goals">
                    {evening.goals.slice(0, 4).map((goal) => {
                      const percent = goal.total ? Math.round((goal.done / goal.total) * 100) : 0;
                      return (
                        <li key={goal.list.id}>
                          <Link to={`/lists/${goal.list.id}`} className="td-goal-row">
                            <span className="td-goal-line">
                              <span className="td-goal-name">
                                <span className="list-dot" style={{ background: goal.list.color }} />
                                {goal.list.name}
                              </span>
                              <small>
                                {goal.done}/{goal.total}
                              </small>
                            </span>
                            <span className="td-goal-track">
                              <span style={{ width: `${percent}%` }} />
                            </span>
                            <small className="td-goal-note">
                              {goal.doneToday > 0
                                ? `${goal.doneToday} completed ${evening.dayWord}`
                                : `No completions ${evening.dayWord}`}
                            </small>
                          </Link>
                        </li>
                      );
                    })}
                  </ul>
                ) : (
                  <p className="td-brief-none">No goal progress recorded yet.</p>
                )}
              </div>

              <div className="td-brief-block">
                <h3>Unfinished &amp; next steps</h3>
                {evening.incomplete.length === 0 ? (
                  <p className="td-brief-none">No open tasks are due or overdue.</p>
                ) : (
                  <ul className="td-move-list">
                    {evening.suggestions.map((task) => (
                      <li key={task.id} className="td-move-row">
                        <button type="button" className="td-move-open" onClick={() => onOpenTask(task)}>
                          <span className="td-move-title">{task.title}</span>
                          <small>
                            {task.dueDate && task.dueDate < todayKey()
                              ? `Overdue · ${relativeDay(task.dueDate)}`
                              : `Due ${evening.dayWord}${task.dueTime ? ` · ${formatTime(task.dueTime)}` : ""}`}
                          </small>
                        </button>
                        <div className="td-move-actions">
                          <button
                            type="button"
                            className="td-move-btn"
                            aria-label={`Move ${task.title} to tomorrow`}
                            onClick={() => onMoveTask(task, 1)}
                          >
                            Tomorrow
                          </button>
                          <button
                            type="button"
                            className="td-move-btn"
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
                        <li key={`daily-${entry.task.id}`} className="td-move-row is-static">
                          <span className="td-move-open">
                            <span className="td-move-title">{entry.task.title}</span>
                            <small>Daily until due</small>
                          </span>
                        </li>
                      ))}
                  </ul>
                )}
                {evening.overdueCount > 0 ? (
                  <p className="td-brief-note">
                    {evening.overdueCount} overdue task{evening.overdueCount === 1 ? "" : "s"} can be moved forward from this list.
                  </p>
                ) : null}
              </div>
            </div>
          ) : null}
        </div>
      ) : (
        <div className="td-brief-body">
          {!expanded ? (
            <>
              <div className="td-brief-next">
                <span className="td-brief-label">Next activity</span>
                {next ? (
                  <button type="button" className="td-brief-next-btn" onClick={() => onOpenItem(next)}>
                    <span className="td-brief-next-time">
                      {briefingScheduleTime(next)}
                      {next.deadline ? " due" : ""}
                    </span>
                    <strong>{next.title}</strong>
                    <Icon name="chevronRight" size={14} />
                  </button>
                ) : (
                  <p className="td-brief-none">No more activities {morning.dayWord}.</p>
                )}
              </div>

              <div className="td-brief-block">
                <h3>Top priorities</h3>
                {morning.priorities.length > 0 ? (
                  <ol className="td-priority-list">
                    {morning.priorities.slice(0, 3).map((item, index) => (
                      <li key={item.key}>
                        <button
                          type="button"
                          className="td-priority-item"
                          onClick={() => openPriority(item, onOpenTask, onOpenImportant)}
                          disabled={!item.task && !item.important}
                        >
                          <span className="td-priority-num">{index + 1}</span>
                          <span className="td-priority-copy">
                            <strong>{item.title}</strong>
                            <small>{item.reason}</small>
                          </span>
                        </button>
                      </li>
                    ))}
                  </ol>
                ) : (
                  <p className="td-brief-none">No pressing priorities.</p>
                )}
              </div>

              <div className="td-brief-block">
                <h3>Important deadlines</h3>
                {morning.deadlines.length > 0 ? (
                  <ul className="td-brief-list">
                    {morning.deadlines.slice(0, 3).map((item) => (
                      <li key={item.key}>
                        <button
                          type="button"
                          className="td-brief-item td-brief-btn"
                          onClick={() => openDeadline(item, onOpenTask, onOpenImportant)}
                        >
                          <span className="td-brief-row-title">{item.title}</span>
                          <small>{item.meta}</small>
                        </button>
                      </li>
                    ))}
                    {morning.deadlines.length > 3 ? (
                      <li className="td-brief-more">+{morning.deadlines.length - 3} more deadlines</li>
                    ) : null}
                  </ul>
                ) : (
                  <p className="td-brief-none">Nothing due {morning.dayWord}.</p>
                )}
              </div>
            </>
          ) : (
            <div className="td-brief-details">
              <div className="td-brief-block">
                <h3>Schedule</h3>
                {morning.schedule.length > 0 ? (
                  <ul className="td-brief-list">
                    {morning.schedule.slice(0, 5).map((item) => (
                      <li key={item.key}>
                        <button
                          type="button"
                          className="td-brief-item td-brief-btn"
                          data-cat={item.category}
                          onClick={() => onOpenItem(item)}
                        >
                          <span className="td-brief-time">{briefingScheduleTime(item)}</span>
                          <span className="td-brief-row-title">{item.title}</span>
                        </button>
                      </li>
                    ))}
                    {morning.schedule.length > 5 ? (
                      <li className="td-brief-more">+{morning.schedule.length - 5} more in the schedule</li>
                    ) : null}
                  </ul>
                ) : (
                  <p className="td-brief-none">No timed activities {morning.dayWord}.</p>
                )}
              </div>

              <div className="td-brief-block">
                <h3>Assignments &amp; deadlines</h3>
                {morning.deadlines.length > 0 ? (
                  <ul className="td-brief-list">
                    {morning.deadlines.map((item) => (
                      <li key={item.key}>
                        <button
                          type="button"
                          className="td-brief-item td-brief-btn"
                          onClick={() => openDeadline(item, onOpenTask, onOpenImportant)}
                        >
                          <span className="td-brief-row-title">{item.title}</span>
                          <small>{item.meta}</small>
                        </button>
                      </li>
                    ))}
                  </ul>
                ) : (
                  <p className="td-brief-none">Nothing due {morning.dayWord}.</p>
                )}
              </div>

              <div className="td-brief-block">
                <h3>Top priorities</h3>
                {morning.priorities.length > 0 ? (
                  <ol className="td-priority-list">
                    {morning.priorities.map((item, index) => (
                      <li key={item.key}>
                        <button
                          type="button"
                          className="td-priority-item"
                          onClick={() => openPriority(item, onOpenTask, onOpenImportant)}
                          disabled={!item.task && !item.important}
                        >
                          <span className="td-priority-num">{index + 1}</span>
                          <span className="td-priority-copy">
                            <strong>{item.title}</strong>
                            <small>{item.reason}</small>
                          </span>
                        </button>
                      </li>
                    ))}
                  </ol>
                ) : (
                  <p className="td-brief-none">No pressing priorities.</p>
                )}
              </div>

              <div className="td-brief-block">
                <h3>Habits to complete</h3>
                {morning.habits.length > 0 ? (
                  <ul className="td-brief-list">
                    {morning.habits.map((row) => (
                      <li key={row.habit.id} className={cx("td-brief-item", row.done && "is-done")}>
                        <Icon name={row.done ? "checkCircle" : "clock"} size={13} />
                        <span>{row.habit.name}</span>
                        <small>{row.restDay ? "Rest day" : row.done ? "Done" : `${row.count}/${row.target}`}</small>
                      </li>
                    ))}
                  </ul>
                ) : (
                  <p className="td-brief-none">No habits are scheduled.</p>
                )}
              </div>

              <div className="td-brief-block">
                <h3>Carried over</h3>
                {morning.carriedOver.length > 0 ? (
                  <ul className="td-brief-list">
                    {morning.carriedOver.map((task) => (
                      <li key={task.id}>
                        <button
                          type="button"
                          className="td-brief-item td-brief-btn is-overdue"
                          onClick={() => onOpenTask(task)}
                        >
                          <Icon name="flag" size={13} />
                          <span className="td-brief-row-title">{task.title}</span>
                          <small>Overdue</small>
                        </button>
                      </li>
                    ))}
                  </ul>
                ) : (
                  <p className="td-brief-none">Nothing carried over.</p>
                )}
              </div>
            </div>
          )}
        </div>
      )}

      <button
        type="button"
        className="td-brief-toggle"
        aria-expanded={expanded}
        onClick={() => setExpanded((value) => !value)}
      >
        <span>{expanded ? "Show less" : showEvening ? "Full debrief" : "Full briefing"}</span>
        <Icon name="chevronDown" size={15} className={cx("td-brief-chevron", expanded && "is-open")} />
      </button>
    </section>
  );
}
