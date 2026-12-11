import { useState } from "react";
import { Link } from "react-router-dom";
import { useCalendar } from "../../calendar/CalendarContext";
import type { ExternalEvent } from "../../calendar/types";
import { addDays, todayKey } from "../../lib/date";
import { Icon } from "../Icon";
import { EventItem } from "./EventItem";
import { EventDialog } from "./EventDialog";

export function TodayEvents() {
  const { eventsOnDate, convertEventToTask, isEventConverted } = useCalendar();
  const [detail, setDetail] = useState<ExternalEvent | null>(null);
  const today = todayKey();
  const events = eventsOnDate(today);
  if (events.length === 0) return null;
  const shown = events.slice(0, 3);

  return (
    <section className="today-events" aria-label="Today's calendar events">
      <header className="today-events-head">
        <span className="today-events-icon">
          <Icon name="calendar" size={16} />
        </span>
        <div>
          <p className="aside-eyebrow">Your calendar</p>
          <h2>Today's events</h2>
        </div>
        <Link to="/calendar" className="today-events-link">
          Open <Icon name="chevronRight" size={13} />
        </Link>
      </header>
      <div className="event-stack">
        {shown.map((event) => (
          <EventItem
            key={event.id}
            event={event}
            compact
            onOpen={setDetail}
            onConvert={convertEventToTask}
            converted={isEventConverted(event.id)}
          />
        ))}
      </div>
      {events.length > shown.length ? (
        <Link to="/calendar" className="today-events-more">
          {events.length - shown.length} more event{events.length - shown.length === 1 ? "" : "s"}
        </Link>
      ) : null}
      {detail ? <EventDialog event={detail} onClose={() => setDetail(null)} /> : null}
    </section>
  );
}

export function UpcomingEvents() {
  const { upcomingEvents, convertEventToTask, isEventConverted } = useCalendar();
  const [detail, setDetail] = useState<ExternalEvent | null>(null);
  const tomorrow = addDays(todayKey(), 1);
  const events = upcomingEvents(45, 20).filter((event) => event.endDate >= tomorrow).slice(0, 6);
  if (events.length === 0) return null;

  return (
    <section className="upcoming-events" aria-label="Upcoming calendar events">
      <header className="upcoming-events-head">
        <div>
          <p className="aside-eyebrow">Next 45 days</p>
          <h2>From your calendars</h2>
        </div>
        <Link to="/calendar" className="today-events-link">
          Calendar <Icon name="chevronRight" size={13} />
        </Link>
      </header>
      <div className="event-stack">
        {events.map((event) => (
          <EventItem
            key={event.id}
            event={event}
            showDate
            onOpen={setDetail}
            onConvert={convertEventToTask}
            converted={isEventConverted(event.id)}
          />
        ))}
      </div>
      {detail ? <EventDialog event={detail} onClose={() => setDetail(null)} /> : null}
    </section>
  );
}
