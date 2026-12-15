import { useEffect, useRef, useState, type FormEvent } from "react";
import type { Habit, HabitSchedule, HabitScheduleType } from "../types";
import { HABIT_ICONS, LIST_COLORS } from "../types";
import { habitIconName } from "../lib/entityIcons";
import { PageHeader } from "../components/PageHeader";
import { Ring } from "../components/Ring";
import { Modal } from "../components/Modal";
import { Icon } from "../components/Icon";
import { SwipeRow } from "../components/task/SwipeRow";
import { useConfirm } from "../components/Confirm";
import { useToast } from "../components/Toast";
import { useApp } from "../state/AppContext";
import { habitDoneToday } from "../state/selectors";
import {
  HABIT_SCHEDULE_OPTIONS,
  habitCanCheckInOn,
  habitIsScheduledOn,
  habitSchedule,
  habitScheduleLabel,
  habitStreak,
  habitWeekProgress,
  weekdayOptions,
  type HabitStreak,
} from "../lib/habits";
import { formatDate, formatWeekday, todayKey, weekDays } from "../lib/date";
import { cx } from "../lib/utils";

export function HabitsPage() {
  const { state, dispatch } = useApp();
  const { notify } = useToast();
  const confirm = useConfirm();
  const [dialog, setDialog] = useState<Habit | "new" | null>(null);
  const today = todayKey();
  const week = weekDays(today, state.settings.weekStartsOn);
  const todayProgress = habitDoneToday(state, today);
  const doneToday = todayProgress.done;
  const scheduledToday = todayProgress.total;
  const flexibleToday = todayProgress.flexibleDone;
  const flexibleTotal = todayProgress.flexibleTotal;
  const percent = scheduledToday ? doneToday / scheduledToday : 1;
  const bestStreak = state.habits.reduce<HabitStreak>(
    (best, habit) => {
      const streak = habitStreak(habit, state.settings.weekStartsOn);
      return streak.count > best.count ? streak : best;
    },
    { count: 0, unit: "day" },
  );
  const weekProgress = state.habits.reduce(
    (total, habit) => {
      const progress = habitWeekProgress(habit, state.settings.weekStartsOn, week);
      return {
        done: total.done + Math.min(progress.done, progress.target),
        target: total.target + progress.target,
      };
    },
    { done: 0, target: 0 },
  );
  const weekPercent = weekProgress.target ? Math.round((weekProgress.done / weekProgress.target) * 100) : 0;

  const removeHabit = async (habit: Habit) => {
    const ok = await confirm({
      title: `Delete “${habit.name}”?`,
      message: "Its check-in history will be removed. This cannot be undone.",
      confirmLabel: "Delete habit",
      danger: true,
    });
    if (!ok) return;
    dispatch({ type: "habit/delete", id: habit.id });
    notify("Habit deleted");
  };

  return (
    <>
      <PageHeader
        title="Habits"
        subtitle="Check in on the days that fit. Keep the chain going."
        actions={
          <button type="button" className="btn btn-primary" onClick={() => setDialog("new")}>
            <Icon name="plus" size={16} /> New habit
          </button>
        }
      />

      <section className="habit-summary">
        <Ring progress={percent} size={118} stroke={8}>
          <div className="habit-ring-text">
            <strong>{scheduledToday ? `${Math.round(percent * 100)}%` : "—"}</strong>
            <span>{scheduledToday ? "today" : "rest day"}</span>
          </div>
        </Ring>
        <div className="habit-summary-copy">
          <p className="aside-eyebrow">{formatDate(today)}</p>
          <h2>
            {scheduledToday
              ? `${doneToday} of ${scheduledToday} scheduled ${scheduledToday === 1 ? "habit" : "habits"} checked in`
              : "No habits scheduled today"}
          </h2>
          <p>
            {state.habits.length === 0
              ? "Start with one habit you can repeat tomorrow."
              : scheduledToday === 0
                ? flexibleTotal > 0
                  ? flexibleToday > 0
                    ? `A rest day. ${flexibleToday} of ${flexibleTotal} flexible ${
                        flexibleTotal === 1 ? "habit" : "habits"
                      } checked in today.`
                    : "A rest day. Flexible habits can still be checked in."
                  : "A rest day. Nothing is due today."
                : doneToday === scheduledToday
                  ? flexibleTotal > 0 && flexibleToday > 0
                    ? `All scheduled habits are done. ${flexibleToday} of ${flexibleTotal} flexible ${
                        flexibleTotal === 1 ? "habit" : "habits"
                      } checked in today.`
                    : "All scheduled habits are done for today. Keep it up."
                  : flexibleTotal > 0
                    ? "One check at a time. Flexible habits count toward their weekly target."
                    : "One check at a time. A short streak still counts."}
          </p>
        </div>
        <div className="habit-summary-stats">
          <div>
            <span>Best streak</span>
            <strong>
              {bestStreak.count} {bestStreak.unit}
              {bestStreak.count === 1 ? "" : "s"}
            </strong>
          </div>
          <div title={`${weekProgress.done} of ${weekProgress.target} scheduled check-ins`}>
            <span>This week</span>
            <strong>{weekPercent}%</strong>
          </div>
        </div>
      </section>

      {state.habits.length === 0 ? (
        <div className="empty-state">
          <div className="empty-mark" aria-hidden="true">
            <Icon name="sprout" size={21} />
          </div>
          <h3>Plant a small habit</h3>
          <p>Try ten pages, a walk, or a glass of water. Choose one and repeat it tomorrow.</p>
          <button type="button" className="btn btn-primary" onClick={() => setDialog("new")}>
            <Icon name="plus" size={15} /> Create your first habit
          </button>
        </div>
      ) : (
        <div className="habit-list">
          {state.habits.map((habit) => {
            const schedule = habitSchedule(habit);
            const scheduleLabel = habitScheduleLabel(schedule, state.settings.weekStartsOn);
            const streak = habitStreak(habit, state.settings.weekStartsOn);
            const progress = habitWeekProgress(habit, state.settings.weekStartsOn, week);
            const checkedToday = habit.log.includes(today);
            const scheduledToday = habitIsScheduledOn(habit, today);
            const flexible = schedule.type === "weekly";
            const canCheckToday = habitCanCheckInOn(habit, today);
            const restDay = !scheduledToday && !flexible;
            const streakLabel =
              streak.count > 0
                ? `${streak.count} ${streak.unit}${streak.count === 1 ? "" : "s"} streak`
                : "No streak yet";
            const toggleToday = () => {
              if (!canCheckToday) return;
              dispatch({ type: "habit/toggle", id: habit.id, date: today });
              if (!checkedToday) notify(`${habit.name} checked in`, { tone: "success" });
            };
            return (
              <article className="habit-card" key={habit.id}>
                <SwipeRow
                  onComplete={toggleToday}
                  completed={checkedToday}
                  label={restDay ? "Rest day" : "Check in"}
                  className="habit-card-swipe"
                >
                  <div className="habit-card-grid">
                    <div className="habit-identity">
                      <span
                        className="habit-emoji"
                        style={{
                          background: `${habit.color}1c`,
                          borderColor: `${habit.color}33`,
                          color: habit.color,
                        }}
                      >
                        <Icon name={habitIconName(habit)} size={19} />
                      </span>
                      <div>
                        <h3>{habit.name}</h3>
                        <p>
                          {scheduleLabel} · {streakLabel} · {progress.done}/{progress.target} this week
                        </p>
                      </div>
                    </div>

                    <div className="habit-week" role="group" aria-label={`${habit.name} this week`}>
                      {week.map((day) => {
                        const checked = habit.log.includes(day);
                        const scheduled = habitIsScheduledOn(habit, day);
                        const future = day > today;
                        const canToggle = !future && habitCanCheckInOn(habit, day);
                        const off = !scheduled && !checked && !flexible;
                        const status = checked ? "done" : scheduled ? "scheduled" : flexible ? "flexible" : "rest day";
                        return (
                          <button
                            type="button"
                            key={day}
                            className={cx(
                              "habit-day",
                              checked && "is-checked",
                              day === today && "is-today",
                              future && "is-future",
                              off && "is-off",
                              checked && !scheduled && !flexible && "is-extra",
                            )}
                            disabled={!canToggle}
                            aria-pressed={checked}
                            aria-label={`${formatWeekday(day)} ${formatDate(day)}, ${status}`}
                            onClick={() => dispatch({ type: "habit/toggle", id: habit.id, date: day })}
                          >
                            <span className="habit-day-label">{formatWeekday(day).slice(0, 1)}</span>
                            <span className="habit-day-num">{Number(day.slice(8, 10))}</span>
                          </button>
                        );
                      })}
                    </div>

                    <div className="habit-actions">
                      <button
                        type="button"
                        className={cx(
                          "btn habit-check-btn",
                          checkedToday && "is-checked",
                          restDay && "is-rest",
                        )}
                        onClick={toggleToday}
                        disabled={!canCheckToday}
                      >
                        <Icon name={checkedToday ? "check" : restDay ? "moon" : "check"} size={15} />
                        {checkedToday ? "Done today" : restDay ? "Rest day" : "Check in"}
                      </button>
                      <button
                        type="button"
                        className="icon-btn"
                        aria-label={`Edit ${habit.name}`}
                        onClick={() => setDialog(habit)}
                      >
                        <Icon name="edit" size={16} />
                      </button>
                      <button
                        type="button"
                        className="icon-btn danger"
                        aria-label={`Delete ${habit.name}`}
                        onClick={() => removeHabit(habit)}
                      >
                        <Icon name="trash" size={16} />
                      </button>
                    </div>
                  </div>
                </SwipeRow>
              </article>
            );
          })}
        </div>
      )}

      {dialog ? (
        <HabitDialog habit={dialog === "new" ? undefined : dialog} onClose={() => setDialog(null)} />
      ) : null}
    </>
  );
}

