import { useEffect, useMemo, useRef, useState, type FormEvent } from "react";
import type { Habit, HabitGroup, HabitSchedule, HabitScheduleType } from "../types";
import { HABIT_ICONS, LIST_COLORS } from "../types";
import { emojiForHabitIcon, habitIconName } from "../lib/entityIcons";
import { Icon } from "../components/Icon";
import { Modal } from "../components/Modal";
import { Ring } from "../components/Ring";
import { MoodTracker } from "../components/MoodTracker";
import { SwipeRow } from "../components/task/SwipeRow";
import { useConfirm } from "../components/Confirm";
import { useToast } from "../components/Toast";
import { useApp } from "../state/AppContext";
import { habitDoneToday } from "../state/selectors";
import {
  HABIT_SCHEDULE_OPTIONS,
  habitCanCheckInOn,
  habitCountOn,
  habitDailyTarget,
  habitGroup,
  habitIsScheduledOn,
  habitSchedule,
  habitScheduleLabel,
  habitStreak,
  habitWeekProgress,
  weekdayOptions,
  type HabitStreak,
} from "../lib/habits";
import { formatDate, formatTime, formatWeekday, todayKey, weekDays } from "../lib/date";
import { openMobileNav } from "../lib/uiEvents";
import { cx } from "../lib/utils";

const GROUPS: { id: HabitGroup; label: string; icon: string }[] = [
  { id: "morning", label: "Morning", icon: "sunrise" },
  { id: "afternoon", label: "Afternoon", icon: "sun" },
  { id: "evening", label: "Evening", icon: "moon" },
];

const CATEGORIES: { id: HabitScheduleType; label: string; icon: string }[] = [
  { id: "daily", label: "Daily", icon: "sun" },
  { id: "weekdays", label: "Weekdays", icon: "briefcase" },
  { id: "selected", label: "Selected days", icon: "calendarDays" },
  { id: "weekly", label: "Weekly target", icon: "target" },
];

