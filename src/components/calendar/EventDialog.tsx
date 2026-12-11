import { useEffect, useRef, useState } from "react";
import type { ExternalEvent } from "../../calendar/types";
import { useCalendar } from "../../calendar/CalendarContext";
import { formatDate, formatLongDate } from "../../lib/date";
import { Modal } from "../Modal";
import { Icon } from "../Icon";
import { eventTimeLabel } from "./EventItem";

/** Calendar descriptions can carry simple HTML. Show the words, not the tags. */
function plainNotes(value?: string): string {
  if (!value) return "";
  const spaced = value
    .replace(/<\s*br\s*\/?>/gi, "\n")
    .replace(/<\/(p|div|li|tr|h[1-6])\s*>/gi, "\n")
    .replace(/<[^>]*>/g, "");
  const area = document.createElement("textarea");
  area.innerHTML = spaced;
  return area.value.replace(/\n{3,}/g, "\n\n").trim();
}

export function EventDialog({ event, onClose }: { event: ExternalEvent; onClose: () => void }) {
  const { convertEventToTask, isEventConverted, eventsOnDate } = useCalendar();
  const [closing, setClosing] = useState(false);
  const closeTimer = useRef<number | null>(null);
  const converted = isEventConverted(event.id);
  const endDifferent = event.endDate !== event.startDate;
  const sameDayOccurrences = eventsOnDate(event.startDate);

  useEffect(
    () => () => {
      if (closeTimer.current !== null) window.clearTimeout(closeTimer.current);
    },
    [],
  );

  const close = () => {
    if (closeTimer.current !== null) return;
    setClosing(true);
    closeTimer.current = window.setTimeout(() => {
      closeTimer.current = null;
      onClose();
    }, 170);
  };

  return (
    <Modal
      open
      onClose={close}
      closing={closing}
      title={event.title}
      eyebrow={event.calendarName}
      size="sm"
      footer={
        <>
          <button type="button" className="btn btn-ghost" onClick={close}>
            Close
          </button>
          <div className="foot-actions">
            {event.url ? (
              <a className="btn btn-ghost" href={event.url} target="_blank" rel="noreferrer">
                <Icon name="external" size={14} /> Open
              </a>
            ) : null}
            <button
              type="button"
              className="btn btn-primary"
              onClick={() => {
                if (!converted) convertEventToTask(event);
              }}
              disabled={converted}
            >
              <Icon name={converted ? "check" : "plus"} size={14} />
              {converted ? "Added to tasks" : "Add as task"}
            </button>
          </div>
        </>
      }
    >
      <div className="event-detail">
        <div className="event-detail-row">
          <Icon name="calendar" size={16} />
          <div>
            <strong>{formatLongDate(event.startDate)}</strong>
            <span>
              {eventTimeLabel(event)}
              {endDifferent ? ` · ends ${formatDate(event.endDate)}` : ""}
            </span>
          </div>
        </div>
        <div className="event-detail-row">
          <Icon name="folder" size={16} />
          <div>
            <strong>{event.calendarName}</strong>
            <span>Imported from {event.source === "google" ? "Google Calendar" : "an .ics file"}. Read only in Tempo.</span>
          </div>
        </div>
        {event.location ? (
          <div className="event-detail-row">
            <Icon name="home" size={16} />
            <div>
              <span>Location</span>
              <strong>{event.location}</strong>
            </div>
          </div>
        ) : null}
        <div className="event-detail-notes">
          <p className="field-label">Description</p>
          <p>{plainNotes(event.notes) || "No description for this event."}</p>
        </div>
        {event.isCanvas ? (
          <div className="event-detail-canvas">
            <span className="event-canvas-badge">Canvas</span>
            <p>This assignment comes from Canvas. Tempo adds it to your task list on its due date.</p>
          </div>
        ) : null}
        {sameDayOccurrences.length > 1 ? (
          <p className="event-detail-foot">
            {sameDayOccurrences.length} events are on this day. The calendar shows them together.
          </p>
        ) : null}
      </div>
    </Modal>
  );
}
