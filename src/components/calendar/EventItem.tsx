import type { ExternalEvent } from "../../calendar/types";
import { formatDate, formatTime } from "../../lib/date";
import { Icon } from "../Icon";
import { cx } from "../../lib/utils";

export function eventTimeLabel(event: ExternalEvent): string {
  if (event.allDay) return "All day";
  if (!event.startTime) return "";
  const start = formatTime(event.startTime);
  if (!event.endTime || event.endTime === event.startTime) return start;
  return `${start} – ${formatTime(event.endTime)}`;
}

interface EventItemProps {
  event: ExternalEvent;
  compact?: boolean;
  showDate?: boolean;
  showNotes?: boolean;
  onOpen?: (event: ExternalEvent) => void;
  onConvert?: (event: ExternalEvent) => void;
  converted?: boolean;
}

export function EventItem({
  event,
  compact,
  showDate,
  showNotes,
  onOpen,
  onConvert,
  converted,
}: EventItemProps) {
  const openLabel = event.url ? `Open ${event.title}` : `View ${event.title}`;
  return (
    <article
      className={cx(
        "event-item",
        compact && "is-compact",
        event.isCanvas && "is-canvas",
        onOpen && "is-clickable",
      )}
      style={event.color ? ({ "--event-color": event.color } as React.CSSProperties) : undefined}
    >
      <span className="event-icon" aria-hidden="true">
        <Icon name="calendar" size={15} />
      </span>
      <div className="event-body">
        <div className="event-title-line">
          {onOpen ? (
            <button type="button" className="event-title-btn" onClick={() => onOpen(event)}>
              {event.title}
            </button>
          ) : (
            <span className="event-title-text">{event.title}</span>
          )}
          {event.isCanvas ? <span className="event-canvas-badge">Canvas</span> : null}
        </div>
        <p className="event-meta">
          {showDate ? <span>{formatDate(event.startDate)}</span> : null}
          <span className={cx("event-time", event.allDay && "is-all-day")}>{eventTimeLabel(event)}</span>
          <span className="event-calendar-name">{event.calendarName}</span>
          {event.location ? <span className="event-location">{event.location}</span> : null}
        </p>
        {showNotes && event.notes ? <p className="event-note">{event.notes}</p> : null}
      </div>
      <div className="event-actions">
        {onConvert ? (
          <button
            type="button"
            className={cx("event-action-btn", converted && "is-converted")}
            onClick={() => onConvert(event)}
            disabled={converted}
            aria-label={
              converted
                ? "Already added to tasks"
                : `Add ${event.title} as ${event.isCanvas ? "an assignment" : "a task"}`
            }
            title={converted ? "Already added to tasks" : event.isCanvas ? "Add as assignment" : "Add as task"}
          >
            <Icon name={converted ? "check" : "plus"} size={15} />
          </button>
        ) : null}
        {event.url ? (
          <a
            className="event-action-btn"
            href={event.url}
            target="_blank"
            rel="noreferrer"
            aria-label={openLabel}
            title={openLabel}
          >
            <Icon name="external" size={14} />
          </a>
        ) : null}
      </div>
    </article>
  );
}