export function HabitsPage() {
  const { state, dispatch } = useApp();
  const { notify } = useToast();
  const confirm = useConfirm();
  const [dialog, setDialog] = useState<Habit | "new" | null>(null);
  const [moodOpen, setMoodOpen] = useState(false);
  const [groupsOpen, setGroupsOpen] = useState(true);
  const [dailyOpen, setDailyOpen] = useState(true);
  const [categoriesOpen, setCategoriesOpen] = useState(true);
  const [groupFilter, setGroupFilter] = useState<HabitGroup | "all">("all");
  const [categoryFilter, setCategoryFilter] = useState<HabitScheduleType | "all">("all");
  const [expanded, setExpanded] = useState<string | null>(null);
  const today = todayKey();
  const weekStartsOn = state.settings.weekStartsOn;
  const week = useMemo(() => weekDays(today, weekStartsOn), [today, weekStartsOn]);
  const todayProgress = useMemo(() => habitDoneToday(state, today), [state, today]);
  const percent = todayProgress.total ? todayProgress.done / todayProgress.total : 1;
  const bestStreak = useMemo(
    () =>
      state.habits.reduce<HabitStreak>(
        (best, habit) => {
          const streak = habitStreak(habit, weekStartsOn);
          return streak.count > best.count ? streak : best;
        },
        { count: 0, unit: "day" },
      ),
    [state.habits, weekStartsOn],
  );
  const weekProgress = useMemo(
    () =>
      state.habits.reduce(
        (total, habit) => {
          const progress = habitWeekProgress(habit, weekStartsOn, week);
          return {
            done: total.done + Math.min(progress.done, progress.target),
            target: total.target + progress.target,
          };
        },
        { done: 0, target: 0 },
      ),
    [state.habits, weekStartsOn, week],
  );
  const weekPercent = weekProgress.target ? Math.round((weekProgress.done / weekProgress.target) * 100) : 0;
  const summaryCopy =
    state.habits.length === 0
      ? "Start with one habit you can repeat tomorrow."
      : todayProgress.total === 0
        ? todayProgress.flexibleTotal > 0
          ? todayProgress.flexibleDone > 0
            ? `A rest day. ${todayProgress.flexibleDone} of ${todayProgress.flexibleTotal} flexible ${
                todayProgress.flexibleTotal === 1 ? "habit" : "habits"
              } checked in today.`
            : "A rest day. Flexible habits can still be checked in."
          : "A rest day. Nothing is due today."
        : todayProgress.done === todayProgress.total
          ? todayProgress.flexibleTotal > 0 && todayProgress.flexibleDone > 0
            ? `All scheduled habits are done. ${todayProgress.flexibleDone} of ${todayProgress.flexibleTotal} flexible ${
                todayProgress.flexibleTotal === 1 ? "habit" : "habits"
              } checked in today.`
            : "All scheduled habits are done for today. Keep it up."
          : todayProgress.flexibleTotal > 0
            ? "One check at a time. Flexible habits count toward their weekly target."
            : "One check at a time. A short streak still counts.";

  const visibleHabits = useMemo(
    () =>
      state.habits.filter((habit) => {
        if (groupFilter !== "all" && habitGroup(habit) !== groupFilter) return false;
        if (categoryFilter !== "all" && habitSchedule(habit).type !== categoryFilter) return false;
        return true;
      }),
    [state.habits, groupFilter, categoryFilter],
  );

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

  const toggleToday = (habit: Habit) => {
    const target = habitDailyTarget(habit);
    const count = habitCountOn(habit, today);
    const done = count >= target;
    if (!habitCanCheckInOn(habit, today)) return;
    dispatch({ type: "habit/count", id: habit.id, date: today });
    if (done) notify(`${habit.name} reset for today`);
    else if (count + 1 >= target) notify(`${habit.name} done today`, { tone: "success" });
    else notify(`${habit.name} ${count + 1}/${target}`);
  };

  const clearFilters = () => {
    setGroupFilter("all");
    setCategoryFilter("all");
  };

  const activeFilter = groupFilter !== "all" || categoryFilter !== "all";

  return (
    <div className="habits-page">
      <header className="done-page-head habits-page-head">
        <h1>Habits</h1>
        <div className="done-head-actions">
          <button type="button" className="done-head-icon" onClick={openMobileNav} aria-label="Open all sections">
            <Icon name="menu" size={22} />
          </button>
          <button type="button" className="done-head-icon" onClick={() => setDialog("new")} aria-label="New habit">
            <Icon name="plus" size={27} />
          </button>
        </div>
      </header>

      <section className="done-card habit-done-summary" aria-label="Habit summary">
        <Ring progress={percent} size={96} stroke={8}>
          <div className="habit-ring-text">
            <strong>{todayProgress.total ? `${Math.round(percent * 100)}%` : "—"}</strong>
            <span>{todayProgress.total ? "today" : "rest day"}</span>
          </div>
        </Ring>
        <div className="habit-done-summary-copy">
          <p className="done-eyebrow">{formatDate(today)}</p>
          <h2>
            {todayProgress.total
              ? `${todayProgress.done} of ${todayProgress.total} scheduled ${
                  todayProgress.total === 1 ? "habit" : "habits"
                } checked in`
              : state.habits.length
                ? "No habits scheduled today"
                : "No habits yet"}
          </h2>
          <p>{summaryCopy}</p>
        </div>
        <div className="habit-done-summary-stats">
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

      <section className="done-section habits-groups-section">
        <button
          type="button"
          className="done-section-head done-section-head-btn"
          aria-expanded={groupsOpen}
          onClick={() => setGroupsOpen((value) => !value)}
        >
          <h2>GROUPS</h2>
          <Icon name="chevronDown" size={22} className={cx("done-section-toggle-icon", !groupsOpen && "is-collapsed")} />
        </button>
        {groupsOpen ? (
          <div className="habit-group-row" role="group" aria-label="Filter habits by time of day">
            {GROUPS.map((group) => (
              <button
                key={group.id}
                type="button"
                className={cx("habit-group-chip", groupFilter === group.id && "is-active")}
                aria-pressed={groupFilter === group.id}
                onClick={() => setGroupFilter((value) => (value === group.id ? "all" : group.id))}
              >
                <Icon name={group.icon} size={19} />
                {group.label}
              </button>
            ))}
          </div>
        ) : null}
      </section>

      <section className="done-section habits-daily-section">
        <header className="done-section-head">
          <div className="done-section-title">
            <h2>DAILY</h2>
            {activeFilter ? (
              <button type="button" className="done-selected-chip" onClick={clearFilters}>
                Clear filters
              </button>
            ) : null}
          </div>
          <button
            type="button"
            className="done-section-toggle"
            aria-expanded={dailyOpen}
            aria-label={dailyOpen ? "Collapse daily habits" : "Expand daily habits"}
            onClick={() => setDailyOpen((value) => !value)}
          >
            <Icon name="chevronDown" size={22} className={cx(!dailyOpen && "is-collapsed")} />
          </button>
        </header>

        {dailyOpen ? (
          <div className="done-section-body">
            {state.habits.length === 0 ? (
              <div className="done-empty-card">
                <span className="done-empty-icon">
                  <Icon name="sprout" size={20} />
                </span>
                <div>
                  <strong>Plant a small habit</strong>
                  <p>Try ten pages, a walk, or a glass of water. Choose one and repeat it tomorrow.</p>
                </div>
                <button type="button" className="done-empty-add" onClick={() => setDialog("new")}>
                  <Icon name="plus" size={14} /> Add
                </button>
              </div>
            ) : visibleHabits.length === 0 ? (
              <div className="done-empty-card">
                <span className="done-empty-icon">
                  <Icon name="target" size={20} />
                </span>
                <div>
                  <strong>No habits match this filter</strong>
                  <p>Show all groups and categories to see every habit again.</p>
                </div>
                <button type="button" className="done-empty-add" onClick={clearFilters}>
                  Clear
                </button>
              </div>
            ) : (
              <ul className="habit-done-list">
                {visibleHabits.map((habit) => {
                  const schedule = habitSchedule(habit);
                  const scheduleLabel = habitScheduleLabel(schedule, state.settings.weekStartsOn);
                  const streak = habitStreak(habit, state.settings.weekStartsOn);
                  const progress = habitWeekProgress(habit, state.settings.weekStartsOn, week);
                  const target = habitDailyTarget(habit);
                  const countToday = habitCountOn(habit, today);
                  const checkedToday = countToday >= target;
                  const scheduledToday = habitIsScheduledOn(habit, today);
                  const flexible = schedule.type === "weekly";
                  const canCheckToday = habitCanCheckInOn(habit, today);
                  const restDay = !scheduledToday && !flexible;
                  const percent = target > 0 ? Math.round((countToday / target) * 100) : 0;
                  const isOpen = expanded === habit.id;
                  const streakLabel =
                    streak.count > 0
                      ? `${streak.count} ${streak.unit}${streak.count === 1 ? "" : "s"} streak`
                      : "No streak yet";
                  return (
                    <li key={habit.id} className={cx("habit-done-item", isOpen && "is-open")}>
                      <article className={cx("done-habit-card", checkedToday && "is-done", restDay && "is-rest")}>
                        <SwipeRow
                          onComplete={() => toggleToday(habit)}
                          completed={checkedToday}
                          label={restDay ? "Rest day" : "Check in"}
                          className="done-habit-swipe"
                        >
                          <div className="done-habit-card-main">
                            <button
                              type="button"
                              className="done-habit-check"
                              style={{ ["--habit-progress" as string]: `${percent}%` }}
                              disabled={!canCheckToday}
                              aria-pressed={checkedToday}
                              aria-label={
                                restDay
                                  ? `${habit.name} is a rest day`
                                  : checkedToday
                                    ? `Reset ${habit.name} for today`
                                    : `Progress ${habit.name}, ${countToday} of ${target}`
                              }
                              onClick={() => toggleToday(habit)}
                            >
                              <span className="done-habit-check-inner">
                                <Icon name="check" size={15} />
                              </span>
                            </button>
                            <button
                              type="button"
                              className="done-habit-main"
                              aria-expanded={isOpen}
                              onClick={() => setExpanded((value) => (value === habit.id ? null : habit.id))}
                            >
                              <span
                                className="done-habit-icon"
                                style={{ background: `${habit.color}1f`, color: habit.color }}
                                aria-hidden="true"
                              >
                                <Icon name={habitIconName(habit)} size={17} />
                              </span>
                              <span className="today-habit-copy">
                                <span className="done-habit-name">{habit.name}</span>
                                <span className="today-habit-meta">
                                  {scheduleLabel} · {progress.done}/{progress.target} this week
                                </span>
                              </span>
                              <span className="done-habit-count">
                                {countToday}/{target}
                              </span>
                              {habit.time ? (
                                <span className="done-habit-time-text" title={`Reminder at ${formatTime(habit.time)}`}>
                                  {formatTime(habit.time)}
                                </span>
                              ) : null}
                              <Icon
                                name="chevronDown"
                                size={16}
                                className={cx("done-habit-chevron", isOpen && "is-open")}
                              />
                            </button>
                          </div>
                        </SwipeRow>

                        {isOpen ? (
                          <div className="done-habit-detail">
                            <p className="done-habit-meta">
                              {scheduleLabel} · {streakLabel} · {progress.done}/{progress.target} this week
                            </p>
                            <div className="habit-week" role="group" aria-label={`${habit.name} this week`}>
                              {week.map((day) => {
                                const checked = habitCountOn(habit, day) >= target;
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
                                    aria-label={`${formatDate(day)}, ${status}`}
                                    onClick={() => dispatch({ type: "habit/toggle", id: habit.id, date: day })}
                                  >
                                    <span className="habit-day-label">{formatWeekday(day).slice(0, 1)}</span>
                                    <span className="habit-day-num">{Number(day.slice(8, 10))}</span>
                                  </button>
                                );
                              })}
                            </div>
                            <div className="done-habit-detail-actions">
                              <button
                                type="button"
                                className="btn btn-primary btn-sm habit-check-btn"
                                onClick={() => toggleToday(habit)}
                                disabled={!canCheckToday}
                              >
                                <Icon name={checkedToday ? "check" : restDay ? "moon" : "plus"} size={15} />
                                {checkedToday ? "Done today" : restDay ? "Rest day" : target > 1 ? `${countToday}/${target} · Add one` : "Check in"}
                              </button>
                              <button type="button" className="btn btn-ghost btn-sm" onClick={() => setDialog(habit)}>
                                <Icon name="edit" size={15} /> Edit
                              </button>
                              <button
                                type="button"
                                className="btn btn-ghost btn-sm btn-danger-ghost"
                                onClick={() => void removeHabit(habit)}
                              >
                                <Icon name="trash" size={15} /> Delete
                              </button>
                            </div>
                          </div>
                        ) : null}
                      </article>
                    </li>
                  );
                })}
              </ul>
            )}
          </div>
        ) : null}
      </section>

      <section className="done-section habits-categories-section">
        <button
          type="button"
          className="done-section-head done-section-head-btn"
          aria-expanded={categoriesOpen}
          onClick={() => setCategoriesOpen((value) => !value)}
        >
          <h2>CATEGORIES</h2>
          <Icon name="chevronDown" size={22} className={cx("done-section-toggle-icon", !categoriesOpen && "is-collapsed")} />
        </button>
        {categoriesOpen ? (
          <div className="habit-category-grid" role="group" aria-label="Filter habits by schedule">
            {CATEGORIES.map((category) => {
              const count = state.habits.filter((habit) => habitSchedule(habit).type === category.id).length;
              return (
                <button
                  key={category.id}
                  type="button"
                  className={cx("habit-category-card", categoryFilter === category.id && "is-active")}
                  aria-pressed={categoryFilter === category.id}
                  onClick={() => setCategoryFilter((value) => (value === category.id ? "all" : category.id))}
                >
                  <span className="habit-category-icon">
                    <Icon name={category.icon} size={18} />
                  </span>
                  <span>
                    <strong>{category.label}</strong>
                    <small>{count} habit{count === 1 ? "" : "s"}</small>
                  </span>
                </button>
              );
            })}
          </div>
        ) : null}
      </section>

      <section className="done-section mood-section">
        <button
          type="button"
          className="done-section-head done-section-head-btn"
          aria-expanded={moodOpen}
          onClick={() => setMoodOpen((value) => !value)}
        >
          <div className="done-section-title">
            <h2>MOOD TRACKER</h2>
            <span className="done-selected-note">Daily check-in</span>
          </div>
          <Icon name="chevronDown" size={22} className={cx("done-section-toggle-icon", !moodOpen && "is-collapsed")} />
        </button>
        {moodOpen ? <MoodTracker /> : null}
      </section>

      {dialog ? (
        <HabitDialog habit={dialog === "new" ? undefined : dialog} onClose={() => setDialog(null)} />
      ) : null}
    </div>
  );
}

