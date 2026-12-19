import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type FormEvent,
  type ReactNode,
} from "react";
import type { Priority, RepeatRule, Subtask, Task, TaskDraft, TaskKind } from "../types";
import { PRIORITY_META, REMINDER_META, REPEAT_META } from "../types";
import { addDays, formatDate, todayKey } from "../lib/date";
import { repeatFromKey, repeatLabel, repeatToKey } from "../lib/recurrence";
import { cx, uid } from "../lib/utils";
import { INBOX_ID, makeTask } from "../data/seed";
import { useApp } from "../state/AppContext";
import { useToast } from "./Toast";
import { useConfirm } from "./Confirm";
import { Modal } from "./Modal";
import { Icon } from "./Icon";

interface TaskDialogContextValue {
  openNew: (defaults?: Partial<TaskDraft>) => void;
  openTask: (task: Task | string, defaults?: Partial<TaskDraft>) => void;
}

const TaskDialogContext = createContext<TaskDialogContextValue | null>(null);

interface ActiveDialog {
  key: number;
  mode: "new" | "edit";
  taskId?: string;
  defaults: Partial<TaskDraft>;
}

export function TaskDialogProvider({ children }: { children: ReactNode }) {
  const [active, setActive] = useState<ActiveDialog | null>(null);
  const [closing, setClosing] = useState(false);
  const closeTimer = useRef<number | null>(null);
  const { state } = useApp();

  const clearCloseTimer = useCallback(() => {
    if (closeTimer.current !== null) {
      window.clearTimeout(closeTimer.current);
      closeTimer.current = null;
    }
  }, []);

  const openNew = useCallback(
    (defaults: Partial<TaskDraft> = {}) => {
      clearCloseTimer();
      setClosing(false);
      setActive({ key: Date.now(), mode: "new", defaults });
    },
    [clearCloseTimer],
  );

  const openTask = useCallback(
    (task: Task | string, defaults: Partial<TaskDraft> = {}) => {
      clearCloseTimer();
      setClosing(false);
      const id = typeof task === "string" ? task : task.id;
      setActive({ key: Date.now(), mode: "edit", taskId: id, defaults });
    },
    [clearCloseTimer],
  );

  const close = useCallback(() => {
    if (closeTimer.current !== null) return;
    setClosing(true);
    closeTimer.current = window.setTimeout(() => {
      closeTimer.current = null;
      setActive(null);
      setClosing(false);
    }, 170);
  }, []);

  useEffect(
    () => () => {
      clearCloseTimer();
    },
    [clearCloseTimer],
  );

  const task = active?.mode === "edit" ? state.tasks.find((item) => item.id === active.taskId) : undefined;
  const showEditor = Boolean(active && (active.mode === "new" || task));
  // The provider re-renders when tasks change. Keep the context object stable so
  // task rows do not all re-render with it.
  const dialogValue = useMemo(() => ({ openNew, openTask }), [openNew, openTask]);

  return (
    <TaskDialogContext.Provider value={dialogValue}>
      {children}
      {showEditor ? (
        <TaskEditor
          key={active!.key}
          task={task}
          defaults={active!.defaults}
          closing={closing}
          onClose={close}
        />
      ) : null}
    </TaskDialogContext.Provider>
  );
}

export function useTaskDialog(): TaskDialogContextValue {
  const context = useContext(TaskDialogContext);
  if (!context) throw new Error("useTaskDialog must be used inside TaskDialogProvider");
  return context;
}

interface TaskEditorProps {
  task?: Task;
  defaults: Partial<TaskDraft>;
  closing?: boolean;
  onClose: () => void;
}

