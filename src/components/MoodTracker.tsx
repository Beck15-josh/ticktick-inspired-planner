import { useEffect, useMemo, useState } from "react";
import { useApp } from "../state/AppContext";
import { usePremium } from "./Premium";
import { useToast } from "./Toast";
import { Icon } from "./Icon";
import {
  ENERGY_OPTIONS,
  MOOD_OPTIONS,
  completionTotalsByDay,
  moodForDate,
} from "../lib/done";
import { formatWeekday, fromKey, todayKey, weekDays } from "../lib/date";
import { uid } from "../lib/utils";
import { cx } from "../lib/utils";

export function MoodTracker() {
  const { state, dispatch } = useApp();
  const { premium, openPaywall } = usePremium();
  const { notify } = useToast();
  const today = todayKey();
  const entry = moodForDate(state.moods, today);
  const [mood, setMood] = useState(entry?.mood ?? 0);
  const [energy, setEnergy] = useState(entry?.energy ?? 3);
  const [note, setNote] = useState(entry?.note ?? "");

  // Load the saved check-in when the day changes or the entry is saved.
  const entryKey = `${today}|${entry?.updatedAt ?? ""}`;
  useEffect(() => {
    const current = moodForDate(state.moods, today);
    setMood(current?.mood ?? 0);
    setEnergy(current?.energy ?? 3);
    setNote(current?.note ?? "");
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [entryKey]);

  const week = weekDays(today, state.settings.weekStartsOn);
  const weekEntries = useMemo(
    () => week.map((date) => ({ date, entry: moodForDate(state.moods, date) })),
    [state.moods, week],
  );

  const points = useMemo(() => {
    return weekEntries
      .map((item, index) => {
        if (!item.entry) return null;
        const x = 20 + index * (260 / 6);
        const y = 78 - ((item.entry.mood - 1) / 4) * 54;
        return { x, y, emoji: MOOD_OPTIONS.find((option) => option.value === item.entry!.mood)?.emoji ?? "😐" };
      })
      .filter((point): point is { x: number; y: number; emoji: string } => point !== null);
  }, [weekEntries]);

  const optimizer = useMemo(() => {
    const entries = state.moods
      .slice()
      .sort((a, b) => a.date.localeCompare(b.date))
      .slice(-21);
    const insights: string[] = [];
    if (entries.length === 0) {
      return ["Log a mood a few times this week. Done! will look for patterns in your energy and output."];
    }
    const average = (values: number[]) => values.reduce((a, b) => a + b, 0) / Math.max(1, values.length);
    const avgMood = average(entries.map((item) => item.mood));
    const avgEnergy = average(entries.map((item) => item.energy));
    insights.push(`Your recent mood averages ${avgMood.toFixed(1)}/5 with ${avgEnergy.toFixed(1)}/5 energy.`);

    const byWeekday = new Map<number, number[]>();
    entries.forEach((item) => {
      const day = fromKey(item.date).getDay();
      byWeekday.set(day, [...(byWeekday.get(day) ?? []), item.mood]);
    });
    let bestDay: { day: number; avg: number } | null = null;
    byWeekday.forEach((values, day) => {
      if (values.length < 2) return;
      const avg = average(values);
      if (!bestDay || avg > bestDay.avg) bestDay = { day, avg };
    });
    if (bestDay) {
      const best = bestDay as { day: number; avg: number };
      const label = new Intl.DateTimeFormat(undefined, { weekday: "long" }).format(new Date(2024, 0, 7 + best.day));
      insights.push(`${label} tends to be your steadiest mood day (${best.avg.toFixed(1)}/5).`);
    }

    const counts = completionTotalsByDay(state);
    const highDays = entries.filter((item) => item.mood >= 4 && counts.has(item.date));
    const lowDays = entries.filter((item) => item.mood <= 2 && counts.has(item.date));
    if (highDays.length && lowDays.length) {
      const high = average(highDays.map((item) => counts.get(item.date) ?? 0));
      const low = average(lowDays.map((item) => counts.get(item.date) ?? 0));
      const diff = high - low;
      if (Math.abs(diff) >= 0.4) {
        insights.push(
          diff > 0
            ? `You finish about ${diff.toFixed(1)} more task${Math.abs(diff) === 1 ? "" : "s"} on higher-mood days.`
            : `Lower-mood days have been slightly more productive by ${Math.abs(diff).toFixed(1)} tasks. Be gentle with those days.`,
        );
      } else {
        insights.push("Your output stays steady across moods. A short walk or a 9:00 AM start may keep that balance.");
      }
    } else if (entries.length >= 3) {
      insights.push("Log a few more days to connect your mood with your completed tasks.");
    }
    return insights.slice(0, 3);
  }, [state.moods, state.completions]);

  if (!premium) {
    return (
      <div className="mood-lock-card">
        <h3>Unlock Mood Tracker &amp; Optimizer</h3>
        <div className="mood-lock-visual" aria-hidden="true">
          <svg viewBox="0 0 300 76" preserveAspectRatio="none">
            <polyline points="34,48 84,64 134,34 172,14 220,26 266,44" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" />
          </svg>
          <span style={{ transform: "translateY(6px) rotate(-4deg)" }}>😊</span>
          <span style={{ transform: "translateY(14px) rotate(3deg)" }}>😐</span>
          <span style={{ transform: "translateY(-4px) rotate(-3deg)" }}>😎</span>
          <span style={{ transform: "translateY(-14px) rotate(4deg)" }}>🤩</span>
          <span style={{ transform: "translateY(2px) rotate(-2deg)" }}>😎</span>
        </div>
        <button type="button" className="btn done-upgrade-btn" onClick={openPaywall}>
          Upgrade to Done! Premium
        </button>
      </div>
    );
  }

  const save = () => {
    if (!mood) {
      notify("Pick a mood first");
      return;
    }
    dispatch({
      type: "mood/save",
      entry: {
        id: entry?.id ?? uid("mood"),
        date: today,
        mood,
        energy,
        note,
        updatedAt: new Date().toISOString(),
      },
    });
    notify(entry ? "Mood updated for today" : "Mood saved for today", { tone: "success" });
  };

  const clear = () => {
    if (!entry) return;
    dispatch({ type: "mood/delete", date: today });
    setMood(0);
    setEnergy(3);
    setNote("");
    notify("Today's mood removed");
  };

  const polyline = points.map((point) => `${point.x},${point.y}`).join(" ");
  const savedMood = moodForDate(state.moods, today);

  return (
    <div className="mood-tracker">
      <section className="mood-checkin-card">
        <div className="mood-checkin-head">
          <div>
            <h3>How are you feeling today?</h3>
            <p>Tap a face, add your energy, and Done! will spot patterns.</p>
          </div>
          {savedMood ? <span className="mood-saved-pill"><Icon name="check" size={12} /> Saved</span> : null}
        </div>

        <div className="mood-face-row" role="group" aria-label="Today's mood">
          {MOOD_OPTIONS.map((option) => (
            <button
              key={option.value}
              type="button"
              className={cx("mood-face-btn", mood === option.value && "is-active")}
              aria-pressed={mood === option.value}
              aria-label={`${option.label} mood`}
              onClick={() => setMood(option.value)}
            >
              <span aria-hidden="true">{option.emoji}</span>
              <small>{option.label}</small>
            </button>
          ))}
        </div>

        <div className="mood-energy-row">
          <div className="mood-energy-label">
            <span><Icon name="bolt" size={13} /> Energy</span>
            <strong>{ENERGY_OPTIONS.find((item) => item.value === energy)?.label}</strong>
          </div>
          <div className="mood-energy-options" role="group" aria-label="Today's energy">
            {ENERGY_OPTIONS.map((option) => (
              <button
                key={option.value}
                type="button"
                className={cx("mood-energy-btn", energy === option.value && "is-active")}
                aria-pressed={energy === option.value}
                aria-label={`${option.label} energy`}
                onClick={() => setEnergy(option.value)}
              >
                {option.value}
              </button>
            ))}
          </div>
        </div>

        <label className="mood-note-field">
          <span className="sr-only">Mood note</span>
          <input
            value={note}
            onChange={(event) => setNote(event.target.value)}
            placeholder="What shaped your day? (optional)"
            maxLength={180}
          />
        </label>

        <div className="mood-actions">
          <button type="button" className="btn btn-primary" onClick={save} disabled={!mood}>
            {savedMood ? "Update today" : "Save today's mood"}
          </button>
          {savedMood ? (
            <button type="button" className="text-btn muted" onClick={clear}>
              Remove
            </button>
          ) : null}
        </div>
      </section>

      <section className="mood-insight-card">
        <header className="mood-insight-head">
          <div>
            <p className="done-eyebrow">This week</p>
            <h3>Mood trend</h3>
          </div>
          <span className="mood-week-count">{points.length}/7 days</span>
        </header>
        <div className="mood-chart">
          <svg viewBox="0 0 300 96" role="img" aria-label="Mood over the last seven days">
            <line x1="12" y1="78" x2="288" y2="78" stroke="currentColor" strokeOpacity="0.1" strokeWidth="1" />
            <line x1="12" y1="51" x2="288" y2="51" stroke="currentColor" strokeOpacity="0.07" strokeWidth="1" strokeDasharray="3 5" />
            <line x1="12" y1="24" x2="288" y2="24" stroke="currentColor" strokeOpacity="0.07" strokeWidth="1" strokeDasharray="3 5" />
            {points.length > 1 ? <polyline points={polyline} fill="none" stroke="var(--accent)" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" /> : null}
            {points.map((point, index) => (
              <g key={index}>
                <circle cx={point.x} cy={point.y} r="5" fill="var(--accent)" />
                <text x={point.x} y={Math.max(14, point.y - 10)} textAnchor="middle" fontSize="16">
                  {point.emoji}
                </text>
              </g>
            ))}
          </svg>
          <div className="mood-chart-days">
            {week.map((day) => (
              <span key={day}>{formatWeekday(day).slice(0, 1)}</span>
            ))}
          </div>
        </div>
        <ul className="mood-optimizer-list">
          {optimizer.map((line) => (
            <li key={line}>
              <span className="mood-optimizer-dot" />
              {line}
            </li>
          ))}
        </ul>
      </section>
    </div>
  );
}
