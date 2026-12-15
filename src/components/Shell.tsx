import { useEffect, useMemo, useRef, useState } from "react";
import { NavLink, Outlet, useLocation, useNavigate } from "react-router-dom";
import { useApp } from "../state/AppContext";
import { completedToday, focusMinutesToday, habitDoneToday } from "../state/selectors";
import { LIST_COLORS } from "../types";
import { INBOX_ID } from "../data/seed";
import { formatLongDate, todayKey } from "../lib/date";
import { cx } from "../lib/utils";
import { useToast } from "./Toast";
import { useTaskDialog } from "./TaskDialog";
import { Icon } from "./Icon";
import { ListIcon } from "./EntityIcon";
import { SearchPalette } from "./SearchPalette";
import { useReminderEngine } from "../hooks/useReminders";

const PRIMARY_NAV = [
  { to: "/today", label: "Today", icon: "sun" },
  { to: "/inbox", label: "Inbox", icon: "inbox" },
  { to: "/upcoming", label: "Upcoming", icon: "calendarDays" },
  { to: "/completed", label: "Completed", icon: "checkCircle" },
  { to: "/calendar", label: "Calendar", icon: "calendar" },
  { to: "/calendars", label: "Calendars", icon: "link" },
  { to: "/habits", label: "Habits", icon: "leaf" },
  { to: "/focus", label: "Focus", icon: "timer" },
];

const BOTTOM_NAV = [
  { to: "/today", label: "Today", icon: "sun" },
  { to: "/calendar", label: "Calendar", icon: "calendar" },
  { to: "/lists", label: "Lists", icon: "folder" },
  { to: "/habits", label: "Habits", icon: "leaf" },
];

const MORE_PATHS = ["/inbox", "/upcoming", "/completed", "/focus", "/settings", "/calendars"];