function HabitDialog({ habit, onClose }: { habit?: Habit; onClose: () => void }) {
  const { state, dispatch } = useApp();
  const { notify } = useToast();
  const confirm = useConfirm();
  const initialSchedule = habit ? habitSchedule(habit) : { type: "daily" as const };
  const [name, setName] = useState(habit?.name ?? "");
  const [icon, setIcon] = useState(habit ? habitIconName(habit) : HABIT_ICONS[0]);
  const [color, setColor] = useState(habit?.color ?? LIST_COLORS[0]);
  const [scheduleType, setScheduleType] = useState<HabitScheduleType>(initialSchedule.type);
  const [selectedDays, setSelectedDays] = useState<number[]>(
    initialSchedule.type === "selected" ? initialSchedule.days ?? [] : [1, 3, 5],
  );
  const [weeklyTarget, setWeeklyTarget] = useState(
    initialSchedule.type === "weekly" ? initialSchedule.target ?? 3 : 3,
  );
  const [error, setError] = useState("");
  const [scheduleError, setScheduleError] = useState("");
  const [closing, setClosing] = useState(false);
  const closeTimer = useRef<number | null>(null);
  const submittedRef = useRef(false);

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

  const remove = async () => {
    if (!habit) return;
    const ok = await confirm({
      title: `Delete “${habit.name}”?`,
      message: "Its check-in history will be removed. This cannot be undone.",
      confirmLabel: "Delete habit",
      danger: true,
    });
    if (!ok) return;
    dispatch({ type: "habit/delete", id: habit.id });
    notify("Habit deleted");
    close();
  };

  const toggleDay = (day: number) => {
    setSelectedDays((current) =>
      current.includes(day) ? current.filter((item) => item !== day) : [...current, day].sort((a, b) => a - b),
    );
    if (scheduleError) setScheduleError("");
  };

  const submit = (event: FormEvent) => {
    event.preventDefault();
    if (submittedRef.current) return;
    const clean = name.trim();
    if (!clean) {
      setError("Enter a habit name.");
      return;
    }
    if (scheduleType === "selected" && selectedDays.length === 0) {
      setScheduleError("Choose at least one day.");
      return;
    }
    submittedRef.current = true;
    const schedule: HabitSchedule =
      scheduleType === "selected"
        ? { type: "selected", days: [...selectedDays].sort((a, b) => a - b) }
        : scheduleType === "weekly"
          ? { type: "weekly", target: weeklyTarget }
          : { type: scheduleType };
    if (habit) {
      dispatch({ type: "habit/update", id: habit.id, patch: { name: clean, icon, color, schedule } });
      notify("Habit updated", { tone: "success" });
    } else {
      dispatch({ type: "habit/add", name: clean, emoji: "🌱", icon, color, schedule });
      notify("Habit created", { tone: "success" });
    }
    close();
  };

  const previewSchedule: HabitSchedule =
    scheduleType === "selected"
      ? { type: "selected", days: selectedDays }
      : scheduleType === "weekly"
        ? { type: "weekly", target: weeklyTarget }
        : { type: scheduleType };
  const previewScheduleLabel = habitScheduleLabel(previewSchedule, state.settings.weekStartsOn);

  return (
    <Modal
      open
      onClose={close}
      closing={closing}
      title={habit ? "Edit habit" : "New habit"}
      size="sm"
      footer={
        <>
          {habit ? (
            <button type="button" className="btn btn-ghost btn-danger-ghost" onClick={remove}>
              <Icon name="trash" size={15} /> Delete
            </button>
          ) : (
            <span />
          )}
          <div className="foot-actions">
            <button type="button" className="btn btn-ghost" onClick={close}>
              Cancel
            </button>
            <button type="submit" form="habit-form" className="btn btn-primary">
              {habit ? "Save habit" : "Create habit"}
            </button>
          </div>
        </>
      }
    >
      <form id="habit-form" className="habit-form" onSubmit={submit}>
        <label className="field">
          <span className="field-label">Name</span>
          <input
            value={name}
            onChange={(event) => {
              setName(event.target.value);
              if (error) setError("");
            }}
            placeholder="e.g. Read ten pages"
            maxLength={64}
            data-autofocus
          />
        </label>
        {error ? (
          <p className="form-error" role="alert">
            {error}
          </p>
        ) : null}

        <div className="form-section">
          <p className="field-label">Schedule</p>
          <div className="habit-schedule-grid" role="radiogroup" aria-label="Habit schedule">
            {HABIT_SCHEDULE_OPTIONS.map((option) => (
              <button
                type="button"
                key={option.value}
                role="radio"
                aria-checked={scheduleType === option.value}
                className={cx("habit-schedule-option", scheduleType === option.value && "is-active")}
                onClick={() => {
                  setScheduleType(option.value);
                  setScheduleError("");
                }}
              >
                <span className="habit-schedule-option-copy">
                  <strong>{option.label}</strong>
                  <span>{option.hint}</span>
                </span>
                {scheduleType === option.value ? <Icon name="check" size={14} /> : null}
              </button>
            ))}
          </div>

          {scheduleType === "selected" ? (
            <div className="habit-day-picker" role="group" aria-label="Days of the week">
              {weekdayOptions(state.settings.weekStartsOn).map((day) => (
                <button
                  type="button"
                  key={day.value}
                  className={cx("habit-day-pick", selectedDays.includes(day.value) && "is-active")}
                  aria-pressed={selectedDays.includes(day.value)}
                  aria-label={day.full}
                  onClick={() => toggleDay(day.value)}
                >
                  {day.label}
                </button>
              ))}
            </div>
          ) : null}

          {scheduleType === "weekly" ? (
            <label className="habit-target-field">
              <span className="field-label">Completions per week</span>
              <select value={weeklyTarget} onChange={(event) => setWeeklyTarget(Number(event.target.value))}>
                {[1, 2, 3, 4, 5, 6, 7].map((value) => (
                  <option key={value} value={value}>
                    {value} {value === 1 ? "time" : "times"}
                  </option>
                ))}
              </select>
            </label>
          ) : null}

          {scheduleError ? (
            <p className="form-error" role="alert">
              {scheduleError}
            </p>
          ) : null}
          <p className="field-hint">
            {scheduleType === "daily"
              ? "Scheduled every day."
              : scheduleType === "weekdays"
                ? "Scheduled Monday to Friday. Weekends are rest days."
                : scheduleType === "selected"
                  ? "Only the days you choose count as scheduled."
                  : "Any day counts. Progress is measured against your weekly target."}
          </p>
        </div>

        <div className="form-section">
          <p className="field-label">Icon</p>
          <div className="icon-grid">
            {HABIT_ICONS.map((item) => (
              <button
                type="button"
                key={item}
                className={cx("icon-option", icon === item && "is-active")}
                onClick={() => setIcon(item)}
                aria-pressed={icon === item}
                aria-label={`Choose the ${item} icon`}
              >
                <Icon name={item} size={19} />
              </button>
            ))}
          </div>
        </div>
        <div className="form-section">
          <p className="field-label">Color</p>
          <div className="color-row">
            {LIST_COLORS.map((item) => (
              <button
                type="button"
                key={item}
                className={cx("color-swatch", color === item && "is-active")}
                style={{ background: item }}
                onClick={() => setColor(item)}
                aria-pressed={color === item}
                aria-label={`Choose color ${item}`}
              >
                <Icon name="check" size={14} />
              </button>
            ))}
          </div>
        </div>
        <div className="habit-preview">
          <span className="habit-emoji" style={{ background: `${color}1c`, color }}>
            <Icon name={icon} size={19} />
          </span>
          <div>
            <strong>{name.trim() || "Your new habit"}</strong>
            <span>
              {previewScheduleLabel} · {state.habits.length + (habit ? 0 : 1)}{" "}
              {state.habits.length + (habit ? 0 : 1) === 1 ? "habit" : "habits"} tracked
            </span>
          </div>
        </div>
      </form>
    </Modal>
  );
}
