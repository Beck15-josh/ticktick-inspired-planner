// Lightweight .ics reader and task exporter.
//
// Limits:
// - Repeats support DAILY, WEEKLY (BYDAY), MONTHLY (BYMONTHDAY/BYDAY), and
//   YEARLY rules with INTERVAL, COUNT, UNTIL, WKST, and EXDATE.
// - TZID values are read as wall-clock local time. A VTIMEZONE definition is
//   not applied, so an event made in another timezone can shift after travel.
// - Repeats are expanded inside the requested date range, with a 5,000
//   occurrence cap per calendar. Other repeat rules fall back to one event.
// - Apple Calendar has no browser API. This file imports exported .ics files.

import type { Task } from "../types";
import { addDays, diffDays, fromKey, pad, toKey } from "../lib/date";
import type { ExternalEvent, IcsParseOptions, IcsParseResult } from "./types";

const MAX_EVENTS = 5000;
const MAX_DAYS_TO_SCAN = 40_000;
const MAX_TITLE = 500;
const MAX_NOTES = 4000;
const MAX_WARNINGS = 8;
const DAY_MS = 86_400_000;

interface IcsProperty {
  name: string;
  params: Record<string, string>;
  value: string;
}

interface IcsDate {
  allDay: boolean;
  date: string;
  time: string | null;
  ms: number;
}

interface ParsedEvent {
  uid: string;
  summary: string;
  description: string;
  location: string;
  start: IcsDate;
  endDate: string;
  endTime: string | null;
  allDay: boolean;
  rrule: RepeatRule | null;
  exdates: Set<string>;
  updatedAt?: string;
}

interface RepeatRule {
  freq: "DAILY" | "WEEKLY" | "MONTHLY" | "YEARLY";
  interval: number;
  count: number | null;
  until: string | null;
  byDay: { day: number; ordinal: number | null }[];
  byMonthDay: number[];
  byMonth: number[];
  weekStartsOn: 0 | 1;
  unsupported: string | null;
}

function unfold(text: string): string {
  return text.replace(/\r\n?/g, "\n").replace(/\n[ \t]/g, "");
}

function findColon(line: string): number {
  let quoted = false;
  for (let index = 0; index < line.length; index += 1) {
    const char = line[index];
    if (char === '"') quoted = !quoted;
    else if (char === ":" && !quoted) return index;
  }
  return -1;
}

function splitProperty(line: string): IcsProperty | null {
  const colon = findColon(line);
  if (colon <= 0) return null;
  const head = line.slice(0, colon);
  const value = line.slice(colon + 1);
  const parts = head.split(";");
  const name = (parts.shift() ?? "").toUpperCase();
  if (!name) return null;
  const params: Record<string, string> = {};
  parts.forEach((part) => {
    const eq = part.indexOf("=");
    if (eq < 0) return;
    const key = part.slice(0, eq).toUpperCase();
    const raw = part.slice(eq + 1);
    params[key] = raw.replace(/^"|"$/g, "");
  });
  return { name, params, value };
}

function propertyValue(event: IcsProperty[], name: string): string | null {
  return event.find((item) => item.name === name)?.value ?? null;
}

function allProperties(event: IcsProperty[], name: string): IcsProperty[] {
  return event.filter((item) => item.name === name);
}

function unescapeText(value: string): string {
  return value
    .replace(/\\n/gi, "\n")
    .replace(/\\,/g, ",")
    .replace(/\\;/g, ";")
    .replace(/\\\\/g, "\\")
    .trim();
}

function cleanText(value: string, max: number): string {
  const clean = unescapeText(value).replace(/\u0000/g, "").replace(/\r/g, "");
  return clean.length > max ? `${clean.slice(0, max - 1)}…` : clean;
}

