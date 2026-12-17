import { useEffect, useMemo, useRef, useState } from "react";
import { NavLink, Outlet, useLocation, useNavigate } from "react-router-dom";
import { useApp } from "../state/AppContext";
import { focusMinutesToday, habitDoneToday, todayOverview } from "../state/selectors";
import { LIST_COLORS } from "../types";
import { INBOX_ID } from "../data/seed";
import { formatLongDate, todayKey } from "../lib/date";
import { cx } from "../lib/utils";
import { useToast } from "./Toast";
import { useTaskDialog } from "./TaskDialog";
import { Icon } from "./Icon";
import { ListIcon } from "./EntityIcon";
import { SearchPalette } from "./SearchPalette";
import { YearInReview } from "./YearInReview";
import { useReminderEngine } from "../hooks/useReminders";
import {
  OPEN_NAV_EVENT,
  OPEN_SEARCH_EVENT,
  OPEN_YEAR_REVIEW_EVENT,
} from "../lib/uiEvents";

const PRIMARY_NAV = [
  { to: "/today", label: "Today", icon: "sun" },
  { to: "/done", label: "Progress", icon: "checkCircle" },
  { to: "/calendar", label: "Calendar", icon: "calendarDays" },
  { to: "/lists", label: "Goals", icon: "folder" },
  { to: "/habits", label: "Habits", icon: "grid" },
  { to: "/inbox", label: "Inbox", icon: "inbox" },
  { to: "/upcoming", label: "Upcoming", icon: "calendarDays" },
  { to: "/completed", label: "Completed", icon: "check" },
  { to: "/focus", label: "Flow Timer", icon: "timer" },
  { to: "/calendars", label: "Calendars", icon: "link" },
];

// Phone dock: Today, Calendar, central add button, Habits, Goals.
const BOTTOM_NAV = [
  { to: "/today", label: "Today", icon: "sun" },
  { to: "/calendar", label: "Calendar", icon: "calendarDays" },
  { to: "/habits", label: "Habits", icon: "grid" },
  { to: "/lists", label: "Goals", icon: "folder" },
];

const OWN_HEAD_PATHS = ["/today", "/done", "/habits", "/lists"];

function Brand() {
  return (
    <div className="brand">
      <span className="brandmark" aria-hidden="true">
        <svg viewBox="0 0 24 24" width="22" height="22" fill="none">
          <path d="m6 12.5 4 4L18 7.5" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      </span>
      <span className="brand-name done-brand-name">Tempo</span>
    </div>
  );
}

