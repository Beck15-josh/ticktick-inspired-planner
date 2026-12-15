export type ExternalCalendarSource = "google" | "ics";

/**
 * A read-only event from Google Calendar or an imported .ics calendar.
 * Dates use local YYYY-MM-DD keys. End dates are inclusive for display.
 * Timed events can end on a later local date.
 */
export interface ExternalEvent {
  id: string;
  source: ExternalCalendarSource;
  calendarId: string;
  calendarName: string;
  title: string;
  notes?: string;
  location?: string;
  startDate: string;
  startTime: string | null;
  endDate: string;
  endTime: string | null;
  allDay: boolean;
  /** Stable provider series id. Google uses its recurring id; an ICS file uses UID. */
  seriesId?: string;
  /** The original occurrence key inside a recurring series. */
  occurrenceId?: string;
  recurring?: boolean;
  color?: string;
  url?: string;
  isCanvas?: boolean;
  updatedAt?: string;
}

export interface GoogleCalendarInfo {
  id: string;
  summary: string;
  description?: string;
  backgroundColor?: string;
  foregroundColor?: string;
  primary: boolean;
  accessRole: string;
}

export interface IcsSource {
  id: string;
  name: string;
  url: string | null;
  eventCount: number;
  importedAt: string;
  lastError?: string | null;
}

export interface GoogleTaskLink {
  calendarId: string;
  eventId: string;
  htmlLink?: string;
  updatedAt: string;
  /** The task timestamp that was last sent, used to avoid repeat updates. */
  taskUpdatedAt?: string;
}

/** A Tempo task made from a calendar event. The key is the event id. */
export interface EventTaskLink {
  taskId: string;
  /** Title + due date, used to avoid a second copy if an event id changes. */
  signature: string;
  /** Exact title, date and time. Missing on links saved before this version. */
  matchKey?: string;
  /** Canvas links may change an imported task's labels and notes. A manual
   *  link from any other calendar never does. Missing means Canvas. */
  origin?: "canvas" | "calendar";
  createdAt: string;
  /** Stable identity copied from the event, so a changed provider id reconnects. */
  calendarId?: string;
  seriesId?: string;
  occurrenceId?: string;
  recurring?: boolean;
  sourceType?: "google" | "ics" | "canvas";
  /** Last imported values. A field is updated only when it still matches this
   *  snapshot, so a local edit is not silently overwritten. */
  importedTitle?: string;
  importedDate?: string;
  importedTime?: string | null;
  importedNotes?: string;
}

export interface CalendarSettings {
  googleClientId: string;
  googleCalendars: GoogleCalendarInfo[];
  googleSelectedIds: string[];
  googleWriteCalendarId: string | null;
  googleLastSyncAt: string | null;
  googleLastError: string | null;
  icsSources: IcsSource[];
  events: ExternalEvent[];
  taskLinks: Record<string, GoogleTaskLink>;
  googleAddTasks: boolean;
  convertedEventIds: string[];
  canvasAutoTasks: boolean;
  /** Every calendar event that already has a Tempo task, keyed by event id. */
  eventTaskLinks: Record<string, EventTaskLink>;
  /** Stable keys for imported items the user dismissed or deleted. */
  dismissedEvents: string[];
}

export interface IcsParseOptions {
  sourceId: string;
  fallbackName: string;
  /** Inclusive local date keys used to expand repeating events. */
  rangeStart: string;
  rangeEnd: string;
  color?: string;
}

export interface IcsParseResult {
  name: string;
  events: ExternalEvent[];
  warnings: string[];
  skipped: number;
}

export type GoogleConnectionStatus = "not_configured" | "disconnected" | "expired" | "connected";