function TaskEditor({ task, defaults, closing, onClose }: TaskEditorProps) {
  const { state, dispatch } = useApp();
  const { notify } = useToast();
  const confirm = useConfirm();
  const isNew = !task;
  const isDone = task?.status === "done";
  const source = task?.source ?? defaults.source;

  const initialList = task?.listId ?? defaults.listId ?? state.lists[0]?.id ?? INBOX_ID;
  const initialKind: TaskKind = task
    ? task.kind === "assignment"
      ? "assignment"
      : "task"
    : defaults.kind === "assignment"
      ? "assignment"
      : "task";
  // Canvas assignments come from Canvas as schoolwork. They stay assignments.
  const kindLocked = source?.type === "canvas" && initialKind === "assignment";
  const [title, setTitle] = useState(task?.title ?? defaults.title ?? "");
  const [kind, setKind] = useState<TaskKind>(initialKind);
  const [notes, setNotes] = useState(task?.notes ?? defaults.notes ?? "");
  const [listId, setListId] = useState(initialList);
  const [dueDate, setDueDate] = useState<string>(task?.dueDate ?? defaults.dueDate ?? "");
  const [dueTime, setDueTime] = useState<string>(task?.dueTime ?? defaults.dueTime ?? "");
  const [reminder, setReminder] = useState<string>(
    String(task?.reminder ?? defaults.reminder ?? ""),
  );
  const [priority, setPriority] = useState<Priority>(task?.priority ?? defaults.priority ?? "none");
  const [important, setImportant] = useState(
    task ? task.important === true : defaults.important === true,
  );
  const [liked, setLiked] = useState(task ? task.liked === true : defaults.liked === true);
  const [repeatKey, setRepeatKey] = useState(repeatToKey(task?.repeat ?? defaults.repeat ?? null));
  const [showDailyUntilDue, setShowDailyUntilDue] = useState(
    task
      ? task.showDailyUntilDue === true && task.dueDate !== null
      : defaults.showDailyUntilDue === true && Boolean(defaults.dueDate),
  );
  const [subtasks, setSubtasks] = useState<Subtask[]>(task?.subtasks ?? defaults.subtasks ?? []);
  const [subtaskInput, setSubtaskInput] = useState("");
  const [error, setError] = useState("");
  const submittedRef = useRef(false);
  const [advancedOpen, setAdvancedOpen] = useState(
    Boolean(task && (task.subtasks.length > 0 || task.reminder !== null || task.repeat)),
  );
  useEffect(() => {
    if (!dueDate) {
      if (reminder) setReminder("");
      setShowDailyUntilDue(false);
    }
  }, [dueDate, reminder]);

  const noun = kind === "assignment" ? "assignment" : "task";

  const addSubtask = () => {
    const value = subtaskInput.trim();
    if (!value) return;
    setSubtasks((current) => [...current, { id: uid("sub"), title: value, done: false }]);
    setSubtaskInput("");
  };

  const handleSubmit = (event: FormEvent) => {
    event.preventDefault();
    if (submittedRef.current) return;
    const cleanTitle = title.trim();
    if (!cleanTitle) {
      setError(kind === "assignment" ? "Enter an assignment name first." : "Enter a task name first.");
      return;
    }
    // The sheet stays open for a short closing animation. One submit only.
    submittedRef.current = true;
    const repeat: RepeatRule | null = repeatFromKey(repeatKey);
    const finalDue = dueDate || (repeat ? todayKey() : null);
    // The option needs a due date. Removing the date clears it.
    const dailyUntilDue = Boolean(dueDate) && showDailyUntilDue;
    const reminderValue = reminder === "" ? null : Number(reminder);
    const cleanNotes = notes.trim();
    const cleanSubtasks = subtasks.filter((sub) => sub.title.trim().length > 0);

    if (task) {
      dispatch({
        type: "task/update",
        id: task.id,
        patch: {
          title: cleanTitle,
          notes: cleanNotes,
          listId,
          dueDate: finalDue,
          dueTime: finalDue && dueTime ? dueTime : null,
          showDailyUntilDue: dailyUntilDue,
          reminder: finalDue ? reminderValue : null,
          priority,
          important,
          liked,
          repeat,
          kind,
          subtasks: cleanSubtasks,
          // Editing the details of a completed item never reopens it.
          status: task.status,
          completedAt: task.completedAt,
        },
      });
      notify(kind === "assignment" ? "Assignment updated" : "Task updated", { tone: "success" });
    } else {
      dispatch({
        type: "task/add",
        task: makeTask({
          title: cleanTitle,
          notes: cleanNotes,
          listId,
          dueDate: finalDue,
          dueTime: finalDue && dueTime ? dueTime : null,
          showDailyUntilDue: dailyUntilDue,
          reminder: finalDue ? reminderValue : null,
          priority,
          important,
          liked,
          repeat,
          kind,
          source,
          subtasks: cleanSubtasks,
        }),
      });
      notify(kind === "assignment" ? "Assignment added" : "Task added", { tone: "success" });
    }
    onClose();
  };

  const askDelete = async () => {
    if (!task) return;
    const ok = await confirm({
      title: source ? `Delete this imported ${noun}?` : `Delete this ${noun}?`,
      message: source
        ? `“${task.title}” will be removed from Tempo. The original event in ${source.calendarName ?? "its calendar"} is not deleted, and Tempo will keep it hidden from this calendar view.`
        : `“${task.title}” will be removed from every view. This cannot be undone.`,
      confirmLabel: `Delete ${noun}`,
      danger: true,
    });
    if (!ok) return;
    dispatch({ type: "task/delete", id: task.id });
    notify(noun === "assignment" ? "Assignment deleted" : "Task deleted");
    onClose();
  };

  const postpone = (days: number) => {
    if (!task || !dueDate) return;
    const today = todayKey();
    // An overdue assignment moves forward from today, not further into the past.
    const next = addDays(dueDate < today ? today : dueDate, days);
    dispatch({ type: "task/update", id: task.id, patch: { dueDate: next } });
    notify(`Postponed ${days} ${days === 1 ? "day" : "days"} · Due ${formatDate(next)}`, { tone: "success" });
    onClose();
  };

  const quickDate = (date: string | null) => {
    setDueDate(date ?? "");
    if (!date) {
      setDueTime("");
      setReminder("");
      setShowDailyUntilDue(false);
    }
  };

  const updateDueDate = (next: string) => {
    setDueDate(next);
    if (!next) {
      setDueTime("");
      setReminder("");
      setShowDailyUntilDue(false);
    }
  };

  const repeatSummary = repeatFromKey(repeatKey);

  return (
    <Modal
      open
      onClose={onClose}
      closing={closing}
      title={
        isNew
          ? kind === "assignment"
            ? "New assignment"
            : "New task"
          : kind === "assignment"
            ? "Assignment details"
            : "Task details"
      }
      size="lg"
      footer={
        <>
          {!isNew ? (
            <button type="button" className="btn btn-ghost btn-danger-ghost" onClick={askDelete}>
              <Icon name="trash" size={16} /> Delete
            </button>
          ) : (
            <span />
          )}
          <div className="foot-actions">
            <button type="button" className="btn btn-ghost" onClick={onClose}>
              Close
            </button>
            <button type="submit" form="task-form" className="btn btn-primary">
              {isNew ? (kind === "assignment" ? "Add assignment" : "Add task") : "Save changes"}
            </button>
          </div>
        </>
      }
    >
      <form id="task-form" className="task-form" onSubmit={handleSubmit}>
        <label className="task-name-field">
          <span className="field-label">{kind === "assignment" ? "Assignment name" : "Task name"}</span>
          <input
            className="task-title-input"
            value={title}
            onChange={(event) => {
              setTitle(event.target.value);
              if (error) setError("");
            }}
            placeholder={kind === "assignment" ? "What is the assignment?" : "What needs doing?"}
            aria-label={kind === "assignment" ? "Assignment name" : "Task name"}
            maxLength={180}
            {...(isNew ? { "data-autofocus": true } : {})}
          />
        </label>
        {error ? (
          <p className="form-error" role="alert">
            {error}
          </p>
        ) : null}
        {isDone ? (
          <p className="task-completed-line" role="status">
            <Icon name="checkCircle" size={15} />
            <span>Completed. Saving changes keeps this {noun} in Completed.</span>
          </p>
        ) : null}
        {source ? (
          <p className="task-source-line">
            <Icon name={source.type === "canvas" ? "book" : "calendar"} size={13} />
            Imported from {source.type === "canvas" ? "Canvas" : "a calendar"}
            {source.calendarName ? ` · ${source.calendarName}` : ""}
          </p>
        ) : null}

        <div className="form-section">
          <p className="field-label">Type</p>
          <div className="type-segment" role="group" aria-label="Task type">
            <button
              type="button"
              className={cx("type-option", kind === "task" && "is-active")}
              aria-pressed={kind === "task"}
              disabled={kindLocked}
              onClick={() => setKind("task")}
            >
              <Icon name="check" size={14} />
              Task
            </button>
            <button
              type="button"
              className={cx("type-option", kind === "assignment" && "is-active")}
              aria-pressed={kind === "assignment"}
              onClick={() => setKind("assignment")}
            >
              <Icon name="book" size={14} />
              Assignment
            </button>
          </div>
          {kindLocked ? <p className="field-hint">Canvas assignments stay assignments.</p> : null}
        </div>

        <div className="form-section">
          <label className="field task-description-field">
            <span className="field-label">
              <Icon name="edit" size={14} />
              {kind === "assignment" ? "Assignment instructions" : "Description"}
            </span>
            <textarea
              className="task-notes-input"
              value={notes}
              onChange={(event) => setNotes(event.target.value)}
              placeholder={
                kind === "assignment"
                  ? "Add instructions, a rubric, or a link…"
                  : "Add a description, link, or context…"
              }
              rows={4}
              aria-label={kind === "assignment" ? "Assignment instructions" : "Description"}
            />
          </label>
        </div>

        <div className="form-section task-due-section">
          <p className="field-label">
            <Icon name="calendar" size={14} /> Due date
          </p>
          <div className="quick-date-row">
            <button
              type="button"
              className={cx("chip-btn", dueDate === todayKey() && "is-active")}
              onClick={() => quickDate(todayKey())}
            >
              Today
            </button>
            <button
              type="button"
              className={cx("chip-btn", dueDate === addDays(todayKey(), 1) && "is-active")}
              onClick={() => quickDate(addDays(todayKey(), 1))}
            >
              Tomorrow
            </button>
            <button
              type="button"
              className={cx("chip-btn", dueDate === addDays(todayKey(), 7) && "is-active")}
              onClick={() => quickDate(addDays(todayKey(), 7))}
            >
              Next week
            </button>
            {dueDate ? (
              <button type="button" className="chip-btn chip-clear" onClick={() => quickDate(null)}>
                <Icon name="close" size={12} /> Clear
              </button>
            ) : null}
          </div>
          {!isNew && kind === "assignment" && dueDate ? (
            <div className="postpone-row" role="group" aria-label="Postpone assignment">
              <button type="button" className="chip-btn chip-postpone" onClick={() => postpone(1)}>
                <Icon name="calendar" size={13} /> Postpone 1 day
              </button>
              <button type="button" className="chip-btn chip-postpone" onClick={() => postpone(5)}>
                <Icon name="calendar" size={13} /> Postpone 5 days
              </button>
            </div>
          ) : null}
          <div className="field-grid due-fields">
            <label className="field">
              <span className="field-label">
                <Icon name="calendar" size={14} /> Date
              </span>
              <input
                type="date"
                value={dueDate}
                onChange={(event) => updateDueDate(event.target.value)}
                aria-label="Due date"
              />
            </label>
            <label className="field">
              <span className="field-label">
                <Icon name="clock" size={14} /> Time
              </span>
              <input
                type="time"
                value={dueTime}
                onChange={(event) => setDueTime(event.target.value)}
                disabled={!dueDate}
                aria-label="Due time"
              />
            </label>
          </div>
          <label className={cx("daily-option", !dueDate && "is-disabled")}>
            <input
              type="checkbox"
              className="daily-option-input"
              checked={Boolean(dueDate) && showDailyUntilDue}
              disabled={!dueDate}
              onChange={(event) => setShowDailyUntilDue(event.target.checked)}
            />
            <span className="daily-option-check" aria-hidden="true">
              <Icon name="check" size={12} />
            </span>
            <span className="daily-option-copy">
              <span className="daily-option-label">Show every day until due</span>
              <span className="daily-option-hint">
                Show this item in Today and Calendar every day until its due date.
              </span>
            </span>
          </label>
        </div>

        <div className="form-section">
          <p className="field-label">Priority</p>
          <div className="priority-segment" role="group" aria-label="Priority">
            {(Object.keys(PRIORITY_META) as Priority[]).map((level) => (
              <button
                key={level}
                type="button"
                className={cx("priority-option", `prio-${level}`, priority === level && "is-active")}
                onClick={() => setPriority(level)}
                aria-pressed={priority === level}
              >
                <span className="prio-dot" />
                {PRIORITY_META[level].short}
              </button>
            ))}
          </div>
        </div>

        <div className="form-section">
          <p className="field-label">Highlights</p>
          <div className="task-flag-row">
            <button
              type="button"
              className={cx("task-flag-btn", "is-important", important && "is-active")}
              aria-pressed={important}
              onClick={() => setImportant((value) => !value)}
            >
              <Icon name="star" size={15} /> Important
            </button>
            <button
              type="button"
              className={cx("task-flag-btn", "is-liked", liked && "is-active")}
              aria-pressed={liked}
              onClick={() => setLiked((value) => !value)}
            >
              <Icon name="heart" size={15} /> Liked
            </button>
          </div>
          <p className="field-hint">Important and liked tasks show on the Tempo page.</p>
        </div>

        <div className="form-section">
          <label className="field">
            <span className="field-label">
              <Icon name="folder" size={14} /> Goal
            </span>
            <select value={listId} onChange={(event) => setListId(event.target.value)} aria-label="Goal">
              {state.lists.map((list) => (
                <option key={list.id} value={list.id}>
                  {list.name}
                </option>
              ))}
            </select>
          </label>
        </div>

        <details
          className="task-advanced"
          open={advancedOpen}
          onToggle={(event) => setAdvancedOpen((event.currentTarget as HTMLDetailsElement).open)}
        >
          <summary className="task-advanced-summary">
            <span>
              <Icon name="sliders" size={15} /> More options
            </span>
            <Icon name="chevronDown" size={15} />
          </summary>
          <div className="task-advanced-body">
            <label className="field">
              <span className="field-label">
                <Icon name="bell" size={14} /> Reminder
              </span>
              <select
                value={reminder}
                onChange={(event) => setReminder(event.target.value)}
                disabled={!dueDate}
              >
                {REMINDER_META.map((item) => (
                  <option key={item.label} value={item.value === null ? "" : item.value}>
                    {item.label}
                  </option>
                ))}
              </select>
            </label>
            <label className="field">
              <span className="field-label">
                <Icon name="repeat" size={14} /> Repeat
              </span>
              <select value={repeatKey} onChange={(event) => setRepeatKey(event.target.value)}>
                {REPEAT_META.map((item) => (
                  <option key={item.value} value={item.value}>
                    {item.label}
                  </option>
                ))}
              </select>
            </label>
            {repeatSummary ? (
              <p className="field-hint">
                <Icon name="repeat" size={13} /> {repeatLabel(repeatSummary)} — completing it moves the due
                date forward.
              </p>
            ) : null}

            <div className="form-section">
              <p className="field-label">
                <Icon name="check" size={14} /> Subtasks
                {subtasks.length > 0 ? (
                  <span className="field-count">
                    {subtasks.filter((sub) => sub.done).length}/{subtasks.length}
                  </span>
                ) : null}
              </p>
              {subtasks.length > 0 ? (
                <ul className="subtask-editor">
                  {subtasks.map((sub) => (
                    <li key={sub.id} className={cx("subtask-row", sub.done && "is-done")}>
                      <button
                        type="button"
                        className="mini-check"
                        aria-label={sub.done ? "Mark subtask not done" : "Mark subtask done"}
                        aria-pressed={sub.done}
                        onClick={() =>
                          setSubtasks((current) =>
                            current.map((item) =>
                              item.id === sub.id ? { ...item, done: !item.done } : item,
                            ),
                          )
                        }
                      >
                        <Icon name="check" size={11} />
                      </button>
                      <input
                        value={sub.title}
                        aria-label="Subtask title"
                        onChange={(event) =>
                          setSubtasks((current) =>
                            current.map((item) =>
                              item.id === sub.id ? { ...item, title: event.target.value } : item,
                            ),
                          )
                        }
                      />
                      <button
                        type="button"
                        className="icon-btn tiny"
                        aria-label="Remove subtask"
                        onClick={() =>
                          setSubtasks((current) => current.filter((item) => item.id !== sub.id))
                        }
                      >
                        <Icon name="close" size={13} />
                      </button>
                    </li>
                  ))}
                </ul>
              ) : null}
              <div className="subtask-add">
                <Icon name="plus" size={15} />
                <input
                  value={subtaskInput}
                  onChange={(event) => setSubtaskInput(event.target.value)}
                  placeholder="Add a step"
                  aria-label="Add a subtask"
                  onKeyDown={(event) => {
                    if (event.key === "Enter") {
                      event.preventDefault();
                      addSubtask();
                    }
                  }}
                />
                {subtaskInput ? (
                  <button type="button" className="text-btn" onClick={addSubtask}>
                    Add
                  </button>
                ) : null}
              </div>
            </div>
          </div>
        </details>
      </form>
    </Modal>
  );
}