export function Shell() {
  const { state, dispatch } = useApp();
  const { openNew } = useTaskDialog();
  const location = useLocation();
  const navigate = useNavigate();
  const [searchOpen, setSearchOpen] = useState(false);
  const [navOpen, setNavOpen] = useState(false);
  const [yearReviewOpen, setYearReviewOpen] = useState(false);
  const closeNavRef = useRef<HTMLButtonElement>(null);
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
    const onSearch = () => setSearchOpen(true);
    const onNav = () => setNavOpen(true);
    const onReview = () => setYearReviewOpen(true);
    window.addEventListener(OPEN_SEARCH_EVENT, onSearch);
    window.addEventListener(OPEN_NAV_EVENT, onNav);
    window.addEventListener(OPEN_YEAR_REVIEW_EVENT, onReview);
    return () => {
      window.removeEventListener(OPEN_SEARCH_EVENT, onSearch);
      window.removeEventListener(OPEN_NAV_EVENT, onNav);
      window.removeEventListener(OPEN_YEAR_REVIEW_EVENT, onReview);
    };
  }, []);

  useEffect(() => {
    document.body.classList.toggle("nav-open", navOpen);
    return () => document.body.classList.remove("nav-open");
  }, [navOpen]);

  // The drawer closes with Escape and returns focus to the button that opened it.
  useEffect(() => {
    if (!navOpen) return;
    const previous = document.activeElement as HTMLElement | null;
    // Wait one frame so the sheet is visible before it takes focus.
    const focusFrame = window.requestAnimationFrame(() => closeNavRef.current?.focus());
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") setNavOpen(false);
    };
    document.addEventListener("keydown", onKey);
    return () => {
      window.cancelAnimationFrame(focusFrame);
      document.removeEventListener("keydown", onKey);
      previous?.focus?.();
    };
  }, [navOpen]);

  // One pass over the task list feeds the navigation, the drawer and the
  // sidebar. The shell stays mounted, so avoid repeating this work per render.
  const summary = useMemo(() => {
    let inboxCount = 0;
    let completedTaskCount = 0;
    const listCounts: Record<string, number> = {};
    state.tasks.forEach((task) => {
      if (task.status === "done") {
        completedTaskCount += 1;
        return;
      }
      if (task.listId === INBOX_ID) inboxCount += 1;
      listCounts[task.listId] = (listCounts[task.listId] ?? 0) + 1;
    });
    const today = todayOverview(state);
    return {
      counts: { "/today": today.left, "/inbox": inboxCount, "/completed": completedTaskCount },
      listCounts,
      pulse: {
        todayDone: today.done,
        todayTotal: today.total,
        todayProgress: today.progress,
        completed: today.completedToday,
        focusMinutes: focusMinutesToday(state),
        habits: habitDoneToday(state),
      },
    };
  }, [state]);
  const { counts, listCounts, pulse } = summary;
  const { completed: completedCount, focusMinutes, habits } = pulse;
  const theme = state.settings.theme;

  const pathname = location.pathname;
  const listMatch = pathname.match(/^\/lists\/([^/]+)$/);
  const activeList = listMatch ? state.lists.find((list) => list.id === listMatch[1]) : undefined;
  const mobileTitle = activeList
    ? activeList.name
    : pathname === "/lists"
      ? "Goals"
      : pathname === "/done"
        ? "Progress"
        : pathname === "/settings"
          ? "Settings"
          : (PRIMARY_NAV.find((item) => item.to === pathname)?.label ?? "Tempo");
  const ownHead = OWN_HEAD_PATHS.includes(pathname);
  const showTopbar = !ownHead;

  const cycleTheme = () => {
    const next = theme === "light" ? "dark" : theme === "dark" ? "system" : "light";
    dispatch({ type: "settings/update", patch: { theme: next } });
  };

  const closeNav = () => setNavOpen(false);

  const isBottomActive = (to: string, isActive: boolean) => {
    if (to === "/lists") return pathname === "/lists" || pathname.startsWith("/lists/");
    if (to === "/calendar") return pathname === "/calendar" || pathname === "/calendars";
    return isActive;
  };

  return (
    <div className="app-shell">
      <aside className="sidebar" aria-label="Main navigation">
        <SidebarContent
          counts={counts}
          listCounts={listCounts}
          pulse={pulse}
          onSearch={() => setSearchOpen(true)}
        />
      </aside>

      <div className="app-main">
        {showTopbar ? (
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
                onClick={() => openNew({ listId: activeList?.id, dueDate: pathname === "/today" ? todayKey() : undefined })}
              >
                <Icon name="plus" size={20} />
              </button>
            </div>
          </header>
        ) : null}

        <main className={cx("page", ownHead && "page-ownhead", pathname === "/today" && "page-today")} key={pathname}>
          <Outlet />
        </main>
      </div>

      <div className="bottom-dock">
        <nav className="bottom-nav" aria-label="Mobile navigation">
          {BOTTOM_NAV.slice(0, 2).map((item) => (
            <NavLink
              key={item.to}
              to={item.to}
              end
              className={({ isActive }) => cx("bottom-nav-item", isBottomActive(item.to, isActive) && "is-active")}
            >
              <Icon name={item.icon} size={21} />
              <span className="bottom-nav-label">{item.label}</span>
            </NavLink>
          ))}
          <button
            type="button"
            className="bottom-add"
            onClick={() => openNew({ listId: activeList?.id, dueDate: pathname === "/today" ? todayKey() : undefined })}
            aria-label="Add task"
          >
            <Icon name="plus" size={25} />
          </button>
          {BOTTOM_NAV.slice(2).map((item) => (
            <NavLink
              key={item.to}
              to={item.to}
              end={item.to !== "/lists"}
              className={({ isActive }) => cx("bottom-nav-item", isBottomActive(item.to, isActive) && "is-active")}
            >
              <Icon name={item.icon} size={21} />
              <span className="bottom-nav-label">{item.label}</span>
            </NavLink>
          ))}
        </nav>
      </div>

      <div className={cx("drawer-layer", navOpen && "is-open")} aria-hidden={!navOpen}>
        <div className="drawer-backdrop" onClick={closeNav} />
        <div className="drawer-panel" role="dialog" aria-modal="true" aria-label="All sections">
          <div className="drawer-head">
            <Brand />
            <button ref={closeNavRef} type="button" className="icon-btn close-btn" onClick={closeNav} aria-label="Close navigation">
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
                  <strong>{completedCount}</strong>
                  <span>completed</span>
                </div>
                <div>
                  <strong>{focusMinutes}</strong>
                  <span>focus minutes</span>
                </div>
                <div>
                  <strong>{habits.total ? `${habits.done}/${habits.total}` : "—"}</strong>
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
      <YearInReview open={yearReviewOpen} onClose={() => setYearReviewOpen(false)} />
    </div>
  );
}

interface SidebarContentProps {
  counts: Record<string, number>;
  listCounts: Record<string, number>;
  pulse: {
    todayDone: number;
    todayTotal: number;
    todayProgress: number;
    completed: number;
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
  const cycleTheme = () => {
    const next = theme === "light" ? "dark" : theme === "dark" ? "system" : "light";
    dispatch({ type: "settings/update", patch: { theme: next } });
  };

  const createList = () => {
    const name = listName.trim();
    if (!name) return;
    // A fast double Enter must not make two goals.
    if (Date.now() - listSubmitRef.current < 500) return;
    listSubmitRef.current = Date.now();
    dispatch({
      type: "list/add",
      name,
      color: LIST_COLORS[state.lists.length % LIST_COLORS.length],
      emoji: "📋",
      icon: "target",
    });
    setListName("");
    setNewListOpen(false);
    notify("Goal created", { tone: "success" });
  };

  return (
    <>
      <div className="side-brand">
        <Brand />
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
          <p className="side-heading">Goals</p>
          <button
            type="button"
            className="icon-btn tiny"
            aria-label="New goal"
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
              placeholder="Goal name"
              aria-label="New goal name"
              autoFocus
              onKeyDown={(event) => {
                if (event.key === "Escape") setNewListOpen(false);
              }}
            />
            <button type="submit" className="icon-btn tiny" aria-label="Create goal">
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
          All goals <Icon name="arrowRight" size={13} />
        </NavLink>
      </div>

      <div className="side-foot">
        <div className="pulse-card">
          <div className="pulse-card-head">
            <span>Daily pulse</span>
            <strong key={pulse.todayProgress}>{pulse.todayProgress}%</strong>
          </div>
          <div className="pulse-bar">
            <span style={{ width: `${pulse.todayProgress}%` }} />
          </div>
          <p>
            {pulse.todayTotal
              ? `${pulse.todayDone} of ${pulse.todayTotal} today · ${pulse.habits.done}/${pulse.habits.total} habits`
              : `Nothing scheduled today · ${pulse.habits.done}/${pulse.habits.total} habits`}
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
