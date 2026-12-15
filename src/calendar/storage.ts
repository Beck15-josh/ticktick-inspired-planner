import type {
  CalendarSettings,
  EventTaskLink,
  ExternalEvent,
  GoogleCalendarInfo,
  GoogleTaskLink,
  IcsSource,
} from "./types";

const STORAGE_KEY = "tempo.calendars.v1";

export const DEFAULT_CALENDAR_SETTINGS: CalendarSettings = {
  googleClientId: "",
  googleCalendars: [],
  googleSelectedIds: [],
  googleWriteCalendarId: null,
  googleLastSyncAt: null,
  googleLastError: null,
  icsSources: [],
  events: [],
  taskLinks: {},
  googleAddTasks: false,
  convertedEventIds: [],
  canvasAutoTasks: true,
  eventTaskLinks: {},
  dismissedEvents: [],
};

function isObject(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null;
}

function text(value: unknown, max = 1000): string {
  return typeof value === "string" ? value.slice(0, max) : "";
}

function optionalText(value: unknown, max = 1000): string | undefined {
  const result = text(value, max).trim();
  return result || undefined;
}

function isDate(value: unknown): value is string {
  return typeof value === "string" && /^\d{4}-\d{2}-\d{2}$/.test(value);
}

function isTime(value: unknown): value is string {
  return typeof value === "string" && /^\d{2}:\d{2}$/.test(value);
}

function pickEvent(value: unknown): ExternalEvent | null {
  if (!isObject(value)) return null;
  if (value.source !== "google" && value.source !== "ics") return null;
  if (!text(value.id) || !text(value.calendarId) || !isDate(value.startDate) || !isDate(value.endDate)) {
    return null;
  }
  if (!text(value.title)) return null;
  return {
    id: text(value.id, 500),
    source: value.source,
    calendarId: text(value.calendarId, 500),
    calendarName: text(value.calendarName, 300) || "Calendar",
    title: text(value.title, 500),
    notes: optionalText(value.notes, 4000),
    location: optionalText(value.location, 500),
    startDate: value.startDate,
    startTime: isTime(value.startTime) ? value.startTime : null,
    endDate: value.endDate,
    endTime: isTime(value.endTime) ? value.endTime : null,
    allDay: Boolean(value.allDay),
    seriesId: optionalText(value.seriesId, 500),
    occurrenceId: optionalText(value.occurrenceId, 500),
    recurring: value.recurring === true,
    color: optionalText(value.color, 40),
    url: optionalText(value.url, 2000),
    isCanvas: Boolean(value.isCanvas),
    updatedAt: optionalText(value.updatedAt, 80),
  };
}

function pickCalendar(value: unknown): GoogleCalendarInfo | null {
  if (!isObject(value) || !text(value.id) || !text(value.summary)) return null;
  return {
    id: text(value.id, 500),
    summary: text(value.summary, 300),
    description: optionalText(value.description, 1000),
    backgroundColor: optionalText(value.backgroundColor, 40),
    foregroundColor: optionalText(value.foregroundColor, 40),
    primary: Boolean(value.primary),
    accessRole: text(value.accessRole, 40) || "reader",
  };
}

function pickSource(value: unknown): IcsSource | null {
  if (!isObject(value) || !text(value.id) || !text(value.name)) return null;
  return {
    id: text(value.id, 500),
    name: text(value.name, 300),
    url: optionalText(value.url, 2000) ?? null,
    eventCount: Number.isFinite(Number(value.eventCount)) ? Number(value.eventCount) : 0,
    importedAt: optionalText(value.importedAt, 80) ?? new Date().toISOString(),
    lastError: optionalText(value.lastError, 1000) ?? null,
  };
}

function pickEventTaskLink(value: unknown): EventTaskLink | null {
  if (!isObject(value) || !text(value.taskId) || !text(value.signature)) return null;
  return {
    taskId: text(value.taskId, 200),
    signature: text(value.signature, 600),
    matchKey: optionalText(value.matchKey, 800),
    origin: value.origin === "calendar" ? "calendar" : "canvas",
    createdAt: optionalText(value.createdAt, 80) ?? new Date().toISOString(),
    calendarId: optionalText(value.calendarId, 500),
    seriesId: optionalText(value.seriesId, 500),
    occurrenceId: optionalText(value.occurrenceId, 500),
    recurring: value.recurring === true,
    sourceType:
      value.sourceType === "google" || value.sourceType === "ics" || value.sourceType === "canvas"
        ? value.sourceType
        : undefined,
    importedTitle: optionalText(value.importedTitle, 500),
    importedDate: isDate(value.importedDate) ? value.importedDate : undefined,
    importedTime:
      value.importedTime === null
        ? null
        : isTime(value.importedTime)
          ? value.importedTime
          : undefined,
    // Keep an empty string. Undefined and "" mean different things when the
    // sync compares the last imported description with the event description.
    importedNotes:
      typeof value.importedNotes === "string" ? value.importedNotes.slice(0, 4000) : undefined,
  };
}