function HabitDialog({ habit, onClose }: { habit?: Habit; onClose: () => void }) {
  const { state, dispatch } = useApp();
  const { notify } = useToast();
  const confirm = useConfirm();
  const initialSchedule = habit ? habitSchedule(habit) : { type: "daily" as const };
  const [name, setName] = useState(habit?.name ?? "");
  const [icon, setIcon] = useState(habit ? (habit.icon && HABIT_ICONS.includes(habit.icon) ? habit.icon : HABIT_ICONS[0]) : HABIT_ICONS[0]);
  const [color, setColor] = useState(habit?.color ?? LIST_COLORS[0]);
  const [scheduleType, setScheduleType] = useState<HabitScheduleType>(initialSchedule.type);
  const [selectedDays, setSelectedDays] = useState<number[]>(
    initialSchedule.type === "selected" ? initialSchedule.days ?? [] : [1, 3, 5],
  );
  const [weeklyTarget, setWeeklyTarget] = useState(
    initialSchedule.type === "weekly" ? initialSchedule.target ?? 3 : 3,
  );
  const [dailyTarget, setDailyTarget] = useState(habit ? habitDailyTarget(habit) : 1);
  const [time, setTime] = useState(habit?.time ?? "");
  const [group, setGroup] = useState<HabitGroup>(habit ? habitGroup(habit) : "morning");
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
    const emoji = emojiForHabitIcon(icon);
    const cleanTime = time && /^\d{2}:\d{2}$/.test(time) ? time : null;
    if (habit) {
      dispatch({
        type: "habit/update",
        id: habit.id,
        patch: { name: clean, icon, emoji, color, schedule, dailyTarget, time: cleanTime, group },
      });
      notify("Habit updated", { tone: "success" });
    } else {
      dispatch({
        type: "habit/add",
        name: clean,
        emoji,
        icon,
        color,
        schedule,
        dailyTarget,
        time: cleanTime,
        group,
      });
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
      <form id="habit-form" className="habit-form habit-dialog" onSubmit={submit}>
        <label className="field">
          <span className="field-label">Name</span>
          <input
            value={name}
            onChange={(event) => {
              setName(event.target.value);
              if (error) setError("");
            }}
            placeholder="e.g. Drink water"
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
          <p className="field-label">Daily rhythm</p>
          <div className="habit-target-grid">
            <label className="habit-target-field">
              <span>Times per day</span>
              <select value={dailyTarget} onChange={(event) => setDailyTarget(Number(event.target.value))}>
                {Array.from({ length: 10 }, (_, index) => index + 1).map((value) => (
                  <option key={value} value={value}>
                    {value} {value === 1 ? "time" : "times"}
                  </option>
                ))}
              </select>
            </label>
            <label className="habit-target-field">
              <span>Reminder time</span>
              <input type="time" value={time} onChange={(event) => setTime(event.target.value)} />
            </label>
          </div>
          <div className="habit-group-picker" role="group" aria-label="Time of day group">
            {GROUPS.map((item) => (
              <button
                key={item.id}
                type="button"
                className={cx("habit-group-pick", group === item.id && "is-active")}
                aria-pressed={group === item.id}
                onClick={() => setGroup(item.id)}
              >
                <Icon name={item.icon} size={15} /> {item.label}
              </button>
            ))}
          </div>
        </div>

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
            <label className="habit-target-field habit-weekly-field">
              <span>Completions per week</span>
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
          <div className="icon-grid habit-emoji-grid">
            {HABIT_ICONS.map((item) => (
              <button
                type="button"
                key={item}
                className={cx("icon-option", icon === item && "is-active")}
                onClick={() => setIcon(item)}
                aria-pressed={icon === item}
                aria-label={`Choose ${item} icon`}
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
              {previewScheduleLabel} · {dailyTarget}× daily{time ? ` · ${formatTime(time)}` : ""}
            </span>
          </div>
        </div>
      </form>
    </Modal>
  );
}
