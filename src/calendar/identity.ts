import type { TaskSource } from "../types";
import type { EventTaskLink, ExternalEvent } from "./types";

/** Compare titles for legacy links only. New links use stable event ids. */
export function normalizeEventTitle(value: string): string {
  return value.trim().toLowerCase().replace(/\s+/g, " ");
}

/** Exact title, date and time. This is not a broad title-only match. */
export function eventMatchKey(event: ExternalEvent): string {
  return `${normalizeEventTitle(event.title)}|${event.startDate}|${event.allDay ? "" : event.startTime ?? ""}`;
}

/** Exact title and date, used only by links saved before match keys existed. */
export function eventDaySignature(event: ExternalEvent): string {
  return `${normalizeEventTitle(event.title)}|${event.startDate}`;
}

/**
 * A calendar id plus a provider series id names one external series. A recurring
 * event also needs its occurrence. A single event uses the series key, so a
 * changed display id does not create a second Done! item.
 */
export function calendarIdentity(
  calendarId: string | undefined,
  seriesId: string | undefined,
  recurring: boolean | undefined,
  occurrenceId?: string | null,
): string | null {
  if (!calendarId || !seriesId) return null;
  if (recurring) {
    if (!occurrenceId) return null;
    return `instance:${calendarId}:${seriesId}:${occurrenceId}`;
  }
  return `series:${calendarId}:${seriesId}`;
}

export function eventIdentityKey(event: ExternalEvent): string | null {
  return calendarIdentity(
    event.calendarId,
    event.seriesId,
    event.recurring,
    event.occurrenceId,
  );
}

export function sourceIdentityKey(source: TaskSource | undefined): string | null {
  if (!source) return null;
  return calendarIdentity(
    source.calendarId,
    source.seriesId,
    source.recurring,
    source.occurrenceId,
  );
}

export function linkIdentityKey(link: EventTaskLink): string | null {
  return calendarIdentity(link.calendarId, link.seriesId, link.recurring, link.occurrenceId);
}

/** Keys saved when the user deletes an imported task or dismisses an event. */
export function dismissalKeys(event: ExternalEvent): string[] {
  const keys = new Set<string>([`id:${event.id}`]);
  const identity = eventIdentityKey(event);
  if (identity) keys.add(identity);
  else {
    // Older stored events have no stable series or occurrence fields. Keep a
    // calendar-scoped exact key, never a title-only key across calendars.
    keys.add(`match:${event.calendarId}:${eventMatchKey(event)}`);
  }
  return [...keys];
}

/** Dismissal keys when the original event is no longer in the latest sync. */
export function dismissalKeysForLink(eventId: string, link: EventTaskLink): string[] {
  const keys = new Set<string>([`id:${eventId}`]);
  const identity = linkIdentityKey(link);
  if (identity) keys.add(identity);
  else if (link.calendarId && link.matchKey) keys.add(`match:${link.calendarId}:${link.matchKey}`);
  else if (link.signature) keys.add(`sig:${link.signature}`);
  return [...keys];
}

export function isEventDismissed(
  event: ExternalEvent,
  dismissed: ReadonlySet<string>,
): boolean {
  if (dismissed.has(event.id)) return true;
  for (const key of dismissalKeys(event)) {
    if (dismissed.has(key)) return true;
  }
  // Keys from versions before stable identities. These are read, but new
  // dismissals never write a broad title-and-date key.
  return dismissed.has(`sig:${eventDaySignature(event)}`);
}
