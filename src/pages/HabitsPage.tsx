import { useEffect, useRef, useState, type FormEvent } from "react";
import type { Habit } from "../types";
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
import { habitStreak } from "../state/selectors";
import { formatDate, formatWeekday, todayKey, weekDays } from "../lib/date";
import { cx } from "../lib/utils";

export function HabitsPage() {
  const { state, dispatch } = useApp();
  const { notify } = useToast();
  const confirm = useConfirm();
  const [dialog, setDialog] = useState<Habit | "new" | null>(null);
  const today = todayKey();
  const week = weekDays(today, state.settings.weekStartsOn);
  const doneToday = state.habits.filter((habit) => habit.log.includes(today)).length;
  const percent = state.habits.length ? doneToday / state.habits.length : 0;
  const bestStreak = state.habits.length ? Math.max(...state.habits.map((habit) => habitStreak(habit.log))) : 0;
  const checksThisWeek = state.habits.reduce(
    (total, habit) => total + week.filter((day) => habit.log.includes(day)).length,
    0,
  );
  const weekPercent = state.habits.length ? Math.round((checksThisWeek / (state.habits.length * 7)) * 100) : 0;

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
        eyebrow="Small, repeated"
        title="Habits"
        subtitle="Check in every day. Keep the chain going."
        actions={
          <button type="button" className="btn btn-primary" onClick={() => setDialog("new")}>
            <Icon name="plus" size={16} /> New habit
          </button>
        }
      />

      <section className="habit-summary">
        <Ring progress={percent} size={118} stroke={8}>
          <div className="habit-ring-text">
            <strong>{Math.round(percent * 100)}%</strong>
            <span>today</span>
          </div>
        </Ring>
        <div className="habit-summary-copy">
          <p className="aside-eyebrow">{formatDate(today)}</p>
          <h2>
            {doneToday} of {state.habits.length || 0}{" "}
            {state.habits.length === 1 ? "habit" : "habits"} checked in
          </h2>
          <p>
            {state.habits.length === 0
              ? "Start with one habit you can repeat tomorrow."
              : doneToday === state.habits.length
                ? "All habits are done for today. Keep it up."
                : "One check at a time. A short streak still counts."}
          </p>
        </div>
        <div className="habit-summary-stats">
          <div>
            <span>Best streak</span>
            <strong>
              {bestStreak} {bestStreak === 1 ? "day" : "days"}
            </strong>
          </div>
          <div>
            <span>This week</span>
            <strong>{weekPercent}%</strong>
          </div>
        </div>
      </section>

      {state.habits.length === 0 ? (
        <div className="empty-state">
          <div className="empty-mark" aria-hidden="true">
            <span className="empty-ring" />
            <span className="empty-ring inner" />
            <span className="empty-glyph is-icon">
              <Icon name="sprout" size={30} />
            </span>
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
            const streak = habitStreak(habit.log);
            const weekDone = week.filter((day) => habit.log.includes(day));
            const checkedToday = habit.log.includes(today);
            const toggleToday = () => {
              dispatch({ type: "habit/toggle", id: habit.id, date: today });
              if (!checkedToday) notify(`${habit.name} checked in`, { tone: "success" });
            };
            return (
              <article className="habit-card" key={habit.id}>
                <SwipeRow
                  onComplete={toggleToday}
                  completed={checkedToday}
                  label="Check in"
                  className="habit-card-swipe"
                >
                <div className="habit-card-grid">
                <div className="habit-identity">
                  <span
                    className="habit-emoji"
                    style={{ background: `${habit.color}1c`, borderColor: `${habit.color}33`, color: habit.color }}
                  >
                    <Icon name={habitIconName(habit)} size={19} />
                  </span>
                  <div>
                    <h3>{habit.name}</h3>
                    <p>
                      {streak > 0 ? `${streak} ${streak === 1 ? "day" : "days"} streak` : "No streak yet"} · {weekDone.length}/7 this week
                    </p>
                  </div>
                </div>

                <div className="habit-week" role="group" aria-label={`${habit.name} this week`}>
                  {week.map((day) => {
                    const checked = habit.log.includes(day);
                    const future = day > today;
                    return (
                      <button
                        type="button"
                        key={day}
                        className={cx("habit-day", checked && "is-checked", day === today && "is-today", future && "is-future")}
                        disabled={future}
                        aria-pressed={checked}
                        aria-label={`${formatWeekday(day)} ${formatDate(day)}${checked ? ", done" : ", not done"}`}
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
                    className={cx("btn habit-check-btn", checkedToday && "is-checked")}
                    onClick={toggleToday}
                  >
                    <Icon name="check" size={15} />
                    {checkedToday ? "Done today" : "Check in"}
                  </button>
                  <button type="button" className="icon-btn" aria-label={`Edit ${habit.name}`} onClick={() => setDialog(habit)}>
                    <Icon name="edit" size={16} />
                  </button>
                  <button type="button" className="icon-btn danger" aria-label={`Delete ${habit.name}`} onClick={() => removeHabit(habit)}>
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
  const [name, setName] = useState(habit?.name ?? "");
  const [icon, setIcon] = useState(habit ? habitIconName(habit) : HABIT_ICONS[0]);
  const [color, setColor] = useState(habit?.color ?? LIST_COLORS[0]);
  const [error, setError] = useState("");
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

  const submit = (event: FormEvent) => {
    event.preventDefault();
    if (submittedRef.current) return;
    const clean = name.trim();
    if (!clean) {
      setError("Enter a habit name.");
      return;
    }
    submittedRef.current = true;
    if (habit) {
      dispatch({ type: "habit/update", id: habit.id, patch: { name: clean, icon, color } });
      notify("Habit updated", { tone: "success" });
    } else {
      dispatch({ type: "habit/add", name: clean, emoji: "🌱", icon, color });
      notify("Habit created", { tone: "success" });
    }
    close();
  };

  return (
    <Modal
      open
      onClose={close}
      closing={closing}
      title={habit ? "Edit habit" : "New habit"}
      eyebrow="A daily promise"
      size="sm"
      headerAside={
        <button type="submit" form="habit-form" className="text-btn modal-save">
          {habit ? "Save" : "Create"}
        </button>
      }
      footer={
        <>
          <span />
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
              {state.habits.length + (habit ? 0 : 1)}{" "}
              {state.habits.length + (habit ? 0 : 1) === 1 ? "habit" : "habits"} tracked
            </span>
          </div>
        </div>
      </form>
    </Modal>
  );
}