export function Shell() {
  const { state, dispatch } = useApp();
  const { openNew } = useTaskDialog();
  const location = useLocation();
  const navigate = useNavigate();
  const [searchOpen, setSearchOpen] = useState(false);
  const [navOpen, setNavOpen] = useState(false);
  useReminderEngine();

  useEffect(() => {
    setNavOpen(false);
    // Jump to the top at once. Smooth scrolling here makes a page change feel slow.
    window.scrollTo({ top: 0, left: 0, behavior: "instant" as ScrollBehavior });
  }, [location.pathname]);

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === "k") {
        event.preventDefault();
        setSearchOpen(true);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  useEffect(() => {
    document.body.classList.toggle("nav-open", navOpen);
    return () => document.body.classList.remove("nav-open");
  }, [navOpen]);

  // One pass over the task list feeds the navigation, the drawer and the
  // sidebar. The shell stays mounted, so avoid repeating this work per render.
  const summary = useMemo(() => {
    const today = todayKey();
    let inboxCount = 0;
    let completedTaskCount = 0;
    let todayOpen = 0;
    let todayDone = 0;
    let todayTotal = 0;
    const listCounts: Record<string, number> = {};
    state.tasks.forEach((task) => {
      const dueToday = task.dueDate === today;
      if (dueToday) {
        todayTotal += 1;
        if (task.status === "done") todayDone += 1;
      }
      if (task.status === "done") {
        completedTaskCount += 1;
        return;
      }
      if (dueToday) todayOpen += 1;
      if (task.listId === INBOX_ID) inboxCount += 1;
      listCounts[task.listId] = (listCounts[task.listId] ?? 0) + 1;
    });
    return {
      counts: { "/today": todayOpen, "/inbox": inboxCount, "/completed": completedTaskCount },
      listCounts,
      pulse: {
        todayDone,
        todayTotal,
        done: completedToday(state),
        focusMinutes: focusMinutesToday(state),
        habits: habitDoneToday(state),
      },
    };
  }, [state]);
  const { counts, listCounts, pulse } = summary;
  const { done: doneCount, focusMinutes, habits } = pulse;
  const theme = state.settings.theme;

  const listMatch = location.pathname.match(/^\/lists\/([^/]+)$/);
  const activeList = listMatch ? state.lists.find((list) => list.id === listMatch[1]) : undefined;
  const mobileTitle = activeList
    ? activeList.name
    : location.pathname === "/lists"
      ? "Lists"
      : location.pathname === "/settings"
        ? "Settings"
        : (PRIMARY_NAV.find((item) => item.to === location.pathname)?.label ?? "Tempo");
  const moreActive = navOpen || MORE_PATHS.some((path) => location.pathname.startsWith(path));

  const cycleTheme = () => {
    const next = theme === "light" ? "dark" : theme === "dark" ? "system" : "light";
    dispatch({ type: "settings/update", patch: { theme: next } });
  };

  const closeNav = () => setNavOpen(false);

  return (
    <div className="app-shell">
      <aside className="sidebar" aria-label="Main navigation">
        <SidebarContent
          counts={counts}
          listCounts={listCounts}
          pulse={pulse}
          onSearch={() => setSearchOpen(true)}
          onNavigate={undefined}
        />
      </aside>

      <div className="app-main">
        <header className="mobile-topbar">
          <button type="button" className="icon-btn" onClick={() => setNavOpen(true)} aria-label="Open navigation">
            <Icon name="menu" size={20} />
          </button>
          <button type="button" className="mobile-title" onClick={() => navigate("/today")}>
            {mobileTitle}
          </button>
          <div className="mobile-topbar-actions">
            <button type="button" className="icon-btn" aria-label="Search" onClick={() => setSearchOpen(true)}>
              <Icon name="search" size={19} />
            </button>
            <button
              type="button"
              className="icon-btn accent"
              aria-label="Add task"
              onClick={() => openNew({ listId: activeList?.id, dueDate: location.pathname === "/today" ? todayKey() : undefined })}
            >
              <Icon name="plus" size={20} />
            </button>
          </div>
        </header>

        <main className="page" key={location.pathname}>
          <Outlet />
        </main>
      </div>

      <nav className="bottom-nav" aria-label="Mobile navigation">
        {BOTTOM_NAV.map((item) => (
          <NavLink key={item.to} to={item.to} className={({ isActive }) => cx("bottom-nav-item", isActive && "is-active")}>
            <Icon name={item.icon} size={21} />
            <span>{item.label}</span>
          </NavLink>
        ))}
        <button
          type="button"
          className={cx("bottom-nav-item", moreActive && "is-active")}
          onClick={() => setNavOpen(true)}
          aria-label="More sections"
        >
          <Icon name="menu" size={21} />
          <span>More</span>
        </button>
      </nav>

      <div className={cx("drawer-layer", navOpen && "is-open")} aria-hidden={!navOpen}>
        <div className="drawer-backdrop" onClick={closeNav} />
        <div className="drawer-panel" role="dialog" aria-modal="true" aria-label="All sections">
          <div className="drawer-head">
            <div className="brand">
              <span className="brandmark" aria-hidden="true">
                <svg viewBox="0 0 24 24" width="22" height="22" fill="none">
                  <path d="m6 12.5 4 4L18 7.5" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" />
                </svg>
              </span>
              <span className="brand-name">Tempo</span>
            </div>
            <button type="button" className="icon-btn close-btn" onClick={closeNav} aria-label="Close navigation">
              <Icon name="close" size={20} />
            </button>
          </div>
          <div className="drawer-body">
            <SidebarContent
              counts={counts}
              listCounts={listCounts}
              pulse={pulse}
              onSearch={() => {
                setNavOpen(false);
                setSearchOpen(true);
              }}
              onNavigate={closeNav}
            />
            <div className="drawer-pulse">
              <p className="side-heading">Today at a glance</p>
              <div className="pulse-row">
                <div>
                  <strong>{doneCount}</strong>
                  <span>done</span>
                </div>
                <div>
                  <strong>{focusMinutes}</strong>
                  <span>focus minutes</span>
                </div>
                <div>
                  <strong>
                    {habits.done}/{habits.total}
                  </strong>
                  <span>habits</span>
                </div>
              </div>
            </div>
          </div>
          <div className="drawer-foot">
            <button type="button" className="drawer-theme" onClick={cycleTheme}>
              <Icon name={theme === "dark" ? "moon" : theme === "system" ? "settings" : "sun"} size={18} />
              Theme: {theme === "system" ? "System" : theme === "dark" ? "Dark" : "Light"}
            </button>
            <NavLink to="/settings" className="drawer-theme" onClick={closeNav}>
              <Icon name="settings" size={18} /> Settings
            </NavLink>
          </div>
        </div>
      </div>

      <SearchPalette open={searchOpen} onClose={() => setSearchOpen(false)} />
    </div>
  );
}

interface SidebarContentProps {
  counts: Record<string, number>;
  listCounts: Record<string, number>;
  pulse: {
    todayDone: number;
    todayTotal: number;
    done: number;
    focusMinutes: number;
    habits: { done: number; total: number };
  };
  onSearch: () => void;
  onNavigate?: () => void;
}

