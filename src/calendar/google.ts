/**
 * Google Calendar browser client.
 *
 * Done! has no backend. This uses Google Identity Services to obtain a
 * short-lived access token. The token stays in memory; nothing here writes it
 * to LocalStorage, the repository, or the page. Tokens normally expire after
 * about one hour, so the UI must offer a reconnect action.
 */
import type { Task } from "../types";
import type { ExternalEvent, GoogleCalendarInfo, GoogleTaskLink } from "./types";
import { addDays, pad, toKey } from "../lib/date";

export interface GoogleToken {
  accessToken: string;
  expiresAt: number;
  scopes: string[];
}

export const GOOGLE_SCOPES = [
  "https://www.googleapis.com/auth/calendar.readonly",
  "https://www.googleapis.com/auth/calendar.events",
];

const GIS_SCRIPT_ID = "google-identity-script";
const GIS_SCRIPT_SRC = "https://accounts.google.com/gsi/client";
const API_ROOT = "https://www.googleapis.com/calendar/v3";

interface TokenResponse {
  access_token?: string;
  expires_in?: number | string;
  scope?: string;
  error?: string;
  error_description?: string;
}

interface TokenError {
  type?: string;
  message?: string;
}

interface TokenClient {
  requestAccessToken: (overrides?: { prompt?: string }) => void;
}

interface TokenClientConfig {
  client_id: string;
  scope: string;
  callback: (response: TokenResponse) => void;
  error_callback?: (error: TokenError) => void;
  ux_mode?: "popup" | "redirect";
  prompt?: "" | "none" | "consent" | "select_account";
  include_granted_scopes?: boolean;
}

interface GoogleOAuth2 {
  initTokenClient: (config: TokenClientConfig) => TokenClient;
}

declare global {
  interface Window {
    google?: {
      accounts?: {
        oauth2?: GoogleOAuth2;
      };
    };
  }
}

interface GoogleCalendarListResponse {
  items?: Array<{
    id?: string;
    summary?: string;
    summaryOverride?: string;
    description?: string;
    backgroundColor?: string;
    foregroundColor?: string;
    primary?: boolean;
    accessRole?: string;
  }>;
}

interface GoogleEventDateTime {
  date?: string;
  dateTime?: string;
  timeZone?: string;
}

interface GoogleEventAttendee {
  self?: boolean;
  responseStatus?: string;
}

interface GoogleEvent {
  id?: string;
  summary?: string;
  description?: string;
  location?: string;
  status?: string;
  htmlLink?: string;
  updated?: string;
  iCalUID?: string;
  recurringEventId?: string;
  originalStartTime?: GoogleEventDateTime;
  start?: GoogleEventDateTime;
  end?: GoogleEventDateTime;
  attendees?: GoogleEventAttendee[];
}

interface GoogleEventListResponse {
  items?: GoogleEvent[];
  nextPageToken?: string;
}

interface GoogleEventResponse {
  id?: string;
  htmlLink?: string;
  updated?: string;
}

interface GoogleErrorResponse {
  error?: {
    message?: string;
    status?: string;
    code?: number;
  };
}

class GoogleApiError extends Error {
  status: number;

  constructor(message: string, status: number) {
    super(message);
    this.name = "GoogleApiError";
    this.status = status;
  }
}

function isMissingEvent(error: unknown): boolean {
  return error instanceof GoogleApiError && (error.status === 404 || error.status === 410);
}

let scriptPromise: Promise<void> | null = null;

function friendlyGoogleError(message: string): Error {
  return new Error(message);
}

function authExpiredError(): Error {
  return friendlyGoogleError("Google Calendar access expired. Reconnect Google Calendar.");
}

function isExpired(token: GoogleToken): boolean {
  return !token.accessToken || token.expiresAt <= Date.now();
}

/**
 * Load the Google Identity Services script once. A second call reuses the
 * same promise, including after a failed load so the user can retry.
 */
