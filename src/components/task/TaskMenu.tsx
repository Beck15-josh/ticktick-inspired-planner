import { useEffect, useLayoutEffect, useRef, useState } from "react";
import type { Task, TaskList, TaskStatus } from "../../types";
import { useAppDispatch } from "../../state/AppContext";
import { useCalendar } from "../../calendar/CalendarContext";
import { useToast } from "../Toast";
import { useConfirm } from "../Confirm";
import { useTaskDialog } from "../TaskDialog";
import { Icon } from "../Icon";
import { cx } from "../../lib/utils";
import { completionMessage, taskNoun } from "../../lib/taskText";

const STATUS_OPTIONS: { value: TaskStatus; label: string }[] = [
  { value: "todo", label: "To do" },
  { value: "doing", label: "In progress" },
  { value: "done", label: "Completed" },
];

export function TaskMenu({
  task,
  align = "right",
  lists,
}: {
  task: Task;
  align?: "left" | "right";
  lists: TaskList[];
}) {
  const dispatch = useAppDispatch();
  const {
    settings: calendarSettings,
    sendTaskToGoogle,
    removeTaskFromGoogle,
    isTaskLinked,
  } = useCalendar();
  const { notify } = useToast();
  const confirm = useConfirm();
  const { openTask } = useTaskDialog();
  const [open, setOpen] = useState(false);
  const [googleBusy, setGoogleBusy] = useState(false);
  const [placement, setPlacement] = useState<"down" | "up">("down");
  const [maxHeight, setMaxHeight] = useState<number | null>(null);
  const wrapRef = useRef<HTMLDivElement>(null);
  const menuRef = useRef<HTMLDivElement>(null);
  const googleCalendarId = calendarSettings.googleWriteCalendarId;
  const linked = isTaskLinked(task.id);
  const noun = taskNoun(task);

  useEffect(() => {
    if (!open) return;
    const onPointer = (event: PointerEvent) => {
      if (!wrapRef.current?.contains(event.target as Node)) setOpen(false);
    };
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") setOpen(false);
    };
    const onScroll = (event: Event) => {
      // Scrolling the menu itself is fine. Any page scroll would detach it.
      if (event.target instanceof Node && menuRef.current?.contains(event.target)) return;
      setOpen(false);
    };
    const onResize = () => setOpen(false);
    document.addEventListener("pointerdown", onPointer);
    document.addEventListener("keydown", onKey);
    window.addEventListener("scroll", onScroll, true);
    window.addEventListener("resize", onResize);
    return () => {
      document.removeEventListener("pointerdown", onPointer);
      document.removeEventListener("keydown", onKey);
      window.removeEventListener("scroll", onScroll, true);
      window.removeEventListener("resize", onResize);
    };
  }, [open]);

  // Open upward when the row is low on the screen, and never let the menu
  // extend beyond the visible viewport. The layout effect runs before paint.
  useLayoutEffect(() => {
    if (!open) {
      setPlacement("down");
      setMaxHeight(null);
      return;
    }
    const wrap = wrapRef.current;
    const menu = menuRef.current;
    if (!wrap || !menu) return;
    const rect = wrap.getBoundingClientRect();
    const margin = 8;
    const above = rect.top - margin;
    const below = window.innerHeight - rect.bottom - margin;
    const next = below < Math.min(menu.scrollHeight, 430) && above > below ? "up" : "down";
    setPlacement(next);
    setMaxHeight(Math.min(430, Math.max(160, next === "up" ? above : below)));
  }, [open]);

  const setStatus = (status: TaskStatus) => {
    dispatch({ type: "task/status", id: task.id, status });
    if (status === "done") {
      notify(completionMessage(task), { tone: "success" });
    }
    setOpen(false);
  };

  const duplicate = () => {
    dispatch({ type: "task/duplicate", id: task.id });
    notify("Task duplicated");
    setOpen(false);
  };

  const remove = async () => {
    setOpen(false);
    const ok = await confirm({
      title: task.source ? `Delete this imported ${noun}?` : `Delete this ${noun}?`,
      message: task.source
        ? `“${task.title}” will be removed from Tempo. The original event in ${task.source.calendarName ?? "its calendar"} is not deleted, and Tempo will keep it hidden from this calendar view.`
        : `“${task.title}” will be removed from every view. This cannot be undone.`,
      confirmLabel: `Delete ${noun}`,
      danger: true,
    });
    if (!ok) return;
    dispatch({ type: "task/delete", id: task.id });
    notify(noun === "assignment" ? "Assignment deleted" : "Task deleted");
  };

  const sendToGoogle = async () => {
    setOpen(false);
    setGoogleBusy(true);
    try {
      await sendTaskToGoogle(task);
    } catch (cause) {
      notify(cause instanceof Error ? cause.message : "Could not send this task to Google Calendar.");
    } finally {
      setGoogleBusy(false);
    }
  };

  const removeFromGoogle = async () => {
    setOpen(false);
    const ok = await confirm({
      title: "Remove the Google Calendar copy?",
      message: `The Tempo task stays. Only “${task.title}” is removed from Google Calendar.`,
      confirmLabel: "Remove copy",
      danger: true,
    });
    if (!ok) return;
    setGoogleBusy(true);
    try {
      await removeTaskFromGoogle(task.id);
    } catch (cause) {
      notify(cause instanceof Error ? cause.message : "Could not remove the Google Calendar copy.");
    } finally {
      setGoogleBusy(false);
    }
  };

  return (
    <div className="task-menu-wrap" ref={wrapRef}>
      <button
        type="button"
        className="icon-btn task-menu-btn"
        aria-label={`Actions for ${task.title}`}
        aria-haspopup="menu"
        aria-expanded={open}
        onClick={(event) => {
          event.stopPropagation();
          setOpen((value) => !value);
        }}
      >
        <Icon name="more" size={18} />
      </button>
      {open ? (
        <div
          ref={menuRef}
          className={cx("task-menu", placement === "up" && "opens-up", align === "left" && "align-left")}
          style={maxHeight ? { maxHeight } : undefined}
          role="menu"
          onClick={(event) => event.stopPropagation()}
        >
          <button type="button" role="menuitem" onClick={() => { setOpen(false); openTask(task); }}>
            <Icon name="edit" size={15} /> Edit {noun}
          </button>
          <button
            type="button"
            role="menuitemcheckbox"
            aria-checked={task.important === true}
            onClick={() => {
              dispatch({ type: "task/update", id: task.id, patch: { important: task.important !== true } });
              notify(task.important ? "Removed from Important" : "Marked as Important");
              setOpen(false);
            }}
          >
            <Icon name="star" size={15} /> {task.important ? "Remove important" : "Mark important"}
            {task.important ? <Icon name="check" size={14} /> : null}
          </button>
          <button
            type="button"
            role="menuitemcheckbox"
            aria-checked={task.liked === true}
            onClick={() => {
              dispatch({ type: "task/update", id: task.id, patch: { liked: task.liked !== true } });
              notify(task.liked ? "Removed from Liked" : "Marked as Liked");
              setOpen(false);
            }}
          >
            <Icon name="heart" size={15} /> {task.liked ? "Unlike" : "Like"}
            {task.liked ? <Icon name="check" size={14} /> : null}
          </button>
          <div className="menu-divider" />
          <p className="menu-label">Status</p>
          {STATUS_OPTIONS.map((option) => (
            <button
              type="button"
              role="menuitemradio"
              aria-checked={task.status === option.value}
              key={option.value}
              className="menu-radio"
              onClick={() => setStatus(option.value)}
            >
              <span className={cx("status-dot", `status-${option.value}`)} />
              {option.label}
              {task.status === option.value ? <Icon name="check" size={14} /> : null}
            </button>
          ))}
          <div className="menu-divider" />
          <p className="menu-label">Move to list</p>
          {lists.map((list) => (
            <button
              type="button"
              role="menuitemradio"
              aria-checked={task.listId === list.id}
              key={list.id}
              className="menu-radio"
              onClick={() => {
                dispatch({ type: "task/update", id: task.id, patch: { listId: list.id } });
                notify(`Moved to ${list.name}`);
                setOpen(false);
              }}
            >
              <span className="list-dot" style={{ background: list.color }} />
              <span className="menu-truncate">{list.name}</span>
              {task.listId === list.id ? <Icon name="check" size={14} /> : null}
            </button>
          ))}
          <div className="menu-divider" />
          <button type="button" role="menuitem" onClick={duplicate}>
            <Icon name="plus" size={15} /> Duplicate
          </button>
          {googleCalendarId && !task.source ? (
            <>
              <div className="menu-divider" />
              <button
                type="button"
                role="menuitem"
                onClick={() => void sendToGoogle()}
                disabled={googleBusy || !task.dueDate}
                title={task.dueDate ? undefined : "Add a date to this task first"}
              >
                <Icon name="calendar" size={15} />
                {googleBusy ? "Saving…" : linked ? "Update Google Calendar" : "Add to Google Calendar"}
              </button>
              {linked ? (
                <button type="button" role="menuitem" onClick={() => void removeFromGoogle()} disabled={googleBusy}>
                  <Icon name="close" size={15} /> Remove Google copy
                </button>
              ) : null}
            </>
          ) : null}
          <button type="button" role="menuitem" className="menu-danger" onClick={remove}>
            <Icon name="trash" size={15} /> Delete
          </button>
        </div>
      ) : null}
    </div>
  );
}
