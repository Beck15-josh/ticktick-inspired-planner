import type { Task } from "../../types";
import { formatTime, relativeDay, todayKey } from "../../lib/date";
import { isOverdue, repeatLabel } from "../../lib/recurrence";
import { cx } from "../../lib/utils";
import { Icon } from "../Icon";

interface TaskMetaProps {
  task: Task;
  showList?: boolean;
  showPriority?: boolean;
  hideDate?: boolean;
  listName?: string;
  listColor?: string;
  compact?: boolean;
}

export function TaskMeta({ task, showList, showPriority = true, hideDate, listName, listColor, compact }: TaskMetaProps) {
  const overdue = isOverdue(task);
  const isToday = task.dueDate === todayKey();
  const late = task.status !== "done" && !!task.dueDate && task.dueDate < todayKey();

  return (
    <div className="task-meta">
      {task.dueDate && !hideDate ? (
        <span className={cx("meta-chip", overdue && "is-overdue", isToday && !overdue && "is-today")}>
          <Icon name="calendar" size={12} />
          {relativeDay(task.dueDate)}
          {task.dueTime ? <span className="meta-time">· {formatTime(task.dueTime)}</span> : null}
        </span>
      ) : null}
      {late ? <span className="meta-chip is-overdue">Overdue</span> : null}
      {showPriority && task.priority === "high" && task.status !== "done" ? (
        <span className="meta-chip prio-high-chip">High</span>
      ) : null}
      {task.important ? (
        <span className="meta-chip is-important" title="Important">
          <Icon name="star" size={12} />
          {!compact ? "Important" : null}
        </span>
      ) : null}
      {task.liked ? (
        <span className="meta-chip is-liked" title="Liked">
          <Icon name="heart" size={12} />
          {!compact ? "Liked" : null}
        </span>
      ) : null}
      {task.notes.trim() ? (
        <span
          className="meta-icon meta-note-icon"
          title={task.kind === "assignment" ? "Has instructions" : "Has description"}
          aria-label={task.kind === "assignment" ? "Has instructions" : "Has description"}
          role="img"
        >
          <Icon name="edit" size={12} />
        </span>
      ) : null}
      {showList && listName ? (
        <span className="meta-chip">
          <span className="list-dot" style={{ background: listColor }} />
          {listName}
        </span>
      ) : null}
      {task.kind === "assignment" ? (
        <span className="meta-chip is-assignment">
          <Icon name="book" size={12} />
          Assignment
        </span>
      ) : null}
      {task.source ? (
        <span className="meta-chip is-source" title={`Imported from ${task.source.calendarName ?? task.source.type}`}>
          <Icon name={task.source.type === "canvas" ? "book" : "calendar"} size={12} />
          {task.source.type === "canvas" ? "Canvas" : task.source.type === "google" ? "Google Calendar" : "Calendar"}
        </span>
      ) : null}
      {task.repeat ? (
        <span className="meta-chip" title={repeatLabel(task.repeat)}>
          <Icon name="repeat" size={12} />
          {!compact ? repeatLabel(task.repeat) : null}
        </span>
      ) : null}
      {task.showDailyUntilDue && task.dueDate ? (
        <span className="meta-chip is-daily" title="Shows in Today and Calendar every day until its due date">
          <Icon name="sun" size={12} />
          {!compact ? "Daily until due" : null}
        </span>
      ) : null}
      {task.reminder !== null ? (
        <span className="meta-icon" title="Reminder set">
          <Icon name="bell" size={12} />
        </span>
      ) : null}
    </div>
  );
}
