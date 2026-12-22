import type { ReactNode } from "react";
import { Link } from "react-router-dom";
import type { Habit, Task } from "../../types";
import type { AllDayItem, TimelineItem } from "../../lib/commandCenter";
import { CATEGORY_META } from "../../lib/commandCenter";
import { formatTime, relativeDay } from "../../lib/date";
import { cx } from "../../lib/utils";
import { Icon } from "../Icon";

interface DailyTimelineProps {
  date: string;
  isToday: boolean;
  nowMinutes: number;
  items: TimelineItem[];
  allDay: AllDayItem[];
  onOpenItem: (item: TimelineItem) => void;
  onOpenAllDay: (item: AllDayItem) => void;
  onToggleTask: (task: Task) => void;
  onToggleHabit: (habit: Habit) => void;
}

function CheckButton({
  done,
  label,
  onClick,
}: {
  done: boolean;
  label: string;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      className={cx("td-check", done && "is-done")}
      aria-label={label}
      aria-pressed={done}
      onClick={(event) => {
        event.stopPropagation();
        onClick();
      }}
    >
      <span className="td-check-inner">
        <Icon name="check" size={13} />
      </span>
    </button>
  );
}

function TimelineRow({
  item,
  onOpen,
  onToggleTask,
  onToggleHabit,
}: {
  item: TimelineItem;
  onOpen: (item: TimelineItem) => void;
  onToggleTask: (task: Task) => void;
  onToggleHabit: (habit: Habit) => void;
}) {
  const meta = CATEGORY_META[item.category];
  const done = item.done === true;
  const showStatus =
    item.statusLabel &&
    item.status !== "upcoming" &&
    item.status !== "scheduled" &&
    (item.source === "habit" || item.source === "task" || item.source === "important" || item.status === "now" || item.status === "ended");
  return (
    <li
      className={cx("td-tl-row", done && "is-done", item.deadline && "is-deadline")}
      data-cat={item.category}
    >
      <div className="td-tl-time">
        <strong>{formatTime(item.start)}</strong>
        <span>{item.end ? formatTime(item.end) : item.deadline ? "due" : ""}</span>
      </div>
      <div className="td-tl-rail" aria-hidden="true">
        <span className="td-tl-dot">
          <Icon name={meta.icon} size={12} />
        </span>
      </div>
      <div className="td-tl-body">
        <button type="button" className="td-tl-open" onClick={() => onOpen(item)}>
          <span className="td-tl-title">{item.title}</span>
          <span className="td-tl-meta">
            <span className="td-cat-chip" data-cat={item.category}>
              {meta.label}
            </span>
            {showStatus ? (
              <span className={cx("td-tl-status", `is-${item.status}`)}>{item.statusLabel}</span>
            ) : null}
          </span>
        </button>
        {item.task ? (
          <CheckButton
            done={done}
            label={done ? `Reopen ${item.title}` : `Complete ${item.title}`}
            onClick={() => item.task && onToggleTask(item.task)}
          />
        ) : null}
        {item.habit ? (
          <CheckButton
            done={done}
            label={done ? `Reset ${item.title} for this day` : `Progress ${item.title}`}
            onClick={() => item.habit && onToggleHabit(item.habit)}
          />
        ) : null}
      </div>
    </li>
  );
}

export function DailyTimeline({
  date,
  isToday,
  nowMinutes,
  items,
  allDay,
  onOpenItem,
  onOpenAllDay,
  onToggleTask,
  onToggleHabit,
}: DailyTimelineProps) {
  const heading = isToday ? "Your schedule" : `${relativeDay(date)} schedule`;
  const nowLabel = formatTime(
    `${String(Math.floor(nowMinutes / 60)).padStart(2, "0")}:${String(nowMinutes % 60).padStart(2, "0")}`,
  );

  // The current-time marker sits between the last item that started and the next one.
  let markerIndex = -1;
  if (isToday && items.length > 0) {
    markerIndex = items.findIndex((item) => item.startMinutes > nowMinutes);
    if (markerIndex === -1) markerIndex = items.length;
  }

  const nowRow = (
    <li key="td-now" className="td-now" aria-label={`Current time ${nowLabel}`}>
      <span className="td-now-time">{nowLabel}</span>
      <span className="td-now-dot" aria-hidden="true" />
      <span className="td-now-line" aria-hidden="true">
        <em>Now</em>
      </span>
    </li>
  );

  const rows: ReactNode[] = [];
  items.forEach((item, index) => {
    if (index === markerIndex) rows.push(nowRow);
    rows.push(
      <TimelineRow
        key={item.key}
        item={item}
        onOpen={onOpenItem}
        onToggleTask={onToggleTask}
        onToggleHabit={onToggleHabit}
      />,
    );
  });
  if (markerIndex === items.length && items.length > 0) rows.push(nowRow);

  return (
    <section className="td-section td-schedule" aria-label={heading}>
      <header className="td-section-head">
        <h2>{heading}</h2>
        <Link to="/calendar" className="td-link">
          Calendar
        </Link>
      </header>

      {allDay.length > 0 ? (
        <div className="td-allday" role="list" aria-label="All day items">
          {allDay.map((item) => {
            const meta = CATEGORY_META[item.category];
            return (
              <button
                key={item.key}
                type="button"
                role="listitem"
                className="td-allday-chip"
                data-cat={item.category}
                onClick={() => onOpenAllDay(item)}
              >
                <span className="td-allday-label">
                  <Icon name={meta.icon} size={11} /> All day
                </span>
                <span>{item.title}</span>
              </button>
            );
          })}
        </div>
      ) : null}

      {items.length === 0 ? (
        <div className="td-empty">
          <Icon name="clock" size={17} />
          <p>
            <strong>Nothing scheduled</strong>
            <span>Timed events, habits, and tasks with a due time appear here.</span>
          </p>
        </div>
      ) : (
        <ol className="td-rail">{rows}</ol>
      )}
    </section>
  );
}
