import { useEffect, useMemo, useRef } from "react";
import { createPortal } from "react-dom";
import { useApp } from "../state/AppContext";
import { calendarTaskMap } from "../state/selectors";
import {
  addDays,
  endOfMonth,
  formatMonth,
  isWeekend,
  startOfMonth,
  todayKey,
  weekdayIndex,
} from "../lib/date";
import { cx } from "../lib/utils";
import { Icon } from "./Icon";

interface SelectDaySheetProps {
  open: boolean;
  selected: string;
  onSelect: (date: string) => void;
  onClose: () => void;
  onOpenCalendar: () => void;
}

const WEEKDAYS = ["S", "M", "T", "W", "T", "F", "S"];

interface MonthBlock {
  key: string;
  label: string;
  offset: number;
  days: string[];
}

export function SelectDaySheet({ open, selected, onSelect, onClose, onOpenCalendar }: SelectDaySheetProps) {
  const { state } = useApp();
  const today = todayKey();
  const scrollRef = useRef<HTMLDivElement>(null);
  const monthRefs = useRef<Record<string, HTMLElement | null>>({});
  const listMap = useMemo(() => new Map(state.lists.map((list) => [list.id, list])), [state.lists]);

  const blocks = useMemo<MonthBlock[]>(() => {
    const todayDate = new Date();
    return Array.from({ length: 17 }, (_, index) => {
      const offsetMonths = index - 2;
      const date = new Date(todayDate.getFullYear(), todayDate.getMonth() + offsetMonths, 1);
      const key = `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-01`;
      const start = startOfMonth(key);
      const end = endOfMonth(key);
      const daysCount = Number(end.slice(8, 10));
      const offset = weekdayIndex(start, 0);
      const days = Array.from({ length: daysCount }, (_, dayIndex) => addDays(start, dayIndex));
      return { key, label: formatMonth(start), offset, days };
    });
  }, []);

  const byDate = useMemo(() => {
    const dates: string[] = [];
    blocks.forEach((block) => dates.push(...block.days));
    return calendarTaskMap(state.tasks, dates, today);
  }, [blocks, state.tasks, today]);

  useEffect(() => {
    if (!open) return;
    const previous = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") onClose();
    };
    document.addEventListener("keydown", onKey);
    const raf = requestAnimationFrame(() => {
      const currentMonth = `${today.slice(0, 7)}-01`;
      const target = monthRefs.current[currentMonth];
      const scroller = scrollRef.current;
      if (target && scroller) scroller.scrollTop = target.offsetTop - scroller.offsetTop;
    });
    return () => {
      document.body.style.overflow = previous;
      document.removeEventListener("keydown", onKey);
      cancelAnimationFrame(raf);
    };
  }, [open, onClose, today]);

  if (!open) return null;

  const choose = (date: string) => {
    onSelect(date);
    onClose();
  };

  return createPortal(
    <div className="select-day-layer" role="presentation">
      <section className="select-day-sheet" role="dialog" aria-modal="true" aria-label="Select Day">
        <header className="select-day-head">
          <button type="button" className="select-day-close" onClick={onClose} aria-label="Close day picker">
            <Icon name="close" size={22} />
          </button>
          <h2>Select Day</h2>
          <button type="button" className="select-day-today" onClick={() => choose(today)}>
            Today
          </button>
        </header>
        <div className="select-day-weekdays" aria-hidden="true">
          {WEEKDAYS.map((day, index) => (
            <span key={`${day}-${index}`}>{day}</span>
          ))}
        </div>

        <div className="select-day-scroll" ref={scrollRef}>
          {blocks.map((block) => (
            <section
              key={block.key}
              className="select-month"
              ref={(node) => {
                monthRefs.current[block.key] = node;
              }}
            >
              <h3>{block.label}</h3>
              <div className="select-month-grid">
                {Array.from({ length: block.offset }, (_, index) => (
                  <span key={`blank-${index}`} className="select-day-blank" aria-hidden="true" />
                ))}
                {block.days.map((date) => {
                  const tasks = byDate.get(date) ?? [];
                  const outside = !date.startsWith(block.key.slice(0, 7));
                  const past = date < today;
                  return (
                    <button
                      key={date}
                      type="button"
                      className={cx(
                        "select-day-btn",
                        past && "is-past",
                        isWeekend(date) && "is-weekend",
                        date === today && "is-today",
                        date === selected && "is-selected",
                        outside && "is-outside",
                      )}
                      aria-label={`${date}${tasks.length ? `, ${tasks.length} task${tasks.length === 1 ? "" : "s"}` : ""}`}
                      aria-pressed={date === selected}
                      onClick={() => choose(date)}
                    >
                      <span className="select-day-num">{Number(date.slice(8, 10))}</span>
                      {tasks.length > 0 ? (
                        <span className="select-day-dots" aria-hidden="true">
                          {tasks.map((task) => (
                            <span
                              key={task.id}
                              className={cx("select-day-dot", task.status === "done" && "is-done")}
                              style={{ background: listMap.get(task.listId)?.color ?? "#8e8e93" }}
                            />
                          ))}
                        </span>
                      ) : (
                        <span className="select-day-dots is-empty" aria-hidden="true" />
                      )}
                    </button>
                  );
                })}
              </div>
            </section>
          ))}
          <div className="select-day-footer">
            <button
              type="button"
              className="select-day-calendar-link"
              onClick={() => {
                onClose();
                onOpenCalendar();
              }}
            >
              <Icon name="calendar" size={16} /> Open full calendar
            </button>
          </div>
        </div>
      </section>
    </div>,
    document.body,
  );
}