function parseDate(value: string, params: Record<string, string>): IcsDate | null {
  const raw = value.trim().replace(/^"|"$/g, "");
  const isDate = (params.VALUE ?? "").toUpperCase() === "DATE" || /^\d{8}$/.test(raw);
  if (isDate) {
    const match = raw.match(/^(\d{4})(\d{2})(\d{2})$/);
    if (!match) return null;
    const [, year, month, day] = match;
    const date = new Date(Number(year), Number(month) - 1, Number(day));
    if (Number.isNaN(date.getTime()) || date.getMonth() !== Number(month) - 1) return null;
    const key = toKey(date);
    return { allDay: true, date: key, time: null, ms: fromKey(key).getTime() };
  }

  const match = raw.match(/^(\d{4})(\d{2})(\d{2})T(\d{2})(\d{2})(\d{2})?(Z)?$/i);
  if (!match) return null;
  const [, year, month, day, hour, minute, second = "0", utc] = match;
  const y = Number(year);
  const m = Number(month) - 1;
  const d = Number(day);
  const h = Number(hour);
  const min = Number(minute);
  const sec = Number(second);
  if (m < 0 || m > 11 || d < 1 || d > 31 || h > 23 || min > 59 || sec > 59) return null;

  const display = utc
    ? new Date(Date.UTC(y, m, d, h, min, sec))
    : new Date(y, m, d, h, min, sec);
  if (Number.isNaN(display.getTime())) return null;
  return {
    allDay: false,
    date: toKey(display),
    time: `${pad(display.getHours())}:${pad(display.getMinutes())}`,
    // Keep a local timestamp so durations stay correct after a UTC value is
    // converted into the viewer's date and time.
    ms: display.getTime(),
  };
}

function parseDurationMs(value: string): number | null {
  const match = value.trim().match(/^P(?:(\d+)W)?(?:(\d+)D)?(?:T(?:(\d+)H)?(?:(\d+)M)?(?:(\d+)S)?)?$/i);
  if (!match) return null;
  const [, weeks = "0", days = "0", hours = "0", minutes = "0", seconds = "0"] = match;
  return (
    Number(weeks) * 7 * DAY_MS +
    Number(days) * DAY_MS +
    Number(hours) * 3_600_000 +
    Number(minutes) * 60_000 +
    Number(seconds) * 1000
  );
}

function parseAllDayDuration(value: string): number | null {
  const match = value.trim().match(/^P(?:(\d+)W)?(?:(\d+)D)?/i);
  if (!match) return null;
  const weeks = Number(match[1] ?? 0);
  const days = Number(match[2] ?? 0);
  const total = weeks * 7 + days;
  return total > 0 ? total : null;
}

function parseUntil(value: string, params: Record<string, string>): string | null {
  const parsed = parseDate(value, params);
  return parsed?.date ?? null;
}

function parseRepeat(value: string): RepeatRule | null {
  if (!value.trim()) return null;
  const parts = new Map<string, string>();
  value.split(";").forEach((part) => {
    const eq = part.indexOf("=");
    if (eq > 0) parts.set(part.slice(0, eq).toUpperCase(), part.slice(eq + 1).toUpperCase());
  });
  const freq = parts.get("FREQ");
  if (freq !== "DAILY" && freq !== "WEEKLY" && freq !== "MONTHLY" && freq !== "YEARLY") {
    return null;
  }
  const dayNames: Record<string, number> = {
    SU: 0,
    MO: 1,
    TU: 2,
    WE: 3,
    TH: 4,
    FR: 5,
    SA: 6,
  };
  const byDay = (parts.get("BYDAY") ?? "")
    .split(",")
    .map((token) => {
      const match = token.trim().match(/^([+-]?\d+)?([A-Z]{2})$/);
      if (!match || dayNames[match[2]] === undefined) return null;
      return {
        day: dayNames[match[2]],
        ordinal: match[1] ? Number(match[1]) : null,
      };
    })
    .filter((item): item is { day: number; ordinal: number | null } => item !== null);
  const intList = (key: string) =>
    (parts.get(key) ?? "")
      .split(",")
      .map((item) => Number(item))
      .filter((item) => Number.isFinite(item) && item !== 0);
  const unsupported =
    ["BYSETPOS", "BYYEARDAY", "BYWEEKNO"].find((key) => parts.has(key)) ?? null;
  const interval = Math.max(1, Math.min(100, Number(parts.get("INTERVAL") ?? 1) || 1));
  const count = parts.has("COUNT") ? Math.max(1, Number(parts.get("COUNT"))) : null;
  return {
    freq,
    interval,
    count: Number.isFinite(count) ? count : null,
    until: null,
    byDay,
    byMonthDay: intList("BYMONTHDAY"),
    byMonth: intList("BYMONTH"),
    weekStartsOn: parts.get("WKST") === "SU" ? 0 : 1,
    unsupported,
  };
}