export function loadGoogleIdentity(): Promise<void> {
  if (typeof window === "undefined") {
    return Promise.reject(friendlyGoogleError("Google Calendar is only available in the browser."));
  }
  if (window.google?.accounts?.oauth2) return Promise.resolve();
  if (scriptPromise) return scriptPromise;

  scriptPromise = new Promise<void>((resolve, reject) => {
    const existing = document.getElementById(GIS_SCRIPT_ID) as HTMLScriptElement | null;
    let settled = false;
    const timer = window.setTimeout(() => {
      finish(new Error("Google sign-in took too long to load. Check your connection and try again."));
    }, 15_000);

    const finish = (error?: Error) => {
      if (settled) return;
      settled = true;
      window.clearTimeout(timer);
      if (error) {
        scriptPromise = null;
        reject(error);
      } else {
        resolve();
      }
    };

    const script = existing ?? document.createElement("script");
    if (!existing) {
      script.id = GIS_SCRIPT_ID;
      script.src = GIS_SCRIPT_SRC;
      script.async = true;
      script.defer = true;
      script.addEventListener("load", () => {
        if (window.google?.accounts?.oauth2) finish();
        else finish(new Error("Google sign-in loaded but is not available."));
      });
      script.addEventListener("error", () => {
        finish(new Error("Could not load Google sign-in. Check your connection and try again."));
      });
      document.head.appendChild(script);
    } else {
      // The tag can exist before its load event runs, for example after a reload.
      const check = window.setInterval(() => {
        if (window.google?.accounts?.oauth2) {
          window.clearInterval(check);
          finish();
        }
      }, 100);
      script.addEventListener("load", () => {
        window.clearInterval(check);
        finish();
      });
      script.addEventListener("error", () => {
        window.clearInterval(check);
        finish(new Error("Could not load Google sign-in. Check your connection and try again."));
      });
    }
  });

  return scriptPromise;
}

function tokenErrorToMessage(error: TokenError): string {
  const type = error.type ?? "";
  if (type === "popup_closed" || type === "popup_closed_by_user") {
    return "Google sign-in was closed before it finished.";
  }
  if (type === "popup_failed_to_open") {
    return "The Google sign-in window did not open. Allow pop-ups, or open Done! in Safari and try again.";
  }
  if (type === "access_denied") return "Google Calendar access was not allowed.";
  if (type === "interaction_required") return "Google needs you to sign in again.";
  return error.message?.trim() || "Google sign-in did not finish. Try again.";
}

/**
 * Request a Google access token. The popup must be started by a user action on
 * iPhone Safari. In a Home Screen app, Google may reject the popup; the UI
 * should suggest opening Done! in Safari.
 */
export async function requestGoogleToken(
  clientId: string,
  options: { silent?: boolean } = {},
): Promise<GoogleToken> {
  const cleanClientId = clientId.trim();
  if (!cleanClientId) {
    throw friendlyGoogleError("Add a Google OAuth client ID first.");
  }
  await loadGoogleIdentity();
  const oauth2 = window.google?.accounts?.oauth2;
  if (!oauth2) throw friendlyGoogleError("Google sign-in is not available in this browser.");

  return new Promise<GoogleToken>((resolve, reject) => {
    let settled = false;
    const timer = window.setTimeout(() => {
      finish(friendlyGoogleError("Google sign-in timed out. Try again."));
    }, 120_000);

    const finish = (error?: Error, token?: GoogleToken) => {
      if (settled) return;
      settled = true;
      window.clearTimeout(timer);
      if (error) reject(error);
      else if (token) resolve(token);
    };

    let client: TokenClient;
    try {
      client = oauth2.initTokenClient({
        client_id: cleanClientId,
        scope: GOOGLE_SCOPES.join(" "),
        include_granted_scopes: true,
        ux_mode: "popup",
        prompt: options.silent ? "" : "select_account",
        callback: (response) => {
          if (response.error) {
            finish(
              friendlyGoogleError(
                response.error_description?.trim() ||
                  (response.error === "access_denied"
                    ? "Google Calendar access was not allowed."
                    : "Google sign-in did not finish. Try again."),
              ),
            );
            return;
          }
          if (!response.access_token) {
            finish(friendlyGoogleError("Google did not return an access token."));
            return;
          }
          const expiresIn = Number(response.expires_in);
          const safeExpiry = Number.isFinite(expiresIn) && expiresIn > 0 ? expiresIn : 3600;
          finish(undefined, {
            accessToken: response.access_token,
            expiresAt: Date.now() + Math.max(30, safeExpiry - 60) * 1000,
            scopes: response.scope ? response.scope.split(/\s+/).filter(Boolean) : [...GOOGLE_SCOPES],
          });
        },
        error_callback: (error) => {
          finish(friendlyGoogleError(tokenErrorToMessage(error)));
        },
      });
    } catch (error) {
      finish(error instanceof Error ? error : friendlyGoogleError("Google sign-in could not start."));
      return;
    }

    try {
      // A missing prompt lets Google reuse an existing consent when possible.
      client.requestAccessToken(options.silent ? { prompt: "" } : undefined);
    } catch (error) {
      finish(error instanceof Error ? error : friendlyGoogleError("Google sign-in could not start."));
    }
  });
}