function pickLink(value: unknown): GoogleTaskLink | null {
  if (!isObject(value) || !text(value.calendarId) || !text(value.eventId)) return null;
  return {
    calendarId: text(value.calendarId, 500),
    eventId: text(value.eventId, 500),
    htmlLink: optionalText(value.htmlLink, 2000),
    updatedAt: optionalText(value.updatedAt, 80) ?? new Date().toISOString(),
    taskUpdatedAt: optionalText(value.taskUpdatedAt, 80),
  };
}

export function normalizeCalendarSettings(raw: unknown): CalendarSettings {
  if (!isObject(raw)) return { ...DEFAULT_CALENDAR_SETTINGS };
  const googleCalendars = Array.isArray(raw.googleCalendars)
    ? raw.googleCalendars
        .map(pickCalendar)
        .filter((item): item is GoogleCalendarInfo => item !== null)
        .slice(0, 250)
    : [];
  const selected = Array.isArray(raw.googleSelectedIds)
    ? raw.googleSelectedIds.filter((id): id is string => typeof id === "string").slice(0, 250)
    : [];
  const icsSources = Array.isArray(raw.icsSources)
    ? raw.icsSources
        .map(pickSource)
        .filter((item): item is IcsSource => item !== null)
        .slice(0, 20)
    : [];
  const eventsById = new Map<string, ExternalEvent>();
  if (Array.isArray(raw.events)) {
    raw.events.forEach((value) => {
      const event = pickEvent(value);
      if (event && eventsById.size < 5000) eventsById.set(event.id, event);
    });
  }
  const taskLinks: Record<string, GoogleTaskLink> = {};
  if (isObject(raw.taskLinks)) {
    Object.entries(raw.taskLinks).forEach(([taskId, value]) => {
      const link = pickLink(value);
      if (link && taskId) taskLinks[taskId.slice(0, 200)] = link;
    });
  }
  const eventTaskLinks: Record<string, EventTaskLink> = {};
  // Older saves used canvasTaskLinks. Read both so links survive the update.
  const rawLinks = isObject(raw.eventTaskLinks)
    ? raw.eventTaskLinks
    : isObject(raw.canvasTaskLinks)
      ? raw.canvasTaskLinks
      : {};
  Object.entries(rawLinks).forEach(([eventId, value]) => {
    const link = pickEventTaskLink(value);
    if (link && eventId) eventTaskLinks[eventId.slice(0, 500)] = link;
  });
  return {
    googleClientId: text(raw.googleClientId, 300).trim(),
    googleCalendars,
    googleSelectedIds: selected,
    googleWriteCalendarId: optionalText(raw.googleWriteCalendarId, 500) ?? null,
    googleLastSyncAt: optionalText(raw.googleLastSyncAt, 80) ?? null,
    googleLastError: optionalText(raw.googleLastError, 1200) ?? null,
    icsSources,
    events: [...eventsById.values()],
    taskLinks,
    googleAddTasks: Boolean(raw.googleAddTasks),
    convertedEventIds: Array.isArray(raw.convertedEventIds)
      ? raw.convertedEventIds.filter((id): id is string => typeof id === "string").slice(0, 5000)
      : [],
    // Older saves have no value. Default to on, so Canvas assignments arrive
    // without the user turning anything on.
    canvasAutoTasks: raw.canvasAutoTasks !== false,
    eventTaskLinks,
    dismissedEvents: [
      ...(Array.isArray(raw.canvasDismissed) ? raw.canvasDismissed : []),
      ...(Array.isArray(raw.dismissedEvents) ? raw.dismissedEvents : []),
    ]
      .filter((id): id is string => typeof id === "string")
      .slice(-5000),
  };
}

export function loadCalendarSettings(): CalendarSettings {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return { ...DEFAULT_CALENDAR_SETTINGS };
    return normalizeCalendarSettings(JSON.parse(raw));
  } catch (error) {
    console.warn("Could not read calendar connections", error);
    return { ...DEFAULT_CALENDAR_SETTINGS };
  }
}

export function saveCalendarSettings(settings: CalendarSettings): void {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(settings));
  } catch (error) {
    console.warn("Could not save calendar connections", error);
  }
}

export { STORAGE_KEY as CALENDAR_STORAGE_KEY };