function startOfWeek(key: string, weekStartsOn: 0 | 1): string {
  const day = fromKey(key).getDay();
  const offset = (day - weekStartsOn + 7) % 7;
  return addDays(key, -offset);
}

function weekdayKey(key: string): number {
  return fromKey(key).getDay();
}

function monthIndex(key: string): number {
  const [year, month] = key.split("-").map(Number);
  return year * 12 + month - 1;
}

function daysInMonth(year: number, monthIndexValue: number): number {
  return new Date(year, monthIndexValue + 1, 0).getDate();
}

function nthWeekdayOfMonth(key: string, weekday: number, ordinal: number): boolean {
  const [year, month] = key.split("-").map(Number);
  const day = fromKey(key).getDate();
  const total = daysInMonth(year, month - 1);
  if (ordinal > 0) {
    const firstWeekday = new Date(year, month - 1, 1).getDay();
    const first = 1 + ((weekday - firstWeekday + 7) % 7);
    return day === first + (ordinal - 1) * 7;
  }
  const lastWeekday = new Date(year, month - 1, total).getDay();
  const last = total - ((lastWeekday - weekday + 7) % 7);
  return day === last + (ordinal + 1) * 7;
}

function dayMatches(rule: RepeatRule, start: string, cursor: string): boolean {
  const day = weekdayKey(cursor);
  const monthDay = fromKey(cursor).getDate();
  const year = Number(cursor.slice(0, 4));
  const month = Number(cursor.slice(5, 7));
  const baseYear = Number(start.slice(0, 4));
  const baseMonth = Number(start.slice(5, 7));
  const baseDay = fromKey(start).getDate();
  const baseWeekday = weekdayKey(start);

  if (rule.freq === "DAILY") {
    return diffDays(start, cursor) % rule.interval === 0;
  }

  if (rule.freq === "WEEKLY") {
    const weekDiff = diffDays(
      startOfWeek(start, rule.weekStartsOn),
      startOfWeek(cursor, rule.weekStartsOn),
    ) / 7;
    const weekdayOk =
      rule.byDay.length > 0
        ? rule.byDay.some((item) => item.day === day)
        : day === baseWeekday;
    return weekDiff % rule.interval === 0 && weekdayOk;
  }

  if (rule.freq === "MONTHLY") {
    const diff = monthIndex(cursor) - monthIndex(start);
    if (diff % rule.interval !== 0) return false;
    if (rule.byMonth.length > 0 && !rule.byMonth.includes(month)) return false;
    if (rule.byMonthDay.length > 0) {
      const total = daysInMonth(year, month - 1);
      const matchesDay = rule.byMonthDay.some((value) => {
        const wanted = value < 0 ? total + value + 1 : value;
        return monthDay === wanted;
      });
      if (!matchesDay) return false;
    } else if (rule.byDay.length > 0) {
      const ordinalMatch = rule.byDay.some((item) => {
        if (item.day !== day) return false;
        return item.ordinal === null || nthWeekdayOfMonth(cursor, day, item.ordinal);
      });
      if (!ordinalMatch) return false;
    } else if (monthDay !== baseDay) {
      return false;
    }
    return true;
  }

  const yearDiff = year - baseYear;
  if (yearDiff % rule.interval !== 0) return false;
  if (rule.byMonth.length > 0 && !rule.byMonth.includes(month)) return false;
  if (rule.byMonth.length === 0 && month !== baseMonth) return false;
  if (rule.byMonthDay.length > 0) {
    const total = daysInMonth(year, month - 1);
    return rule.byMonthDay.some((value) => monthDay === (value < 0 ? total + value + 1 : value));
  }
  if (rule.byDay.length > 0) {
    return rule.byDay.some((item) => item.day === day && (item.ordinal === null || nthWeekdayOfMonth(cursor, day, item.ordinal)));
  }
  return monthDay === baseDay;
}

function hash(value: string): string {
  let result = 2166136261;
  for (let index = 0; index < value.length; index += 1) {
    result ^= value.charCodeAt(index);
    result = Math.imul(result, 16777619);
  }
  return (result >>> 0).toString(36);
}