async function readGoogleError(response: Response): Promise<string> {
  let message = "";
  try {
    const data = (await response.json()) as GoogleErrorResponse;
    message = data.error?.message?.trim() ?? "";
  } catch {
    // Some errors have no JSON body.
  }
  if (response.status === 401) return authExpiredError().message;
  if (response.status === 403) {
    return message
      ? `Google Calendar did not allow this request: ${message}`
      : "Google Calendar did not allow this request. Check the account's calendar permissions.";
  }
  if (response.status === 404) {
    return "That Google calendar could not be found. It may have been removed. Reconnect Google Calendar.";
  }
  if (response.status === 429) {
    return "Google Calendar is receiving too many requests. Wait a minute and try again.";
  }
  return message || `Google Calendar request failed (${response.status}).`;
}

const REQUEST_TIMEOUT_MS = 15_000;

async function fetchWithTimeout(input: RequestInfo | URL, init: RequestInit = {}): Promise<Response> {
  const controller = new AbortController();
  const timer = window.setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);
  try {
    return await fetch(input, { ...init, signal: controller.signal });
  } finally {
    window.clearTimeout(timer);
  }
}

async function googleFetch<T>(
  token: GoogleToken,
  path: string,
  init: RequestInit = {},
): Promise<T> {
  if (isExpired(token)) throw authExpiredError();
  let response: Response;
  try {
    response = await fetchWithTimeout(`${API_ROOT}${path}`, {
      ...init,
      headers: {
        Accept: "application/json",
        Authorization: `Bearer ${token.accessToken}`,
        ...(init.body ? { "Content-Type": "application/json" } : {}),
        ...(init.headers ?? {}),
      },
    });
  } catch {
    throw friendlyGoogleError("Could not reach Google Calendar. Check your connection and try again.");
  }
  if (!response.ok) {
    throw new GoogleApiError(await readGoogleError(response), response.status);
  }
  if (response.status === 204) return undefined as T;
  return (await response.json()) as T;
}

function cleanText(value: unknown, max = 4000): string | undefined {
  if (typeof value !== "string") return undefined;
  const trimmed = value.trim();
  if (!trimmed) return undefined;
  return trimmed.slice(0, max);
}

function localDateParts(date: Date): { date: string; time: string } {
  return {
    date: toKey(date),
    time: `${pad(date.getHours())}:${pad(date.getMinutes())}`,
  };
}

function eventEndParts(event: GoogleEvent, start: Date): { date: string; time: string } {
  const endValue = event.end?.dateTime;
  if (!endValue) {
    const fallback = new Date(start.getTime() + 30 * 60_000);
    return localDateParts(fallback);
  }
  const end = new Date(endValue);
  if (Number.isNaN(end.getTime())) return localDateParts(start);
  if (end.getTime() < start.getTime()) return localDateParts(start);
  return localDateParts(end);
}

function normalizeGoogleEvent(
  calendar: GoogleCalendarInfo,
  event: GoogleEvent,
): ExternalEvent | null {
  if (!event.id || event.status === "cancelled") return null;
  if (event.attendees?.some((person) => person.self && person.responseStatus === "declined")) {
    return null;
  }

  const allDay = Boolean(event.start?.date);
  if (allDay) {
    const startDate = event.start?.date;
    if (!startDate) return null;
    const exclusiveEnd = event.end?.date;
    const recurring = Boolean(event.recurringEventId || event.originalStartTime);
    return {
      id: `google-${calendar.id}-${event.id}`,
      source: "google",
      calendarId: calendar.id,
      calendarName: calendar.summary,
      title: cleanText(event.summary, 500) ?? "(No title)",
      notes: cleanText(event.description),
      location: cleanText(event.location, 500),
      startDate,
      startTime: null,
      endDate: exclusiveEnd && exclusiveEnd > startDate ? addDays(exclusiveEnd, -1) : startDate,
      endTime: null,
      allDay: true,
      seriesId: event.recurringEventId ?? event.iCalUID ?? event.id,
      occurrenceId: recurring
        ? event.originalStartTime?.date ?? event.originalStartTime?.dateTime ?? `${startDate}|allday`
        : undefined,
      recurring,
      color: calendar.backgroundColor,
      url: event.htmlLink,
      updatedAt: event.updated,
    };
  }

  const startValue = event.start?.dateTime;
  if (!startValue) return null;
  const start = new Date(startValue);
  if (Number.isNaN(start.getTime())) return null;
  const startParts = localDateParts(start);
  const endParts = eventEndParts(event, start);
  const recurring = Boolean(event.recurringEventId || event.originalStartTime);
  return {
    id: `google-${calendar.id}-${event.id}`,
    source: "google",
    calendarId: calendar.id,
    calendarName: calendar.summary,
    title: cleanText(event.summary, 500) ?? "(No title)",
    notes: cleanText(event.description),
    location: cleanText(event.location, 500),
    startDate: startParts.date,
    startTime: startParts.time,
    endDate: endParts.date,
    endTime: endParts.time,
    allDay: false,
    seriesId: event.recurringEventId ?? event.iCalUID ?? event.id,
    occurrenceId: recurring
      ? event.originalStartTime?.dateTime ?? event.originalStartTime?.date ?? `${startParts.date}|${startParts.time}`
      : undefined,
    recurring,
    color: calendar.backgroundColor,
    url: event.htmlLink,
    updatedAt: event.updated,
  };
}