function SidebarContent({ counts, listCounts, pulse, onSearch, onNavigate }: SidebarContentProps) {
  const { state, dispatch } = useApp();
  const { notify } = useToast();
  const navigate = useNavigate();
  const [newListOpen, setNewListOpen] = useState(false);
  const [listName, setListName] = useState("");
  const listSubmitRef = useRef(0);
  const theme = state.settings.theme;
  const pulsePercent = pulse.todayTotal
    ? Math.round((pulse.todayDone / pulse.todayTotal) * 100)
    : 0;

  const cycleTheme = () => {
    const next = theme === "light" ? "dark" : theme === "dark" ? "system" : "light";
    dispatch({ type: "settings/update", patch: { theme: next } });
  };

  const createList = () => {
    const name = listName.trim();
    if (!name) return;
    // A fast double Enter must not make two lists.
    if (Date.now() - listSubmitRef.current < 500) return;
    listSubmitRef.current = Date.now();
    dispatch({
      type: "list/add",
      name,
      color: LIST_COLORS[state.lists.length % LIST_COLORS.length],
      emoji: "📋",
      icon: "list",
    });
    setListName("");
    setNewListOpen(false);
    notify("List created", { tone: "success" });
  };

  return (
    <>
      <div className="side-brand">
        <div className="brand">
          <span className="brandmark" aria-hidden="true">
            <svg viewBox="0 0 24 24" width="22" height="22" fill="none">
              <path d="m6 12.5 4 4L18 7.5" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" />
            </svg>
          </span>
          <span className="brand-name">Tempo</span>
        </div>
        <p className="side-date">{formatLongDate(todayKey())}</p>
      </div>

      <button type="button" className="search-trigger" onClick={onSearch}>
        <Icon name="search" size={17} />
        <span>Search</span>
        <kbd>⌘K</kbd>
      </button>

      <nav className="side-nav">
        {PRIMARY_NAV.map((item) => (
          <NavLink
            key={item.to}
            to={item.to}
            onClick={onNavigate}
            className={({ isActive }) => cx("side-link", isActive && "is-active")}
          >
            <Icon name={item.icon} size={18} />
            <span>{item.label}</span>
            {counts[item.to] ? <span className="side-count">{counts[item.to]}</span> : null}
          </NavLink>
        ))}
      </nav>

      <div className="side-lists">
        <div className="side-heading-row">
          <p className="side-heading">Lists</p>
          <button
            type="button"
            className="icon-btn tiny"
            aria-label="New list"
            onClick={() => setNewListOpen((value) => !value)}
          >
            <Icon name="plus" size={15} />
          </button>
        </div>
        {newListOpen ? (
          <form
            className="side-new-list"
            onSubmit={(event) => {
              event.preventDefault();
              createList();
            }}
          >
            <input
              value={listName}
              onChange={(event) => setListName(event.target.value)}
              placeholder="List name"
              aria-label="New list name"
              autoFocus
              onKeyDown={(event) => {
                if (event.key === "Escape") setNewListOpen(false);
              }}
            />
            <button type="submit" className="icon-btn tiny" aria-label="Create list">
              <Icon name="check" size={14} />
            </button>
          </form>
        ) : null}
        <div className="side-list-links">
          {state.lists.map((list) => {
            const count = listCounts[list.id] ?? 0;
            return (
              <NavLink
                key={list.id}
                to={`/lists/${list.id}`}
                onClick={onNavigate}
                className={({ isActive }) => cx("side-list-link", isActive && "is-active")}
              >
                <span className="list-dot" style={{ background: list.color }} />
                <span className="side-list-emoji">
                  <ListIcon list={list} size={14} />
                </span>
                <span className="side-list-name">{list.name}</span>
                {count ? <span className="side-count">{count}</span> : null}
              </NavLink>
            );
          })}
        </div>
        <NavLink to="/lists" onClick={onNavigate} className="side-more-link">
          All lists <Icon name="arrowRight" size={13} />
        </NavLink>
      </div>

      <div className="side-foot">
        <div className="pulse-card">
          <div className="pulse-card-head">
            <span>Daily pulse</span>
            <strong>{pulsePercent}%</strong>
          </div>
          <div className="pulse-bar">
            <span style={{ width: `${pulsePercent}%` }} />
          </div>
          <p>
            {pulse.todayDone} of {pulse.todayTotal} tasks · {pulse.habits.done}/{pulse.habits.total} habits
          </p>
        </div>
        <NavLink to="/settings" onClick={onNavigate} className={({ isActive }) => cx("side-link settings-link", isActive && "is-active")}>
          <Icon name="settings" size={18} />
          <span>Settings</span>
        </NavLink>
        <button type="button" className="theme-toggle" onClick={cycleTheme}>
          <Icon name={theme === "dark" ? "moon" : theme === "system" ? "settings" : "sun"} size={16} />
          <span>{theme === "system" ? "System theme" : theme === "dark" ? "Dark theme" : "Light theme"}</span>
          <span className="theme-toggle-dot" />
        </button>
        <button type="button" className="side-invite" onClick={() => navigate("/focus")}>
          <span className="side-invite-mark">
            <Icon name="timer" size={16} />
          </span>
          <span>
            <strong>Ready to focus?</strong>
            <small>{pulse.focusMinutes} min today</small>
          </span>
          <Icon name="arrowRight" size={15} />
        </button>
      </div>
    </>
  );
}
