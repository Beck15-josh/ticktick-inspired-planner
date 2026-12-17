import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { QuickAdd } from "./QuickAdd";
import { Icon } from "./Icon";
import { useTaskDialog } from "./TaskDialog";
import { openYearReview } from "../lib/uiEvents";
import { cx } from "../lib/utils";

export function TodayQuickActions({ dueDate }: { dueDate: string }) {
  const { openNew } = useTaskDialog();
  const [open, setOpen] = useState(false);

  useEffect(() => {
    setOpen(false);
  }, [dueDate]);

  return (
    <div className={cx("today-quick", open && "is-open")}>
      {open ? (
        <div className="today-quick-tray" id="today-quick-tray">
          <div className="today-quick-tray-head">
            <span>
              <span className="done-new-badge">NEW</span> Task Quick Actions
            </span>
            <button type="button" className="icon-btn tiny" onClick={() => setOpen(false)} aria-label="Close quick actions">
              <Icon name="close" size={15} />
            </button>
          </div>
          <QuickAdd dueDate={dueDate} placeholder="Add something for this day…" />
          <div className="today-quick-grid">
            <button
              type="button"
              onClick={() => {
                setOpen(false);
                openNew({ dueDate });
              }}
            >
              <span className="quick-action-icon"><Icon name="plus" size={17} /></span>
              Task
            </button>
            <button
              type="button"
              onClick={() => {
                setOpen(false);
                openNew({ dueDate, kind: "assignment" });
              }}
            >
              <span className="quick-action-icon"><Icon name="book" size={17} /></span>
              Assignment
            </button>
            <Link to="/habits" onClick={() => setOpen(false)}>
              <span className="quick-action-icon"><Icon name="grid" size={17} /></span>
              Habits
            </Link>
            <Link to="/focus" onClick={() => setOpen(false)}>
              <span className="quick-action-icon"><Icon name="timer" size={17} /></span>
              Flow Timer
            </Link>
            <Link to="/calendar" onClick={() => setOpen(false)}>
              <span className="quick-action-icon"><Icon name="calendar" size={17} /></span>
              Calendar
            </Link>
            <button
              type="button"
              onClick={() => {
                setOpen(false);
                openYearReview();
              }}
            >
              <span className="quick-action-icon"><Icon name="sparkle" size={17} /></span>
              Year in Review
            </button>
          </div>
        </div>
      ) : null}
      <button
        type="button"
        className="today-quick-toggle"
        aria-expanded={open}
        aria-controls="today-quick-tray"
        onClick={() => setOpen((value) => !value)}
      >
        <span className="done-new-badge">NEW</span>
        <span>Task Quick Actions</span>
        <Icon name="chevronDown" size={16} className={cx("quick-toggle-chevron", open && "is-open")} />
      </button>
    </div>
  );
}
