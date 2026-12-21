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
      className={cx("cc-check", done && "is-done")}
      aria-label={label}
      aria-pressed={done}
      onClick={(event) => {
        event.stopPropagation();
        onClick();
      }}
    >
      <span className="cc-check-inner">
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
  return (
    <li className={cx("cc-tl-row", done && "is-done", `is-${item.status}`)} data-cat={item.category}>
      <div className="cc-tl-time">
        <strong>{formatTime(item.start)}</strong>
        <span>{item.end ? formatTime(item.end) : item.deadline ? "due" : ""}</span>
      </div>
      <div className="cc-tl-rail" aria-hidden="true">
        <span className="cc-tl-dot">
          <Icon name={meta.icon} size={13} />
        </span>
      </div>
      <div className="cc-tl-body">
        <button type="button" className="cc-tl-open" onClick={() => onOpen(item)}>
          <span className="cc-tl-title">{item.title}</span>
          <span className="cc-tl-meta">
            <span className="cc-cat-chip" data-cat={item.category}>
              {meta.label}
            </span>
            {item.deadline && !done ? <span className="cc-tl-flag">Deadline</span> : null}
            {item.statusLabel ? (
              <span className={cx("cc-tl-status", `is-${item.status}`)}>{item.statusLabel}</span>
            ) : null}
            {item.meta && item.meta !== meta.label ? <span className="cc-tl-sub">{item.meta}</span> : null}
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
            label={
              done
                ? `Reset ${item.title} for this day`
                : `Progress ${item.title}`
            }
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
  const heading = isToday ? "Today's timeline" : `${relativeDay(date)} timeline`;
  const nowLabel = formatTime(
    `${String(Math.floor(nowMinutes / 60)).padStart(2, "0")}:${String(nowMinutes % 60).padStart(2, "0")}`,
  );

  // The current-time marker sits between the last item that started and the next one.
  let markerIndex = -1;
  if (isToday && items.length > 0) {
    markerIndex = items.findIndex((item) => item.startMinutes > nowMinutes);
    if (markerIndex === -1) markerIndex = items.length;
  }

  const rows: ReactNode[] = [];
  items.forEach((item, index) => {
    if (index === markerIndex) {
      rows.push(
        <li key="cc-now" className="cc-now" aria-label={`Current time ${nowLabel}`}>
          <span className="cc-now-time">{nowLabel}</span>
          <span className="cc-now-dot" aria-hidden="true" />
          <span className="cc-now-line" aria-hidden="true">
            <em>Now</em>
          </span>
        </li>,
      );
    }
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
  if (markerIndex === items.length && items.length > 0) {
    rows.push(
      <li key="cc-now" className="cc-now" aria-label={`Current time ${nowLabel}`}>
        <span className="cc-now-time">{nowLabel}</span>
        <span className="cc-now-dot" aria-hidden="true" />
        <span className="cc-now-line" aria-hidden="true">
          <em>Now</em>
        </span>
      </li>,
    );
  }

  return (
    <section className="cc-card cc-timeline" aria-label={heading}>
      <header className="cc-card-head">
        <div className="cc-card-head-main">
          <h2>{heading}</h2>
          <span className="cc-card-sub">
            {items.length > 0 ? `${items.length} timed` : "Chronological schedule"}
            {allDay.length > 0 ? ` · ${allDay.length} all day` : ""}
          </span>
        </div>
        <Link to="/calendar" className="cc-textbtn">
          Calendar
        </Link>
      </header>

      {allDay.length > 0 ? (
        <div className="cc-allday" role="list" aria-label="All day and anytime items">
          {allDay.map((item) => {
            const meta = CATEGORY_META[item.category];
            return (
              <button
                key={item.key}
                type="button"
                role="listitem"
                className="cc-allday-chip"
                data-cat={item.category}
                onClick={() => onOpenAllDay(item)}
              >
                <span className="cc-allday-label">
                  <Icon name={meta.icon} size={12} /> All day
                </span>
                <span>{item.title}</span>
              </button>
            );
          })}
        </div>
      ) : null}

      {items.length === 0 ? (
        <div className="cc-empty">
          <span className="cc-empty-icon">
            <Icon name="clock" size={18} />
          </span>
          <p>
            <strong>No timed activities for this day.</strong>
            <span>Calendar events with a time, timed habits, and tasks with a due time appear here.</span>
          </p>
        </div>
      ) : (
        <ol className="cc-rail">{rows}</ol>
      )}
    </section>
  );
}