function safeId(value: string): string {
  return value.replace(/[^a-zA-Z0-9_-]/g, "-").slice(0, 80) || "event";
}

function stampDate(value: string | null | undefined): string | undefined {
  if (!value) return undefined;
  const parsed = parseDate(value, {});
  return parsed ? new Date(parsed.ms).toISOString() : undefined;
}

function parseEvent(properties: IcsProperty[]): ParsedEvent | null {
  const status = (propertyValue(properties, "STATUS") ?? "").toUpperCase();
  if (status === "CANCELLED") return null;

  const startProperty = properties.find((item) => item.name === "DTSTART");
  if (!startProperty) return null;
  const start = parseDate(startProperty.value, startProperty.params);
  if (!start) return null;

  const summary = cleanText(propertyValue(properties, "SUMMARY") ?? "(No title)", MAX_TITLE);
  if (!summary.trim()) return null;
  const uid = cleanText(propertyValue(properties, "UID") ?? hash(`${summary}-${start.date}-${start.time ?? "allday"}`), 200);
  const description = cleanText(propertyValue(properties, "DESCRIPTION") ?? "", MAX_NOTES);
  const location = cleanText(propertyValue(properties, "LOCATION") ?? "", 500);

  const endProperty = properties.find((item) => item.name === "DTEND");
  const durationProperty = propertyValue(properties, "DURATION");
  let endDate = start.date;
  let endTime = start.time;
  let allDay = start.allDay;

  if (endProperty) {
    const end = parseDate(endProperty.value, endProperty.params);
    if (end) {
      allDay = start.allDay && end.allDay;
      endDate = end.allDay ? addDays(end.date, -1) : end.date;
      endTime = end.allDay ? null : end.time;
    }
  } else if (durationProperty) {
    if (start.allDay) {
      const days = parseAllDayDuration(durationProperty);
      if (days) endDate = addDays(start.date, days - 1);
    } else {
      const ms = parseDurationMs(durationProperty);
      if (ms !== null) {
        const end = new Date(start.ms + ms);
        endDate = toKey(end);
        endTime = `${pad(end.getHours())}:${pad(end.getMinutes())}`;
      }
    }
  }

  if (diffDays(start.date, endDate) < 0) {
    endDate = start.date;
    endTime = start.time;
  }

  const rruleValue = propertyValue(properties, "RRULE");
  let rrule = rruleValue ? parseRepeat(rruleValue) : null;
  if (rrule) {
    const untilProperty = properties.find((item) => item.name === "RRULE")?.value.match(/UNTIL=([^;]+)/i);
    if (untilProperty) rrule.until = untilProperty[1] ? parseUntil(untilProperty[1], {}) : null;
  }

  const exdates = new Set<string>();
  allProperties(properties, "EXDATE").forEach((property) => {
    property.value.split(",").forEach((value) => {
      const parsed = parseDate(value, property.params);
      if (parsed) exdates.add(`${parsed.date}|${parsed.time ?? "allday"}`);
    });
  });

  const stamp = propertyValue(properties, "DTSTAMP") ?? propertyValue(properties, "LAST-MODIFIED");
  return {
    uid,
    summary,
    description,
    location,
    start,
    endDate,
    endTime,
    allDay,
    rrule,
    exdates,
    updatedAt: stampDate(stamp),
  };
}

