import { useEffect, useMemo, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import { useApp } from "../state/AppContext";
import { useTaskDialog } from "./TaskDialog";
import { relativeDay } from "../lib/date";
import { Icon } from "./Icon";

const PAGE_LINKS = [
  { to: "/today", label: "Today", icon: "calendar" },
  { to: "/done", label: "Done! stats", icon: "checkCircle" },
  { to: "/inbox", label: "Inbox", icon: "inbox" },
  { to: "/upcoming", label: "Upcoming", icon: "calendarDays" },
  { to: "/calendar", label: "Calendar", icon: "calendar" },
  { to: "/calendars", label: "Calendars", icon: "link" },
  { to: "/habits", label: "Habits", icon: "grid" },
  { to: "/focus", label: "Flow Timer", icon: "timer" },
  { to: "/lists", label: "Goals", icon: "folder" },
  { to: "/completed", label: "Completed", icon: "check" },
  { to: "/settings", label: "Settings", icon: "settings" },
];

export function SearchPalette({ open, onClose }: { open: boolean; onClose: () => void }) {
  const { state } = useApp();
  const { openTask } = useTaskDialog();
  const navigate = useNavigate();
  const [query, setQuery] = useState("");
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (!open) {
      setQuery("");
      return;
    }
    const raf = requestAnimationFrame(() => inputRef.current?.focus());
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") onClose();
    };
    document.addEventListener("keydown", onKey);
    const previous = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      cancelAnimationFrame(raf);
      document.removeEventListener("keydown", onKey);
      document.body.style.overflow = previous;
    };
  }, [open, onClose]);

  const normalized = query.trim().toLowerCase();

  const tasks = useMemo(() => {
    if (!normalized) return [];
    return state.tasks
      .filter((task) => {
        const haystack = `${task.title} ${task.notes}`.toLowerCase();
        return haystack.includes(normalized);
      })
      .sort((a, b) => Number(a.status === "done") - Number(b.status === "done"))
      .slice(0, 8);
  }, [state.tasks, normalized]);

  const pages = useMemo(() => {
    if (!normalized) return PAGE_LINKS.slice(0, 4);
    return PAGE_LINKS.filter((page) => page.label.toLowerCase().includes(normalized));
  }, [normalized]);

  if (!open) return null;

  return (
    <div className="search-layer" role="presentation">
      <div className="search-backdrop" onClick={onClose} aria-hidden="true" />
      <div className="search-panel" role="dialog" aria-modal="true" aria-label="Search">
        <div className="search-input-wrap">
          <Icon name="search" size={18} />
          <input
            ref={inputRef}
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder="Search tasks or pages…"
            aria-label="Search"
          />
          <button type="button" className="search-cancel" onClick={onClose}>
            Cancel
          </button>
        </div>
        <div className="search-results">
          {tasks.length > 0 ? (
            <section>
              <p className="menu-label">Tasks</p>
              {tasks.map((task) => {
                const list = state.lists.find((item) => item.id === task.listId);
                return (
                  <button
                    type="button"
                    key={task.id}
                    className="search-result"
                    onClick={() => {
                      onClose();
                      openTask(task);
                    }}
                  >
                    <span className="search-result-icon">
                      <Icon name={task.status === "done" ? "check" : "target"} size={15} />
                    </span>
                    <span className="search-result-body">
                      <span className="search-result-title">{task.title}</span>
                      <span className="search-result-meta">
                        {list?.name}
                        {task.dueDate ? ` · ${relativeDay(task.dueDate)}` : " · No date"}
                      </span>
                    </span>
                  </button>
                );
              })}
            </section>
          ) : null}

          {pages.length > 0 ? (
            <section>
              <p className="menu-label">{normalized ? "Pages" : "Go to"}</p>
              <div className="search-pages">
                {pages.map((page) => (
                  <button
                    type="button"
                    key={page.to}
                    className="search-page"
                    onClick={() => {
                      onClose();
                      navigate(page.to);
                    }}
                  >
                    <Icon name={page.icon} size={16} />
                    {page.label}
                  </button>
                ))}
              </div>
            </section>
          ) : null}

          {normalized && tasks.length === 0 && pages.length === 0 ? (
            <p className="search-empty">No results for “{query.trim()}”. Try a different word.</p>
          ) : null}
        </div>
      </div>
    </div>
  );
}
