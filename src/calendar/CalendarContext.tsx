import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from "react";
import type { Task, TaskSource } from "../types";
import type {
  CalendarSettings,
  EventTaskLink,
  ExternalEvent,
  GoogleCalendarInfo,
  GoogleConnectionStatus,
  GoogleTaskLink,
  IcsSource,
} from "./types";
import { DEFAULT_CALENDAR_SETTINGS, loadCalendarSettings, saveCalendarSettings } from "./storage";
import {
  dismissalKeys,
  dismissalKeysForLink,
  eventDaySignature,
  eventIdentityKey,
  eventMatchKey,
  isEventDismissed,
  linkIdentityKey,
  normalizeEventTitle as normalizeTitle,
  sourceIdentityKey,
} from "./identity";
import { buildTasksIcs, parseIcs } from "./ics";
import {
  createOrUpdateGoogleEvent,
  deleteGoogleEvent,
  fetchGoogleCalendars,
  fetchGoogleEvents,
  requestGoogleToken,
  revokeGoogleToken,
  type GoogleToken,
} from "./google";
import { addDays, fromKey, todayKey } from "../lib/date";
import { plainText } from "../lib/utils";
import { makeTask } from "../data/seed";
import { useApp } from "../state/AppContext";
import { useToast } from "../components/Toast";

const TOKEN_KEY = "tempo.google.token.v1";

export interface IcsImportOutcome {
  name: string;
  count: number;
  warnings: string[];
}

interface CalendarContextValue {
  settings: CalendarSettings;
  status: GoogleConnectionStatus;
  events: ExternalEvent[];
  /** Events that do not already have a Done! task. */
  visibleEvents: ExternalEvent[];
  /** The one task that represents an event, if one exists. */
  taskForEvent: (eventId: string) => Task | undefined;
  error: string | null;
  busy: "connect" | "sync" | "ics" | null;
  taskBusyId: string | null;
  autoTaskBusy: boolean;
  setGoogleClientId: (clientId: string) => void;
  connectGoogle: () => Promise<void>;
  syncGoogle: () => Promise<void>;
  disconnectGoogle: () => Promise<void>;
  toggleGoogleCalendar: (id: string) => void;
  setGoogleWriteCalendar: (id: string) => void;
  setGoogleAddTasks: (value: boolean) => void;
  setCanvasAutoTasks: (value: boolean) => void;
  importIcsFile: (file: File) => Promise<IcsImportOutcome>;
  importIcsUrl: (url: string) => Promise<IcsImportOutcome>;
  refreshIcsSource: (id: string) => Promise<void>;
  removeIcsSource: (id: string) => void;
  exportTasksIcs: (tasks: Task[]) => void;
  eventsOnDate: (date: string) => ExternalEvent[];
  upcomingEvents: (days?: number, limit?: number) => ExternalEvent[];
  sendTaskToGoogle: (task: Task) => Promise<void>;
  removeTaskFromGoogle: (taskId: string) => Promise<void>;
  isTaskLinked: (taskId: string) => boolean;
  convertEventToTask: (event: ExternalEvent) => void;
  dismissEvent: (event: ExternalEvent) => void;
  isEventConverted: (eventId: string) => boolean;
  clearError: () => void;
}

const CalendarContext = createContext<CalendarContextValue | null>(null);

const NO_EVENTS: ExternalEvent[] = [];
const NO_TASK_LINKS = new Map<string, Task>();

function readToken(): GoogleToken | null {
  try {
    const raw = sessionStorage.getItem(TOKEN_KEY);
    if (!raw) return null;
    const value = JSON.parse(raw) as Partial<GoogleToken>;
    if (
      typeof value.accessToken !== "string" ||
      typeof value.expiresAt !== "number" ||
      value.expiresAt <= Date.now()
    ) {
      sessionStorage.removeItem(TOKEN_KEY);
      return null;
    }
    return {
      accessToken: value.accessToken,
      expiresAt: value.expiresAt,
      scopes: Array.isArray(value.scopes) ? value.scopes.filter((scope): scope is string => typeof scope === "string") : [],
    };
  } catch {
    return null;
  }
}

function writeToken(token: GoogleToken | null): void {
  try {
    if (token) sessionStorage.setItem(TOKEN_KEY, JSON.stringify(token));
    else sessionStorage.removeItem(TOKEN_KEY);
  } catch {
    // The connection still works for this page even if session storage is full.
  }
}

function errorMessage(error: unknown): string {
  return error instanceof Error ? error.message : "Calendar request failed. Try again.";
}

function canWrite(calendar: GoogleCalendarInfo): boolean {
  return calendar.accessRole === "owner" || calendar.accessRole === "writer";
}

function isCanvasCalendar(calendar: GoogleCalendarInfo): boolean {
  return /canvas|instructure/i.test(`${calendar.summary} ${calendar.description ?? ""}`);
}

/** Canvas hands out two links: the calendar page, which is HTML, and the feed.
 *  The page link can never import, so say so before the request is made. */
function calendarPageHint(url: URL): string | null {
  if (/(^|\.)instructure\.com$/i.test(url.hostname) && !url.pathname.startsWith("/feeds/")) {
    return "That is the Canvas calendar page, not its feed. In Canvas, open Calendar and choose Calendar Feed at the bottom right. Copy that link.";
  }
  return null;
}

/** The site's own worker can read a feed for the browser. It is absent in
 *  local development, so do not retry there. */
function ownProxyAvailable(): boolean {
  const host = window.location.hostname;
  return host !== "localhost" && host !== "127.0.0.1";
}

async function fetchFeedText(link: string, signal: AbortSignal): Promise<string> {
  const response = await fetch(link, {
    signal,
    headers: { Accept: "text/calendar, text/plain, */*" },
  });
  if (!response.ok) {
    let message = `The calendar link returned ${response.status}.`;
    try {
      const detail = (await response.json()) as { error?: unknown };
      if (typeof detail.error === "string" && detail.error) message = detail.error;
    } catch {
      // Not a JSON error; keep the status message.
    }
    throw new Error(message);
  }
  const text = await response.text();
  if (text.length > 8 * 1024 * 1024) throw new Error("That calendar is too large to import.");
  return text;
}

function isCanvasText(value: string): boolean {
  return /canvas|instructure/i.test(value);
}

