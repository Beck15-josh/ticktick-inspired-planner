import { addDays, fromKey, pad } from "./date";

export interface QuickAddInterpretation {
  /** The title with recognised date and time words removed. */
  title: string;
  /** The date to use: from the text, or the context date when no date word is found. */
  dueDate: string | null;
  dueTime: string | null;
  recognizedDate: boolean;
  recognizedTime: boolean;
}

interface Span {
  start: number;
  end: number;
}

const DAY_INDEX: Record<string, number> = {
  sun: 0,
  mon: 1,
  tue: 2,
  wed: 3,
  thu: 4,
  fri: 5,
  sat: 6,
};

/** Include a nearby "on", "by", or "due" so "Pay rent by Friday" loses "by Friday". */
function expandDateSpan(raw: string, start: number, end: number): Span {
  const prep = /(?:\b(?:on|by|due)\s+)$/i.exec(raw.slice(0, start));
  return prep ? { start: start - prep[0].length, end } : { start, end };
}

function findDate(raw: string, today: string): { date: string; span: Span } | null {
  const inDays = /\bin\s+(\d{1,3})\s+days?\b/i.exec(raw);
  if (inDays) {
    const days = Number(inDays[1]);
    if (days >= 1 && days <= 365) {
      return {
        date: addDays(today, days),
        span: expandDateSpan(raw, inDays.index, inDays.index + inDays[0].length),
      };
    }
  }

  const simple = /\b(today|tonight|tomorrow)\b(?!['’]s\b)/i.exec(raw);
  if (simple) {
    const word = simple[1].toLowerCase();
    return {
      date: word === "tomorrow" ? addDays(today, 1) : today,
      span: expandDateSpan(raw, simple.index, simple.index + simple[0].length),
    };
  }

  const weekday = /\b(sun(?:day)?|mon(?:day)?|tue(?:sday|s)?|wed(?:nesday)?|thu(?:rsday|rs|r|s)?|fri(?:day)?|sat(?:urday)?)\b(?!['’]s\b)/gi;
  let match: RegExpExecArray | null;
  while ((match = weekday.exec(raw))) {
    const before = raw.slice(0, match.index);
    // "next Friday", "this Friday", and "last Friday" are ambiguous.
    // Leave the whole line alone instead of guessing a date.
    if (/\b(?:next|this|last)\s+$/i.test(before)) return null;
    const target = DAY_INDEX[match[1].toLowerCase().slice(0, 3)];
    if (target === undefined) continue;
    const current = fromKey(today).getDay();
    const delta = (target - current + 7) % 7;
    return {
      date: addDays(today, delta),
      span: expandDateSpan(raw, match.index, match.index + match[0].length),
    };
  }

  return null;
}

function findTime(raw: string): { time: string; span: Span } | null {
  const time = /(?:\bat\s+)?\b(?:(\d{1,2})(?::(\d{2}))?\s*(am|pm)|(noon|midnight))\b/gi;
  let match: RegExpExecArray | null;
  while ((match = time.exec(raw))) {
    let hours: number;
    let minutes = 0;
    if (match[4]) {
      hours = match[4].toLowerCase() === "noon" ? 12 : 0;
    } else {
      hours = Number(match[1]);
      minutes = match[2] ? Number(match[2]) : 0;
      if (hours < 1 || hours > 12 || minutes > 59) continue;
      const suffix = match[3].toLowerCase();
      if (suffix === "am") hours = hours === 12 ? 0 : hours;
      else hours = hours === 12 ? 12 : hours + 12;
    }
    return {
      time: `${pad(hours)}:${pad(minutes)}`,
      span: { start: match.index, end: match.index + match[0].length },
    };
  }
  return null;
}

function cleanTitle(raw: string, spans: Span[]): string {
  let out = raw;
  const sorted = [...spans].sort((a, b) => b.start - a.start);
  for (const span of sorted) {
    out = `${out.slice(0, span.start)} ${out.slice(span.end)}`;
  }
  out = out
    .replace(/\s+/g, " ")
    .replace(/\s+([,.;:!?])/g, "$1")
    .trim()
    .replace(/^[,.;:!?\-–—]+\s*/, "")
    .replace(/\s*[,;:\-–—]+$/, "")
    .trim();
  const startsWithPhrase = sorted.some((span) => raw.slice(0, span.start).trim() === "");
  if (startsWithPhrase && /^[a-z]/.test(out)) {
    out = out[0].toUpperCase() + out.slice(1);
  }
  return out;
}

/**
 * Read a short task line. Only clear phrases are used, and a time needs a date
 * (from the text or the page) before it is applied. Anything uncertain stays in
 * the title, so Quick Add never guesses a due date.
 */
export function interpretQuickAdd(
  rawInput: string,
  today: string,
  contextDate: string | null,
): QuickAddInterpretation {
  const raw = rawInput.trim();
  if (!raw) {
    return {
      title: "",
      dueDate: contextDate,
      dueTime: null,
      recognizedDate: false,
      recognizedTime: false,
    };
  }

  const dateHit = findDate(raw, today);
  const timeHit = findTime(raw);
  const dueDate = dateHit?.date ?? contextDate;
  // "Call mom at 5pm" has no day. On a page with a due date, the time applies
  // to that date. Without a date, the time stays part of the title.
  const useTime = Boolean(timeHit && dueDate);
  const spans: Span[] = [];
  if (dateHit) spans.push(dateHit.span);
  if (useTime && timeHit) spans.push(timeHit.span);
  const title = spans.length > 0 ? cleanTitle(raw, spans) : raw;

  return {
    title,
    dueDate,
    dueTime: useTime && timeHit ? timeHit.time : null,
    recognizedDate: Boolean(dateHit),
    recognizedTime: useTime,
  };
}