function occurrenceEvents(
  event: ParsedEvent,
  options: IcsParseOptions,
  warnings: Set<string>,
): ExternalEvent[] {
  const occurrenceStart = new Date(fromKey(event.start.date));
  const startMinutes = event.start.time
    ? Number(event.start.time.slice(0, 2)) * 60 + Number(event.start.time.slice(3, 5))
    : 0;
  occurrenceStart.setHours(Math.floor(startMinutes / 60), startMinutes % 60, 0, 0);
  const endMs = event.start.allDay
    ? fromKey(event.endDate).getTime()
    : (() => {
        if (!event.endTime) return occurrenceStart.getTime();
        const date = fromKey(event.endDate);
        const [hours, minutes] = event.endTime.split(":").map(Number);
        date.setHours(hours, minutes, 0, 0);
        return date.getTime();
      })();
  const durationMs = Math.max(0, endMs - event.start.ms);
  const allDaySpan = Math.max(1, diffDays(event.start.date, event.endDate) + 1);
  const result: ExternalEvent[] = [];
  const add = (date: string, time: string | null) => {
    const key = `${date}|${time ?? "allday"}`;
    if (event.exdates.has(key)) return;
    const endDate = event.allDay
      ? addDays(date, allDaySpan - 1)
      : (() => {
          if (!event.start.time) return date;
          const start = fromKey(date);
          const [hours, minutes] = event.start.time.split(":").map(Number);
          start.setHours(hours, minutes, 0, 0);
          const end = new Date(start.getTime() + durationMs);
          return toKey(end);
        })();
    const endTime = event.allDay
      ? null
      : (() => {
          if (!event.endTime) return event.start.time;
          const start = fromKey(date);
          const [hours, minutes] = event.start.time?.split(":").map(Number) ?? [0, 0];
          start.setHours(hours, minutes, 0, 0);
          const end = new Date(start.getTime() + durationMs);
          return `${pad(end.getHours())}:${pad(end.getMinutes())}`;
        })();
    result.push({
      id: `ics-${safeId(options.sourceId)}-${safeId(event.uid)}-${date}-${time ? time.replace(":", "") : "allday"}`,
      source: "ics",
      calendarId: options.sourceId,
      calendarName: options.fallbackName,
      title: event.summary,
      notes: event.description || undefined,
      location: event.location || undefined,
      startDate: date,
      startTime: time,
      endDate,
      endTime,
      allDay: event.allDay,
      seriesId: event.uid,
      occurrenceId: event.rrule ? `${date}|${time ?? "allday"}` : undefined,
      recurring: Boolean(event.rrule),
      color: options.color,
      url: undefined,
      updatedAt: event.updatedAt,
    });
  };

  if (!event.rrule) {
    if (event.start.date <= options.rangeEnd && event.endDate >= options.rangeStart) {
      add(event.start.date, event.start.time);
    }
    return result;
  }

  if (event.rrule.unsupported) {
    warnings.add(`A repeat rule used an unsupported option (${event.rrule.unsupported}). Only its first date was imported.`);
    add(event.start.date, event.start.time);
    return result;
  }

  let count = 0;
  let scanned = 0;
  let cursor = event.start.date;
  const until = event.rrule.until;
  let capped = false;
  while (cursor <= options.rangeEnd) {
    if (scanned >= MAX_DAYS_TO_SCAN) {
      warnings.add("A repeating event was too long to scan completely.");
      break;
    }
    if (until && cursor > until) break;
    const matches = dayMatches(event.rrule, event.start.date, cursor);
    if (matches) {
      count += 1;
      if (cursor >= options.rangeStart) {
        add(cursor, event.start.time);
      }
      if (event.rrule.count !== null && count >= event.rrule.count) break;
      if (result.length >= MAX_EVENTS) {
        capped = true;
        break;
      }
    }
    cursor = addDays(cursor, 1);
    scanned += 1;
  }
  if (capped) warnings.add(`Some repeats were not imported because the ${MAX_EVENTS} event limit was reached.`);
  return result;
}

export function parseIcs(text: string, options: IcsParseOptions): IcsParseResult {
  const warnings = new Set<string>();
  const name = { value: options.fallbackName };
  const blocks: IcsProperty[][] = [];
  const lines = unfold(text).split("\n");
  let current: IcsProperty[] | null = null;

  lines.forEach((line) => {
    const trimmed = line.trimEnd();
    if (!trimmed.trim()) return;
    if (/^BEGIN:VEVENT$/i.test(trimmed)) {
      current = [];
      return;
    }
    if (/^END:VEVENT$/i.test(trimmed)) {
      if (current) blocks.push(current);
      current = null;
      return;
    }
    const nonEventProperty = current ? null : splitProperty(trimmed);
    if (nonEventProperty?.name === "X-WR-CALNAME" && nonEventProperty.value) {
      name.value = cleanText(nonEventProperty.value, 200) || options.fallbackName;
    }
    if (current) {
      const property = splitProperty(trimmed);
      if (property) current.push(property);
    }
  });

  const events = new Map<string, ExternalEvent>();
  let skipped = 0;
  blocks.forEach((block) => {
    const parsed = parseEvent(block);
    if (!parsed) {
      skipped += 1;
      return;
    }
    const occurrences = occurrenceEvents(parsed, { ...options, fallbackName: name.value }, warnings);
    if (occurrences.length === 0) skipped += 1;
    occurrences.forEach((event) => {
      if (events.size >= MAX_EVENTS) return;
      events.set(event.id, event);
    });
    if (events.size >= MAX_EVENTS) warnings.add(`Only the first ${MAX_EVENTS} events were imported.`);
  });

  if (skipped > 0) {
    warnings.add(
      `${skipped} event${skipped === 1 ? " was" : "s were"} skipped because ${skipped === 1 ? "it was" : "they were"} cancelled, invalid, or outside the date range.`,
    );
  }
  const sorted = Array.from(events.values()).sort((a, b) =>
    `${a.startDate}${a.startTime ?? ""}${a.title}`.localeCompare(`${b.startDate}${b.startTime ?? ""}${b.title}`),
  );

  return {
    name: name.value,
    events: sorted,
    warnings: Array.from(warnings).slice(0, MAX_WARNINGS),
    skipped,
  };
}