function markCanvas(event: ExternalEvent): ExternalEvent {
  const canvas =
    event.isCanvas ||
    isCanvasText(`${event.calendarName} ${event.title} ${event.notes ?? ""}`);
  return canvas === event.isCanvas ? event : { ...event, isCanvas: canvas };
}

function compareEvents(a: ExternalEvent, b: ExternalEvent): number {
  if (a.allDay !== b.allDay) return a.allDay ? -1 : 1;
  return `${a.startDate}${a.startTime ?? ""}${a.title}`.localeCompare(
    `${b.startDate}${b.startTime ?? ""}${b.title}`,
  );
}

function uniqueEvents(events: ExternalEvent[]): ExternalEvent[] {
  const map = new Map<string, ExternalEvent>();
  events.forEach((event) => map.set(event.id, event));
  return [...map.values()];
}

function hashKey(value: string): string {
  let result = 2166136261;
  for (let index = 0; index < value.length; index += 1) {
    result ^= value.charCodeAt(index);
    result = Math.imul(result, 16777619);
  }
  return (result >>> 0).toString(36);
}

function canvasSignature(event: ExternalEvent): string {
  return eventDaySignature(event);
}

function eventTaskKey(event: ExternalEvent): string {
  return eventMatchKey(event);
}

function taskKey(task: Task): string {
  return `${normalizeTitle(task.title)}|${task.dueDate ?? ""}|${task.dueTime ?? ""}`;
}

function sourceForEvent(event: ExternalEvent): TaskSource {
  return {
    type: event.isCanvas ? "canvas" : event.source === "google" ? "google" : "calendar",
    eventId: event.id,
    calendarId: event.calendarId,
    seriesId: event.seriesId,
    occurrenceId: event.occurrenceId,
    recurring: event.recurring === true,
    calendarName: event.calendarName,
  };
}

function sameSource(a: TaskSource | undefined, b: TaskSource): boolean {
  return Boolean(
    a &&
      a.type === b.type &&
      a.eventId === b.eventId &&
      a.calendarId === b.calendarId &&
      a.seriesId === b.seriesId &&
      a.occurrenceId === b.occurrenceId &&
      Boolean(a.recurring) === Boolean(b.recurring) &&
      a.calendarName === b.calendarName,
  );
}

function linkFromEvent(
  event: ExternalEvent,
  taskId: string,
  previous?: EventTaskLink,
  origin?: EventTaskLink["origin"],
): EventTaskLink {
  return {
    taskId,
    signature: canvasSignature(event),
    matchKey: eventTaskKey(event),
    origin: previous?.origin ?? origin ?? (event.isCanvas ? "canvas" : "calendar"),
    createdAt: previous?.createdAt ?? new Date().toISOString(),
    calendarId: event.calendarId,
    seriesId: event.seriesId,
    occurrenceId: event.occurrenceId,
    recurring: event.recurring === true,
    sourceType: event.isCanvas ? "canvas" : event.source,
    importedTitle: event.title,
    importedDate: event.startDate,
    importedTime: event.allDay ? null : event.startTime,
    importedNotes: plainText(event.notes ?? ""),
  };
}

function linkChanged(a: EventTaskLink, b: EventTaskLink): boolean {
  return (
    a.taskId !== b.taskId ||
    a.signature !== b.signature ||
    a.matchKey !== b.matchKey ||
    a.origin !== b.origin ||
    a.createdAt !== b.createdAt ||
    a.calendarId !== b.calendarId ||
    a.seriesId !== b.seriesId ||
    a.occurrenceId !== b.occurrenceId ||
    Boolean(a.recurring) !== Boolean(b.recurring) ||
    a.sourceType !== b.sourceType ||
    a.importedTitle !== b.importedTitle ||
    a.importedDate !== b.importedDate ||
    (a.importedTime ?? null) !== (b.importedTime ?? null) ||
    a.importedNotes !== b.importedNotes
  );
}

/** Copy only source fields that still hold the last imported value. A local edit
 *  in Done! is kept. Completion, list, priority, repeat and subtasks never change. */
function taskPatchFromEvent(
  event: ExternalEvent,
  link: EventTaskLink,
  task: Task,
): Partial<Task> | null {
  const patch: Partial<Task> = {};
  const source = sourceForEvent(event);
  if (!sameSource(task.source, source)) patch.source = source;
  if (event.isCanvas && task.kind !== "assignment") patch.kind = "assignment";

  const importedNotes = plainText(event.notes ?? "");
  const previousNotes = link.importedNotes ?? "";
  if (importedNotes !== previousNotes && task.notes === previousNotes) {
    patch.notes = importedNotes;
  }

  if (link.importedTitle !== undefined && event.title !== link.importedTitle && task.title === link.importedTitle) {
    patch.title = event.title;
  }
  if (link.importedDate !== undefined && event.startDate !== link.importedDate && task.dueDate === link.importedDate) {
    patch.dueDate = event.startDate;
  }
  const nextTime = event.allDay ? null : event.startTime;
  const importedTime = link.importedTime === undefined ? undefined : link.importedTime;
  if (
    importedTime !== undefined &&
    nextTime !== importedTime &&
    (task.dueTime ?? null) === importedTime
  ) {
    patch.dueTime = nextTime;
  }

  return Object.keys(patch).length > 0 ? patch : null;
}

function chooseWriteCalendar(
  calendars: GoogleCalendarInfo[],
  selectedIds: string[],
  currentId: string | null,
): string | null {
  const selected = calendars.filter((calendar) => selectedIds.includes(calendar.id) && canWrite(calendar));
  if (currentId && selected.some((calendar) => calendar.id === currentId)) return currentId;
  return selected.find((calendar) => calendar.primary)?.id ?? selected[0]?.id ?? null;
}

function eventRange(): { timeMin: string; timeMax: string } {
  const start = fromKey(addDays(todayKey(), -120));
  start.setHours(0, 0, 0, 0);
  const end = fromKey(addDays(todayKey(), 370));
  end.setHours(23, 59, 59, 999);
  return { timeMin: start.toISOString(), timeMax: end.toISOString() };
}