export async function fetchGoogleCalendars(token: GoogleToken): Promise<GoogleCalendarInfo[]> {
  const data = await googleFetch<GoogleCalendarListResponse>(
    token,
    "/users/me/calendarList?minAccessRole=reader&maxResults=250",
  );
  const seen = new Set<string>();
  const calendars: GoogleCalendarInfo[] = [];
  for (const item of data.items ?? []) {
    if (!item.id || !item.summary || seen.has(item.id)) continue;
    seen.add(item.id);
    calendars.push({
      id: item.id,
      summary: item.summaryOverride?.trim() || item.summary,
      description: cleanText(item.description, 1000),
      backgroundColor: item.backgroundColor,
      foregroundColor: item.foregroundColor,
      primary: Boolean(item.primary),
      accessRole: item.accessRole ?? "reader",
    });
  }
  return calendars;
}

export async function fetchGoogleEvents(
  token: GoogleToken,
  calendar: GoogleCalendarInfo,
  timeMinIso: string,
  timeMaxIso: string,
): Promise<ExternalEvent[]> {
  const events = new Map<string, ExternalEvent>();
  let pageToken: string | undefined;
  let page = 0;

  do {
    const params = new URLSearchParams({
      timeMin: timeMinIso,
      timeMax: timeMaxIso,
      singleEvents: "true",
      orderBy: "startTime",
      showDeleted: "false",
      maxResults: "2500",
    });
    if (pageToken) params.set("pageToken", pageToken);
    const data = await googleFetch<GoogleEventListResponse>(
      token,
      `/calendars/${encodeURIComponent(calendar.id)}/events?${params.toString()}`,
    );
    for (const item of data.items ?? []) {
      const event = normalizeGoogleEvent(calendar, item);
      if (event) events.set(event.id, event);
    }
    pageToken = data.nextPageToken;
    page += 1;
  } while (pageToken && page < 3);

  return [...events.values()];
}

function linkFromEvent(
  calendarId: string,
  event: GoogleEventResponse,
  fallbackId?: string,
): GoogleTaskLink | null {
  const eventId = event.id ?? fallbackId;
  if (!eventId) return null;
  return {
    calendarId,
    eventId,
    htmlLink: event.htmlLink,
    updatedAt: new Date().toISOString(),
  };
}

export async function findGoogleTaskEvent(
  token: GoogleToken,
  calendarId: string,
  taskId: string,
): Promise<GoogleTaskLink | null> {
  const params = new URLSearchParams({
    privateExtendedProperty: `tempoTaskId=${taskId}`,
    maxResults: "1",
    showDeleted: "false",
  });
  const data = await googleFetch<GoogleEventListResponse>(
    token,
    `/calendars/${encodeURIComponent(calendarId)}/events?${params.toString()}`,
  );
  const existing = data.items?.find((event) => event.status !== "cancelled" && event.id);
  return existing ? linkFromEvent(calendarId, existing) : null;
}

function addMinutes(date: Date, minutes: number): Date {
  return new Date(date.getTime() + minutes * 60_000);
}