function escapeIcs(value: string): string {
  return value
    .replace(/\\/g, "\\\\")
    .replace(/\r?\n/g, "\\n")
    .replace(/;/g, "\\;")
    .replace(/,/g, "\\,");
}

function utcStamp(date: Date): string {
  return date.toISOString().replace(/[-:]/g, "").replace(/\.\d{3}Z$/, "Z");
}

function foldLine(line: string): string[] {
  if (line.length <= 73) return [line];
  const parts: string[] = [];
  let rest = line;
  while (rest.length > 73) {
    parts.push(rest.slice(0, 73));
    rest = ` ${rest.slice(73)}`;
  }
  parts.push(rest);
  return parts;
}

function localTaskDate(dateKey: string, time: string | null): Date {
  const date = fromKey(dateKey);
  if (time) {
    const [hours, minutes] = time.split(":").map(Number);
    date.setHours(hours, minutes, 0, 0);
  }
  return date;
}

export function buildTasksIcs(tasks: Task[], now = new Date()): string {
  const stamp = utcStamp(now);
  const lines: string[] = [
    "BEGIN:VCALENDAR",
    "VERSION:2.0",
    "PRODID:-//Tempo//Tempo Planner//EN",
    "CALSCALE:GREGORIAN",
    "METHOD:PUBLISH",
  ];

  tasks
    .filter((task) => Boolean(task.dueDate) && task.status !== "done")
    .sort((a, b) => `${a.dueDate}${a.dueTime ?? ""}`.localeCompare(`${b.dueDate}${b.dueTime ?? ""}`))
    .forEach((task) => {
      const dueDate = task.dueDate as string;
      const dueTime = task.dueTime;
      const start = localTaskDate(dueDate, dueTime);
      const end = dueTime
        ? new Date(start.getTime() + 30 * 60_000)
        : localTaskDate(addDays(dueDate, 1), null);
      const modified = task.updatedAt ? new Date(task.updatedAt) : now;
      const description = [task.notes.trim(), "Added from Tempo."].filter(Boolean).join("\n\n");
      lines.push("BEGIN:VEVENT");
      lines.push(`UID:tempo-${escapeIcs(task.id)}@tempo.local`);
      lines.push(`DTSTAMP:${stamp}`);
      lines.push(`LAST-MODIFIED:${utcStamp(Number.isNaN(modified.getTime()) ? now : modified)}`);
      if (dueTime) {
        lines.push(`DTSTART:${utcStamp(start)}`);
        lines.push(`DTEND:${utcStamp(end)}`);
      } else {
        lines.push(`DTSTART;VALUE=DATE:${dueDate.replace(/-/g, "")}`);
        lines.push(`DTEND;VALUE=DATE:${toKey(end).replace(/-/g, "")}`);
      }
      lines.push(`SUMMARY:${escapeIcs(task.title)}`);
      lines.push(`DESCRIPTION:${escapeIcs(description)}`);
      lines.push("STATUS:CONFIRMED");
      lines.push("TRANSP:OPAQUE");
      lines.push(`X-TEMPO-TASK-ID:${escapeIcs(task.id)}`);
      lines.push("END:VEVENT");
    });

  lines.push("END:VCALENDAR");
  return lines.flatMap(foldLine).join("\r\n") + "\r\n";
}