async function fetchEventsForCalendars(
  token: GoogleToken,
  calendars: GoogleCalendarInfo[],
): Promise<ExternalEvent[]> {
  const { timeMin, timeMax } = eventRange();
  const events: ExternalEvent[] = [];
  for (const calendar of calendars) {
    const result = await fetchGoogleEvents(token, calendar, timeMin, timeMax);
    result.forEach((event) => events.push(markCanvas(event)));
  }
  return uniqueEvents(events);
}

export function CalendarProvider({ children }: { children: ReactNode }) {
  const { state, dispatch } = useApp();
  const { notify } = useToast();
  const [settings, setSettings] = useState<CalendarSettings>(loadCalendarSettings);
  const [token, setToken] = useState<GoogleToken | null>(readToken);
  const [busy, setBusy] = useState<"connect" | "sync" | "ics" | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [taskBusyId, setTaskBusyId] = useState<string | null>(null);
  const [autoTaskBusy, setAutoTaskBusy] = useState(false);

  const settingsRef = useRef(settings);
  const tokenRef = useRef(token);
  const tasksRef = useRef(state.tasks);
  const syncingRef = useRef(false);
  const icsSyncingRef = useRef(false);
  // Guards against a second copy while React runs an effect twice in development.
  const canvasCreatingRef = useRef<Set<string>>(new Set());
  const canvasCreatedKeysRef = useRef<Set<string>>(new Set());
  // A fast double tap on "Add as task" must not make two tasks.
  const convertingRef = useRef<Set<string>>(new Set());
  settingsRef.current = settings;
  tokenRef.current = token;
  tasksRef.current = state.tasks;

  useEffect(() => {
    const timer = window.setTimeout(() => saveCalendarSettings(settings), 180);
    return () => window.clearTimeout(timer);
  }, [settings]);

  const dropToken = useCallback(() => {
    writeToken(null);
    tokenRef.current = null;
    setToken(null);
  }, []);

  const handleGoogleError = useCallback(
    (cause: unknown) => {
      const message = errorMessage(cause);
      setError(message);
      setSettings((current) => ({ ...current, googleLastError: message }));
      if (/expired|reconnect|authorization|401/i.test(message)) dropToken();
      return message;
    },
    [dropToken],
  );

  useEffect(() => {
    if (!token) return;
    const check = () => {
      if (token.expiresAt > Date.now()) return;
      dropToken();
      setSettings((current) => ({
        ...current,
        googleLastError: "Google Calendar access expired. Reconnect to refresh events.",
      }));
    };
    check();
    const timer = window.setInterval(check, 30_000);
    return () => window.clearInterval(timer);
  }, [token, dropToken]);

  const status: GoogleConnectionStatus = !settings.googleClientId.trim()
    ? "not_configured"
    : token && token.expiresAt > Date.now()
      ? "connected"
      : settings.googleCalendars.length > 0 || settings.googleLastSyncAt
        ? "expired"
        : "disconnected";

  const performSync = useCallback(
    async (options: { selectedIds?: string[]; silent?: boolean } = {}) => {
      const currentToken = tokenRef.current;
      const current = settingsRef.current;
      if (!currentToken || currentToken.expiresAt <= Date.now()) {
        dropToken();
        if (!options.silent) {
          handleGoogleError(new Error("Google Calendar access expired. Reconnect Google Calendar."));
        }
        return;
      }
      if (syncingRef.current) return;
      const selectedIds = options.selectedIds ?? current.googleSelectedIds;
      if (selectedIds.length === 0) {
        setSettings((previous) => ({
          ...previous,
          events: previous.events.filter((event) => event.source !== "google"),
          googleLastSyncAt: new Date().toISOString(),
          googleLastError: null,
        }));
        return;
      }

      syncingRef.current = true;
      setBusy("sync");
      if (!options.silent) setError(null);
      try {
        const calendars = await fetchGoogleCalendars(currentToken);
        const selectedSet = new Set(selectedIds);
        const activeCalendars = calendars.filter((calendar) => selectedSet.has(calendar.id));
        const selected = activeCalendars.map((calendar) => calendar.id);
        const events = await fetchEventsForCalendars(currentToken, activeCalendars);
        const writeCalendarId = chooseWriteCalendar(
          calendars,
          selected,
          current.googleWriteCalendarId,
        );
        setSettings((previous) => ({
          ...previous,
          googleCalendars: calendars,
          googleSelectedIds: selected,
          googleWriteCalendarId: writeCalendarId,
          googleLastSyncAt: new Date().toISOString(),
          googleLastError: null,
          events: [...previous.events.filter((event) => event.source !== "google"), ...events],
        }));
        setError(null);
      } catch (cause) {
        handleGoogleError(cause);
      } finally {
        syncingRef.current = false;
        setBusy(null);
      }
    },
    [dropToken, handleGoogleError],
  );

  // Refresh while the app is open. This is not a push sync: iOS pauses it when
  // the app is in the background.
  useEffect(() => {
    if (status !== "connected" || !token || settings.googleSelectedIds.length === 0) return;
    const due = () => {
      const last = settingsRef.current.googleLastSyncAt;
      const time = last ? new Date(last).getTime() : 0;
      return !time || Date.now() - time > 10 * 60_000;
    };
    const initial = window.setTimeout(() => {
      if (due()) void performSync({ silent: true });
    }, 900);
    const interval = window.setInterval(() => {
      if (document.visibilityState === "visible") void performSync({ silent: true });
    }, 15 * 60_000);
    const onVisibility = () => {
      if (document.visibilityState === "visible" && due()) void performSync({ silent: true });
    };
    document.addEventListener("visibilitychange", onVisibility);
    window.addEventListener("focus", onVisibility);
    return () => {
      window.clearTimeout(initial);
      window.clearInterval(interval);
      document.removeEventListener("visibilitychange", onVisibility);
      window.removeEventListener("focus", onVisibility);
    };
  }, [status, token, settings.googleSelectedIds, performSync]);

  const connectGoogle = useCallback(async () => {
    const current = settingsRef.current;
    const clientId = current.googleClientId.trim();
    if (!clientId) {
      setError("Add your Google OAuth client ID first.");
      return;
    }
    if (busy) return;
    setBusy("connect");
    setError(null);
    let nextToken: GoogleToken | null = null;
    try {
      nextToken = await requestGoogleToken(clientId);
      writeToken(nextToken);
      tokenRef.current = nextToken;
      setToken(nextToken);
      const calendars = await fetchGoogleCalendars(nextToken);
      const previousSelected = current.googleSelectedIds.filter((id) =>
        calendars.some((calendar) => calendar.id === id),
      );
      const defaultSelected = calendars
        .filter((calendar) => calendar.primary || isCanvasCalendar(calendar))
        .map((calendar) => calendar.id);
      const selected = previousSelected.length
        ? previousSelected
        : defaultSelected.length
          ? defaultSelected
          : calendars.slice(0, 1).map((calendar) => calendar.id);
      const activeCalendars = calendars.filter((calendar) => selected.includes(calendar.id));
      const writeCalendarId = chooseWriteCalendar(
        calendars,
        selected,
        current.googleWriteCalendarId,
      );
      const events = await fetchEventsForCalendars(nextToken, activeCalendars);
      setSettings((previous) => ({
        ...previous,
        googleCalendars: calendars,
        googleSelectedIds: selected,
        googleWriteCalendarId: writeCalendarId,
        googleLastSyncAt: new Date().toISOString(),
        googleLastError: null,
        events: [...previous.events.filter((event) => event.source !== "google"), ...events],
      }));
      notify("Google Calendar connected", { tone: "success" });
    } catch (cause) {
      const message = handleGoogleError(cause);
      notify(message);
    } finally {
      setBusy(null);
    }
  }, [busy, handleGoogleError, notify]);

  const syncGoogle = useCallback(async () => {
    if (!tokenRef.current) {
      setError("Reconnect Google Calendar to refresh events.");
      return;
    }
    await performSync();
  }, [performSync]);

  const disconnectGoogle = useCallback(async () => {
    const currentToken = tokenRef.current;
    // Clear local access first. Revoking is best-effort and must never delay a
    // disconnect when the network is slow or unavailable.
    dropToken();
    setError(null);
    setSettings((previous) => ({
      ...previous,
      googleCalendars: [],
      googleSelectedIds: [],
      googleWriteCalendarId: null,
      googleLastSyncAt: null,
      googleLastError: null,
      taskLinks: {},
      events: previous.events.filter((event) => event.source !== "google"),
    }));
    notify("Google Calendar disconnected");
    if (currentToken) void revokeGoogleToken(currentToken);
  }, [dropToken, notify]);

  const toggleGoogleCalendar = useCallback(
    (id: string) => {
      const current = settingsRef.current;
      const selected = current.googleSelectedIds.includes(id)
        ? current.googleSelectedIds.filter((item) => item !== id)
        : [...current.googleSelectedIds, id];
      const calendars = current.googleCalendars;
      const writeCalendarId = chooseWriteCalendar(calendars, selected, current.googleWriteCalendarId);
      setSettings((previous) => ({
        ...previous,
        googleSelectedIds: selected,
        googleWriteCalendarId: writeCalendarId,
        events: previous.events.filter(
          (event) => event.source !== "google" || selected.includes(event.calendarId),
        ),
      }));
      settingsRef.current = {
        ...current,
        googleSelectedIds: selected,
        googleWriteCalendarId: writeCalendarId,
      };
      if (tokenRef.current && tokenRef.current.expiresAt > Date.now()) {
        void performSync({ selectedIds: selected, silent: true });
      }
    },
    [performSync],
  );

  const setGoogleWriteCalendar = useCallback((id: string) => {
    setSettings((previous) => ({ ...previous, googleWriteCalendarId: id || null }));
  }, []);

  const setGoogleAddTasks = useCallback((value: boolean) => {
    setSettings((previous) => ({ ...previous, googleAddTasks: value }));
  }, []);

  const setCanvasAutoTasks = useCallback((value: boolean) => {
    setSettings((previous) => ({ ...previous, canvasAutoTasks: value }));
  }, []);

  const importIcsText = useCallback(
    async (
      text: string,
      fileName: string,
      url: string | null,
      options: { silent?: boolean } = {},
    ): Promise<IcsImportOutcome> => {
      const silent = options.silent === true;
      if (!silent) {
        setBusy("ics");
        setError(null);
      }
      try {
        const sourceId = `ics-${hashKey(url ?? fileName.toLowerCase())}`;
        const parsed = parseIcs(text, {
          sourceId,
          fallbackName: fileName.replace(/\.ics$/i, "") || "Imported calendar",
          rangeStart: addDays(todayKey(), -365),
          rangeEnd: addDays(todayKey(), 730),
        });
        if (parsed.events.length === 0) {
          throw new Error("No events were found in this calendar for the last year or the next two years.");
        }
        const events = parsed.events.map(markCanvas);
        const source: IcsSource = {
          id: sourceId,
          name: parsed.name,
          url,
          eventCount: events.length,
          importedAt: new Date().toISOString(),
          lastError: null,
        };
        setSettings((previous) => ({
          ...previous,
          icsSources: [source, ...previous.icsSources.filter((item) => item.id !== sourceId)].slice(0, 20),
          events: uniqueEvents([
            ...previous.events.filter((event) => event.calendarId !== sourceId),
            ...events,
          ]),
        }));
        if (!silent) {
          notify(
            `${parsed.name} imported · ${events.length} event${events.length === 1 ? "" : "s"}`,
            { tone: "success" },
          );
          if (parsed.warnings.length > 0) {
            window.setTimeout(() => notify(parsed.warnings[0]), 700);
          }
        }
        return { name: parsed.name, count: events.length, warnings: parsed.warnings };
      } catch (cause) {
        if (!silent) setError(errorMessage(cause));
        throw cause;
      } finally {
        if (!silent) setBusy(null);
      }
    },
    [notify],
  );

  const importIcsFile = useCallback(
    async (file: File) => {
      if (file.size > 5 * 1024 * 1024) {
        throw new Error("That calendar file is larger than 5 MB.");
      }
      if (!/\.ics$/i.test(file.name) && file.type !== "text/calendar") {
        throw new Error("Choose an .ics calendar file.");
      }
      const text = await file.text();
      return importIcsText(text, file.name, null);
    },
    [importIcsText],
  );

  const importIcsUrl = useCallback(
    async (rawUrl: string, options: { silent?: boolean } = {}) => {
      const silent = options.silent === true;
      const trimmed = rawUrl.trim();
      if (!trimmed) throw new Error("Add a calendar link first.");
      const url = trimmed.replace(/^webcal:\/\//i, "https://");
      if (!/^https?:\/\//i.test(url)) {
        throw new Error("Use a public https:// calendar link.");
      }
      const hint = calendarPageHint(new URL(url));
      if (hint) throw new Error(hint);
      if (!silent) {
        setBusy("ics");
        setError(null);
      }
      const controller = new AbortController();
      const timer = window.setTimeout(() => controller.abort(), 20_000);
      try {
        let text: string;
        try {
          text = await fetchFeedText(url, controller.signal);
        } catch (cause) {
          if (!(cause instanceof TypeError) || !ownProxyAvailable()) throw cause;
          // The feed sent no CORS header, so the browser was blocked. Ask our own
          // server to read it instead.
          text = await fetchFeedText(`/api/ics?url=${encodeURIComponent(url)}`, controller.signal);
        }
        let host = "Calendar link";
        try {
          host = new URL(url).hostname;
        } catch {
          // Keep a readable fallback.
        }
        return await importIcsText(text, host, url, options);
      } catch (cause) {
        if (cause instanceof DOMException && cause.name === "AbortError") {
          throw new Error("The calendar link took too long to respond.");
        }
        if (cause instanceof TypeError) {
          throw new Error(
            "This calendar cannot be read in the browser. Download its .ics file and import it instead.",
          );
        }
        throw cause;
      } finally {
        window.clearTimeout(timer);
        if (!silent) setBusy(null);
      }
    },
    [importIcsText],
  );

  const refreshIcsSource = useCallback(
    async (id: string) => {
      const source = settingsRef.current.icsSources.find((item) => item.id === id);
      if (!source?.url) {
        throw new Error("This calendar was imported from a file. Choose the file again to refresh it.");
      }
      try {
        await importIcsUrl(source.url);
      } catch (cause) {
        setSettings((previous) => ({
          ...previous,
          icsSources: previous.icsSources.map((item) =>
            item.id === id ? { ...item, lastError: errorMessage(cause) } : item,
          ),
        }));
        throw cause;
      }
    },
    [importIcsUrl],
  );

  // Link-based .ics calendars refresh on their own. A file import cannot,
  // because there is no address to read again.
  const autoRefreshIcs = useCallback(async () => {
    if (icsSyncingRef.current || document.visibilityState !== "visible") return;
    const due = settingsRef.current.icsSources.filter((source) => {
      if (!source.url) return false;
      const time = new Date(source.importedAt).getTime();
      return !Number.isFinite(time) || Date.now() - time > 30 * 60_000;
    });
    if (due.length === 0) return;
    icsSyncingRef.current = true;
    try {
      for (const source of due) {
        const link = source.url;
        if (!link) continue;
        try {
          await importIcsUrl(link, { silent: true });
        } catch (cause) {
          const message = errorMessage(cause);
          setSettings((previous) => ({
            ...previous,
            icsSources: previous.icsSources.map((item) =>
              item.id === source.id ? { ...item, lastError: message } : item,
            ),
          }));
        }
      }
    } finally {
      icsSyncingRef.current = false;
    }
  }, [importIcsUrl]);

  useEffect(() => {
    if (settings.icsSources.every((source) => !source.url)) return;
    const initial = window.setTimeout(() => void autoRefreshIcs(), 1500);
    const interval = window.setInterval(() => {
      if (document.visibilityState === "visible") void autoRefreshIcs();
    }, 30 * 60_000);
    const onVisible = () => {
      if (document.visibilityState === "visible") void autoRefreshIcs();
    };
    document.addEventListener("visibilitychange", onVisible);
    window.addEventListener("focus", onVisible);
    return () => {
      window.clearTimeout(initial);
      window.clearInterval(interval);
      document.removeEventListener("visibilitychange", onVisible);
      window.removeEventListener("focus", onVisible);
    };
  }, [settings.icsSources, autoRefreshIcs]);

  const removeIcsSource = useCallback((id: string) => {    setSettings((previous) => ({
      ...previous,
      icsSources: previous.icsSources.filter((source) => source.id !== id),
      events: previous.events.filter((event) => event.calendarId !== id),
    }));
  }, []);

  const exportTasksIcs = useCallback(
    (tasks: Task[]) => {
      const content = buildTasksIcs(tasks);
      if (!content.includes("BEGIN:VEVENT")) {
        throw new Error("Add a date to at least one open task before exporting.");
      }
      const blob = new Blob([content], { type: "text/calendar;charset=utf-8" });
      const url = URL.createObjectURL(blob);
      const anchor = document.createElement("a");
      anchor.href = url;
      anchor.download = `tempo-tasks-${todayKey()}.ics`;
      document.body.appendChild(anchor);
      anchor.click();
      anchor.remove();
      window.setTimeout(() => URL.revokeObjectURL(url), 1000);
      notify("Done! tasks exported as an .ics file", { tone: "success" });
    },
    [notify],
  );

  const sendTaskToGoogle = useCallback(
    async (task: Task) => {
      const currentToken = tokenRef.current;
      const current = settingsRef.current;
      if (!currentToken || currentToken.expiresAt <= Date.now()) {
        dropToken();
        throw new Error("Reconnect Google Calendar before sending tasks.");
      }
      if (!task.dueDate) throw new Error("Add a date to the task first.");
      if (task.source) {
        throw new Error("This task came from a calendar. Done! does not copy it back.");
      }
      const calendarId = current.googleWriteCalendarId;
      if (!calendarId) throw new Error("Choose a Google calendar for tasks first.");
      setTaskBusyId(task.id);
      setError(null);
      try {
        const existing = current.taskLinks[task.id] ?? null;
        const link = await createOrUpdateGoogleEvent(currentToken, calendarId, task, existing);
        const stamped: GoogleTaskLink = { ...link, taskUpdatedAt: task.updatedAt };
        setSettings((previous) => ({
          ...previous,
          taskLinks: { ...previous.taskLinks, [task.id]: stamped },
          googleLastError: null,
        }));
        notify(existing ? "Google Calendar copy updated" : "Task added to Google Calendar", {
          tone: "success",
        });
      } catch (cause) {
        const message = handleGoogleError(cause);
        throw new Error(message);
      } finally {
        setTaskBusyId(null);
      }
    },
    [dropToken, handleGoogleError, notify],
  );

  const removeTaskFromGoogle = useCallback(
    async (taskId: string) => {
      const currentToken = tokenRef.current;
      const current = settingsRef.current;
      const link = current.taskLinks[taskId];
      if (!link) return;
      if (!currentToken || currentToken.expiresAt <= Date.now()) {
        dropToken();
        throw new Error("Reconnect Google Calendar before changing task copies.");
      }
      setTaskBusyId(taskId);
      try {
        await deleteGoogleEvent(currentToken, link.calendarId, link.eventId);
        setSettings((previous) => {
          const taskLinks = { ...previous.taskLinks };
          delete taskLinks[taskId];
          return { ...previous, taskLinks };
        });
        notify("Google Calendar copy removed");
      } catch (cause) {
        const message = handleGoogleError(cause);
        throw new Error(message);
      } finally {
        setTaskBusyId(null);
      }
    },
    [dropToken, handleGoogleError, notify],
  );

  const isTaskLinked = useCallback(
    (taskId: string) => Boolean(settings.taskLinks[taskId]),
    [settings.taskLinks],
  );

  // One permanent task per event. Explicit links win. A changed provider id is
  // matched by calendar + series + occurrence, not by a similar title.
  const { taskByEvent, visibleEvents } = useMemo(() => {
    // Most task edits cannot affect an event. Return stable empty values so a
    // checkbox tap does not re-render every calendar consumer.
    if (settings.events.length === 0) {
      return { taskByEvent: NO_TASK_LINKS, visibleEvents: NO_EVENTS };
    }
    const linkedTaskIds = new Set(Object.values(settings.eventTaskLinks).map((link) => link.taskId));
    const hasLinkedTask = state.tasks.some(
      (task) => Boolean(task.source?.eventId) || linkedTaskIds.has(task.id),
    );
    if (!hasLinkedTask) {
      const dismissed = new Set(settings.dismissedEvents);
      return {
        taskByEvent: NO_TASK_LINKS,
        visibleEvents:
          dismissed.size > 0
            ? settings.events.filter((event) => !isEventDismissed(event, dismissed))
            : settings.events,
      };
    }

    const tasksById = new Map<string, Task>();
    const bySourceEvent = new Map<string, Task>();
    const bySourceIdentity = new Map<string, Task>();
    const byLinkIdentity = new Map<string, Task>();
    const legacyLinkMatchKeys = new Map<string, Task[]>();
    const legacyLinkDayKeys = new Map<string, Task[]>();

    state.tasks.forEach((task) => {
      tasksById.set(task.id, task);
      if (task.source?.eventId) bySourceEvent.set(task.source.eventId, task);
      const identity = sourceIdentityKey(task.source);
      if (identity) bySourceIdentity.set(identity, task);
    });

    Object.values(settings.eventTaskLinks).forEach((link) => {
      const task = tasksById.get(link.taskId);
      if (!task) return;
      const identity = linkIdentityKey(link);
      if (identity) {
        byLinkIdentity.set(identity, task);
        return;
      }
      // Links saved before stable ids existed. Keep them working, but only a
      // unique exact key may stand in for an event.
      const add = (map: Map<string, Task[]>, key: string) => {
        if (!key) return;
        const bucket = map.get(key) ?? [];
        if (!bucket.some((item) => item.id === task.id)) bucket.push(task);
        map.set(key, bucket);
      };
      if (link.matchKey) add(legacyLinkMatchKeys, link.matchKey);
      if (link.signature) add(legacyLinkDayKeys, link.signature);
    });

    const eventMatchCounts = new Map<string, number>();
    const eventDayCounts = new Map<string, number>();
    settings.events.forEach((event) => {
      const match = eventTaskKey(event);
      const day = canvasSignature(event);
      eventMatchCounts.set(match, (eventMatchCounts.get(match) ?? 0) + 1);
      eventDayCounts.set(day, (eventDayCounts.get(day) ?? 0) + 1);
    });

    const dismissed = new Set(settings.dismissedEvents);
    const map = new Map<string, Task>();
    settings.events.forEach((event) => {
      const directLink = settings.eventTaskLinks[event.id];
      const directTask = directLink ? tasksById.get(directLink.taskId) : undefined;
      if (directTask) {
        map.set(event.id, directTask);
        return;
      }
      const bySourceId = bySourceEvent.get(event.id);
      if (bySourceId) {
        map.set(event.id, bySourceId);
        return;
      }
      const identity = eventIdentityKey(event);
      if (identity) {
        const byIdentity = bySourceIdentity.get(identity) ?? byLinkIdentity.get(identity);
        if (byIdentity) {
          map.set(event.id, byIdentity);
          return;
        }
      }
      const matchKey = eventTaskKey(event);
      if ((eventMatchCounts.get(matchKey) ?? 0) === 1) {
        const candidates = legacyLinkMatchKeys.get(matchKey) ?? [];
        if (candidates.length === 1) {
          map.set(event.id, candidates[0]);
          return;
        }
      }
      const dayKey = canvasSignature(event);
      if ((eventDayCounts.get(dayKey) ?? 0) === 1) {
        const candidates = legacyLinkDayKeys.get(dayKey) ?? [];
        if (candidates.length === 1) map.set(event.id, candidates[0]);
      }
    });

    return {
      taskByEvent: map,
      visibleEvents: settings.events.filter(
        (event) => !isEventDismissed(event, dismissed) && !map.has(event.id),
      ),
    };
  }, [settings.events, settings.eventTaskLinks, settings.dismissedEvents, state.tasks]);

  const taskForEvent = useCallback(
    (eventId: string) => taskByEvent.get(eventId),
    [taskByEvent],
  );

  const convertEventToTask = useCallback(
    (event: ExternalEvent) => {
      // The event already has a task. Do not make a twin.
      if (taskByEvent.get(event.id) || convertingRef.current.has(event.id)) {
        notify("This event is already in your tasks.");
        return;
      }
      convertingRef.current.add(event.id);
      const task = makeTask({
        title: event.title,
        notes: plainText(event.notes ?? ""),
        dueDate: event.startDate,
        dueTime: event.allDay ? null : event.startTime,
        kind: event.isCanvas ? "assignment" : "task",
        source: sourceForEvent(event),
      });
      dispatch({ type: "task/add", task });
      setSettings((previous) => ({
        ...previous,
        convertedEventIds: [event.id, ...previous.convertedEventIds].slice(0, 5000),
        eventTaskLinks: {
          ...previous.eventTaskLinks,
          [event.id]: linkFromEvent(event, task.id),
        },
      }));
      notify(event.isCanvas ? "Assignment added to your tasks" : "Event added to your tasks", {
        tone: "success",
      });
    },
    [dispatch, notify, taskByEvent],
  );

  const dismissEvent = useCallback(
    (event: ExternalEvent) => {
      const keys = dismissalKeys(event);
      setSettings((previous) => ({
        ...previous,
        dismissedEvents: [...new Set([...previous.dismissedEvents, ...keys])].slice(-5000),
      }));
      notify("Event dismissed from Done!. It stays in its calendar.", {
        actionLabel: "Undo",
        onAction: () =>
          setSettings((previous) => ({
            ...previous,
            dismissedEvents: previous.dismissedEvents.filter((key) => !keys.includes(key)),
          })),
      });
    },
    [notify],
  );

  const isEventConverted = useCallback(
    (eventId: string) => taskByEvent.has(eventId),
    [taskByEvent],
  );

  const eventsOnDate = useCallback(
    (date: string) =>
      visibleEvents
        .filter((event) => event.startDate <= date && event.endDate >= date)
        .sort(compareEvents),
    [visibleEvents],
  );

  const upcomingEvents = useCallback(
    (days = 30, limit = 12) => {
      const start = todayKey();
      const end = addDays(start, days);
      return visibleEvents
        .filter((event) => event.endDate >= start && event.startDate <= end)
        .sort(compareEvents)
        .slice(0, limit);
    },
    [visibleEvents],
  );

  // Optional one-way copy. It runs only after the user turns it on, and it
  // never changes the original Done! task from Google.
  useEffect(() => {
    if (
      !settings.googleAddTasks ||
      !settings.googleWriteCalendarId ||
      status !== "connected" ||
      !token
    ) {
      return;
    }
    const writeCalendarId = settings.googleWriteCalendarId;
    const links = settings.taskLinks;
    // An imported task already exists as a calendar event. Never copy it back.
    const linkedTaskIds = new Set(
      Object.values(settings.eventTaskLinks).map((link) => link.taskId),
    );
    const pending = state.tasks.filter(
      (task) =>
        task.status !== "done" &&
        Boolean(task.dueDate) &&
        !task.source &&
        !linkedTaskIds.has(task.id) &&
        links[task.id]?.taskUpdatedAt !== task.updatedAt,
    );
    if (pending.length === 0) return;

    const timer = window.setTimeout(async () => {
      const currentToken = tokenRef.current;
      if (!currentToken || !settingsRef.current.googleAddTasks) return;
      setAutoTaskBusy(true);
      let failures = 0;
      for (const task of pending) {
        try {
          const existing = settingsRef.current.taskLinks[task.id] ?? null;
          const link = await createOrUpdateGoogleEvent(currentToken, writeCalendarId, task, existing);
          const stamped: GoogleTaskLink = { ...link, taskUpdatedAt: task.updatedAt };
          setSettings((previous) => ({
            ...previous,
            taskLinks: { ...previous.taskLinks, [task.id]: stamped },
          }));
        } catch (cause) {
          failures += 1;
          handleGoogleError(cause);
          break;
        }
      }
      setAutoTaskBusy(false);
      if (failures === 0) {
        setSettings((previous) => ({ ...previous, googleLastError: null }));
      }
    }, 1400);

    return () => window.clearTimeout(timer);
  }, [
    settings.googleAddTasks,
    settings.googleWriteCalendarId,
    settings.eventTaskLinks,
    status,
    token,
    state.tasks,
    handleGoogleError,
  ]);

  // Imported tasks stay connected to their event. A refresh can change an id,
  // move a date, or remove a Canvas item. This one effect keeps one Done! task
  // per external item and remembers when the user removes it from Done!.
  useEffect(() => {
    const current = settings;
    const linkedEntries = Object.entries(current.eventTaskLinks);
    if (current.events.length === 0 && linkedEntries.length === 0) return;

    const tasksById = new Map(state.tasks.map((task) => [task.id, task]));
    const eventById = new Map(current.events.map((event) => [event.id, event]));
    const dismissed = new Set(current.dismissedEvents);
    const nextLinks: Record<string, EventTaskLink> = { ...current.eventTaskLinks };
    const linkByTask = new Map<string, { eventId: string; link: EventTaskLink }>();
    linkedEntries.forEach(([eventId, link]) => {
      if (!linkByTask.has(link.taskId)) linkByTask.set(link.taskId, { eventId, link });
    });
    const dismissalAdds = new Set<string>();
    const taskPatches = new Map<string, Partial<Task>>();
    let linksDirty = false;

    const markDismissed = (keys: string[]) => {
      keys.forEach((key) => {
        if (!key || dismissed.has(key)) return;
        dismissed.add(key);
        dismissalAdds.add(key);
      });
    };
    const mergePatch = (taskId: string, patch: Partial<Task>) => {
      taskPatches.set(taskId, { ...(taskPatches.get(taskId) ?? {}), ...patch });
    };

    // Existing links: follow updates and remember a deleted Done! task.
    linkedEntries.forEach(([eventId, link]) => {
      const task = tasksById.get(link.taskId);
      if (!task) {
        // A task and its link are set in the same React update. A missing task
        // here is a deliberate deletion, so remember it before a sync returns.
        const event = eventById.get(eventId);
        markDismissed(event ? dismissalKeys(event) : dismissalKeysForLink(eventId, link));
        delete nextLinks[eventId];
        linksDirty = true;
        return;
      }
      const event = eventById.get(eventId);
      if (!event) return; // Outside the sync window. Keep the task and link.
      const nextLink = linkFromEvent(event, task.id, link);
      if (linkChanged(link, nextLink)) {
        nextLinks[eventId] = nextLink;
        linksDirty = true;
      }
      const patch = taskPatchFromEvent(event, link, task);
      if (patch) mergePatch(task.id, patch);
    });

    // A provider can change an event id. The stable calendar/series identity
    // still points at the same task. Move the link to the current id.
    current.events.forEach((event) => {
      const task = taskByEvent.get(event.id);
      if (!task) return;
      const direct = nextLinks[event.id];
      if (direct?.taskId === task.id) return;
      const previous = linkByTask.get(task.id);
      const nextLink = linkFromEvent(event, task.id, previous?.link);
      if (!direct || linkChanged(direct, nextLink)) linksDirty = true;
      nextLinks[event.id] = nextLink;
      if (previous && previous.eventId !== event.id && !eventById.has(previous.eventId)) {
        delete nextLinks[previous.eventId];
        linksDirty = true;
      }
      const patch = previous
        ? taskPatchFromEvent(event, previous.link, task)
        : taskPatchFromEvent(event, nextLink, task);
      if (patch) mergePatch(task.id, patch);
    });

    // Canvas assignments become normal Done! tasks on their due date. Only
    // today and later: an old term must not bury today's list. A deletion is
    // remembered, so a later refresh cannot bring the assignment back.
    const created: Task[] = [];
    if (current.canvasAutoTasks) {
      const linkEntries = Object.values(nextLinks);
      const signatures = new Set(linkEntries.map((link) => link.matchKey ?? link.signature));
      const legacySignatures = new Set(
        linkEntries.filter((link) => !link.matchKey).map((link) => link.signature),
      );
      const existingKeys = new Set(
        state.tasks.filter((task) => task.dueDate).map((task) => taskKey(task)),
      );
      const converted = new Set(current.convertedEventIds);
      const firstDay = todayKey();
      current.events.forEach((event) => {
        if (!event.isCanvas || !event.startDate || event.startDate < firstDay) return;
        const signature = canvasSignature(event);
        if (
          isEventDismissed(event, dismissed) ||
          nextLinks[event.id] ||
          converted.has(event.id) ||
          taskByEvent.has(event.id)
        ) {
          return;
        }
        if (
          signatures.has(eventTaskKey(event)) ||
          legacySignatures.has(signature) ||
          existingKeys.has(eventTaskKey(event)) ||
          canvasCreatedKeysRef.current.has(eventTaskKey(event))
        ) {
          return;
        }
        if (canvasCreatingRef.current.has(event.id)) return;
        canvasCreatingRef.current.add(event.id);
        const task = makeTask({
          title: event.title,
          notes: plainText(event.notes ?? ""),
          dueDate: event.startDate,
          dueTime: event.allDay ? null : event.startTime,
          listId: state.lists[0]?.id,
          kind: "assignment",
          source: sourceForEvent(event),
        });
        created.push(task);
        nextLinks[event.id] = linkFromEvent(event, task.id, undefined, "canvas");
        linksDirty = true;
        signatures.add(eventTaskKey(event));
        canvasCreatedKeysRef.current.add(eventTaskKey(event));
      });
    }

    if (linksDirty || dismissalAdds.size > 0) {
      setSettings((previous) => ({
        ...previous,
        eventTaskLinks: nextLinks,
        dismissedEvents: [...new Set([...previous.dismissedEvents, ...dismissalAdds])].slice(-5000),
      }));
    }
    taskPatches.forEach((patch, taskId) => {
      dispatch({ type: "task/update", id: taskId, patch });
    });
    created.forEach((task) => dispatch({ type: "task/add", task }));
  }, [settings, state.tasks, state.lists, dispatch, taskByEvent]);

  // A task can have an existing copy in another calendar. Keep the link so a
  // later update does not create an extra copy in that calendar.
  useEffect(() => {
    if (status !== "connected" || !token || !settings.googleWriteCalendarId) return;
    const missing = settings.googleSelectedIds.find(
      (id) => !settings.googleCalendars.some((calendar) => calendar.id === id),
    );
    if (!missing) return;
    setSettings((previous) => ({
      ...previous,
      googleSelectedIds: previous.googleSelectedIds.filter((id) => id !== missing),
    }));
  }, [settings.googleSelectedIds, settings.googleCalendars, settings.googleWriteCalendarId, status, token]);

  const setGoogleClientId = useCallback((clientId: string) => {
    setSettings((previous) => ({ ...previous, googleClientId: clientId.trim() }));
  }, []);

  const clearError = useCallback(() => setError(null), []);

  // Keep the context value stable when only tasks change. Without this, every
  // task toggle re-renders each calendar consumer.
  const value: CalendarContextValue = useMemo(
    () => ({
    settings,
    status,
    events: settings.events,
    visibleEvents,
    taskForEvent,
    error,
    busy,
    taskBusyId,
    autoTaskBusy,
    setGoogleClientId,
    connectGoogle,
    syncGoogle,
    disconnectGoogle,
    toggleGoogleCalendar,
    setGoogleWriteCalendar,
    setGoogleAddTasks,
    setCanvasAutoTasks,
    importIcsFile,
    importIcsUrl,
    refreshIcsSource,
    removeIcsSource,
    exportTasksIcs,
    eventsOnDate,
    upcomingEvents,
    sendTaskToGoogle,
    removeTaskFromGoogle,
    isTaskLinked,
    convertEventToTask,
    dismissEvent,
    isEventConverted,
    clearError,
    }),
    [
      settings,
      status,
      visibleEvents,
      taskForEvent,
      error,
      busy,
      taskBusyId,
      autoTaskBusy,
      setGoogleClientId,
      connectGoogle,
      syncGoogle,
      disconnectGoogle,
      toggleGoogleCalendar,
      setGoogleWriteCalendar,
      setGoogleAddTasks,
      setCanvasAutoTasks,
      importIcsFile,
      importIcsUrl,
      refreshIcsSource,
      removeIcsSource,
      exportTasksIcs,
      eventsOnDate,
      upcomingEvents,
      sendTaskToGoogle,
      removeTaskFromGoogle,
      isTaskLinked,
      convertEventToTask,
      dismissEvent,
      isEventConverted,
      clearError,
    ],
  );

  return <CalendarContext.Provider value={value}>{children}</CalendarContext.Provider>;
}

export function useCalendar(): CalendarContextValue {
  const context = useContext(CalendarContext);
  if (!context) throw new Error("useCalendar must be used inside CalendarProvider");
  return context;
}

export { DEFAULT_CALENDAR_SETTINGS };