function taskEventBody(task: Task): Record<string, unknown> {
  if (!task.dueDate) throw friendlyGoogleError("Add a date to the task first.");

  let start: Record<string, string>;
  let end: Record<string, string>;
  if (task.dueTime) {
    const [hour, minute] = task.dueTime.split(":").map(Number);
    const startDate = new Date(
      Number(task.dueDate.slice(0, 4)),
      Number(task.dueDate.slice(5, 7)) - 1,
      Number(task.dueDate.slice(8, 10)),
      Number.isFinite(hour) ? hour : 0,
      Number.isFinite(minute) ? minute : 0,
      0,
      0,
    );
    const endDate = addMinutes(startDate, 30);
    const timeZone = Intl.DateTimeFormat().resolvedOptions().timeZone;
    start = {
      dateTime: `${toKey(startDate)}T${pad(startDate.getHours())}:${pad(startDate.getMinutes())}:00`,
      timeZone,
    };
    end = {
      dateTime: `${toKey(endDate)}T${pad(endDate.getHours())}:${pad(endDate.getMinutes())}:00`,
      timeZone,
    };
  } else {
    start = { date: task.dueDate };
    end = { date: addDays(task.dueDate, 1) };
  }

  const description = [task.notes.trim(), "Added from Done!."].filter(Boolean).join("\n\n");
  const body: Record<string, unknown> = {
    summary: task.title.trim() || "Done! task",
    description,
    start,
    end,
    extendedProperties: { private: { tempoTaskId: task.id } },
  };
  if (task.reminder !== null && Number.isFinite(task.reminder)) {
    body.reminders = {
      useDefault: false,
      overrides: [{ method: "popup", minutes: Math.max(0, Math.round(task.reminder)) }],
    };
  }
  return body;
}

async function patchGoogleTaskEvent(
  token: GoogleToken,
  calendarId: string,
  eventId: string,
  task: Task,
): Promise<GoogleTaskLink> {
  const data = await googleFetch<GoogleEventResponse>(
    token,
    `/calendars/${encodeURIComponent(calendarId)}/events/${encodeURIComponent(eventId)}?sendUpdates=none`,
    { method: "PATCH", body: JSON.stringify(taskEventBody(task)) },
  );
  const link = linkFromEvent(calendarId, data, eventId);
  if (!link) throw friendlyGoogleError("Google did not return the updated event.");
  return link;
}

/**
 * Create the task event, or update it when a link already exists. Before a
 * create, Google is searched by `tempoTaskId` so a lost local link does not
 * produce a duplicate.
 */
export async function createOrUpdateGoogleEvent(
  token: GoogleToken,
  calendarId: string,
  task: Task,
  existing: GoogleTaskLink | null = null,
): Promise<GoogleTaskLink> {
  if (!calendarId) throw friendlyGoogleError("Choose a Google calendar for Done! tasks.");
  if (existing && existing.calendarId === calendarId) {
    try {
      return await patchGoogleTaskEvent(token, calendarId, existing.eventId, task);
    } catch (error) {
      // The copy may have been deleted in Google Calendar. Fall through and
      // look it up again before creating a replacement.
      if (!isMissingEvent(error)) throw error;
    }
  }

  const found = await findGoogleTaskEvent(token, calendarId, task.id);
  if (found) return patchGoogleTaskEvent(token, calendarId, found.eventId, task);

  const data = await googleFetch<GoogleEventResponse>(
    token,
    `/calendars/${encodeURIComponent(calendarId)}/events?sendUpdates=none`,
    { method: "POST", body: JSON.stringify(taskEventBody(task)) },
  );
  const link = linkFromEvent(calendarId, data);
  if (!link) throw friendlyGoogleError("Google did not return the new event.");
  return link;
}

export async function deleteGoogleEvent(
  token: GoogleToken,
  calendarId: string,
  eventId: string,
): Promise<void> {
  if (isExpired(token)) throw authExpiredError();
  let response: Response;
  try {
    response = await fetchWithTimeout(
      `${API_ROOT}/calendars/${encodeURIComponent(calendarId)}/events/${encodeURIComponent(eventId)}?sendUpdates=none`,
      {
        method: "DELETE",
        headers: { Authorization: `Bearer ${token.accessToken}` },
      },
    );
  } catch {
    throw friendlyGoogleError("Could not reach Google Calendar. Check your connection and try again.");
  }
  // Already gone is the result we wanted.
  if (response.status === 404 || response.status === 410) return;
  if (!response.ok) throw friendlyGoogleError(await readGoogleError(response));
}

export async function revokeGoogleToken(token: GoogleToken): Promise<void> {
  if (!token.accessToken) return;
  try {
    await fetchWithTimeout(`https://oauth2.googleapis.com/revoke?token=${encodeURIComponent(token.accessToken)}`, {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
    });
  } catch {
    // Local disconnect must still succeed when the network is unavailable.
  }
}
