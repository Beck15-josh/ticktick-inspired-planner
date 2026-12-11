import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type FormEvent,
  type KeyboardEvent,
  type ReactNode,
} from "react";
import type { Priority, RepeatRule, Subtask, Task, TaskDraft } from "../types";
import { PRIORITY_META, REMINDER_META, REPEAT_META } from "../types";
import { addDays, todayKey } from "../lib/date";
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
  const { state } = useApp();

  const openNew = useCallback((defaults: Partial<TaskDraft> = {}) => {
    setActive({ key: Date.now(), mode: "new", defaults });
  }, []);

  const openTask = useCallback((task: Task | string, defaults: Partial<TaskDraft> = {}) => {
    const id = typeof task === "string" ? task : task.id;
    setActive({ key: Date.now(), mode: "edit", taskId: id, defaults });
  }, []);

  const task = active?.mode === "edit" ? state.tasks.find((item) => item.id === active.taskId) : undefined;

  return (
    <TaskDialogContext.Provider value={{ openNew, openTask }}>
      {children}
      {active ? (
        <TaskEditor
          key={active.key}
          task={task}
          defaults={active.defaults}
          onClose={() => setActive(null)}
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
  onClose: () => void;
}

function TaskEditor({ task, defaults, onClose }: TaskEditorProps) {
  const { state, dispatch } = useApp();
  const { notify } = useToast();
  const confirm = useConfirm();
  const isNew = !task;

  const initialList = task?.listId ?? defaults.listId ?? state.lists[0]?.id ?? INBOX_ID;
  const [title, setTitle] = useState(task?.title ?? defaults.title ?? "");
  const [notes, setNotes] = useState(task?.notes ?? defaults.notes ?? "");
  const [listId, setListId] = useState(initialList);
  const [dueDate, setDueDate] = useState<string>(task?.dueDate ?? defaults.dueDate ?? "");
  const [dueTime, setDueTime] = useState<string>(task?.dueTime ?? defaults.dueTime ?? "");
  const [reminder, setReminder] = useState<string>(
    String(task?.reminder ?? defaults.reminder ?? ""),
  );
  const [priority, setPriority] = useState<Priority>(task?.priority ?? defaults.priority ?? "none");
  const [repeatKey, setRepeatKey] = useState(repeatToKey(task?.repeat ?? defaults.repeat ?? null));
  const [tags, setTags] = useState<string[]>(task?.tags ?? defaults.tags ?? []);
  const [tagInput, setTagInput] = useState("");
  const [subtasks, setSubtasks] = useState<Subtask[]>(task?.subtasks ?? defaults.subtasks ?? []);
  const [subtaskInput, setSubtaskInput] = useState("");
  const [error, setError] = useState("");
  const tagRef = useRef<HTMLInputElement>(null);

  const suggestionTags = useMemo(() => {
    const all = new Set<string>();
    state.tasks.forEach((item) => item.tags.forEach((tag) => all.add(tag)));
    return [...all].filter((tag) => !tags.includes(tag)).slice(0, 6);
  }, [state.tasks, tags]);

  useEffect(() => {
    if (!dueDate && reminder) setReminder("");
  }, [dueDate, reminder]);

  const addTag = (raw: string) => {
    const value = raw.replace(/^#/, "").trim().toLowerCase();
    if (!value) return;
    setTags((current) => (current.includes(value) ? current : [...current, value]));
    setTagInput("");
  };

  const handleTagKey = (event: KeyboardEvent<HTMLInputElement>) => {
    if (event.key === "Enter" || event.key === ",") {
      event.preventDefault();
      addTag(tagInput);
    } else if (event.key === "Backspace" && !tagInput && tags.length > 0) {
      setTags((current) => current.slice(0, -1));
    }
  };

  const addSubtask = () => {
    const value = subtaskInput.trim();
    if (!value) return;
    setSubtasks((current) => [...current, { id: uid("sub"), title: value, done: false }]);
    setSubtaskInput("");
  };

  const handleSubmit = (event: FormEvent) => {
    event.preventDefault();
    const cleanTitle = title.trim();
    if (!cleanTitle) {
      setError("Give the task a title first.");
      return;
    }
    const repeat: RepeatRule | null = repeatFromKey(repeatKey);
    const finalDue = dueDate || (repeat ? todayKey() : null);
    const reminderValue = reminder === "" ? null : Number(reminder);

    if (task) {
      dispatch({
        type: "task/update",
        id: task.id,
        patch: {
          title: cleanTitle,
          notes: notes.trim(),
          listId,
          dueDate: finalDue,
          dueTime: finalDue && dueTime ? dueTime : null,
          reminder: finalDue && dueTime ? reminderValue : finalDue ? reminderValue : null,
          priority,
          repeat,
          tags,
          subtasks: subtasks.filter((sub) => sub.title.trim().length > 0),
        },
      });
      notify("Task updated", { tone: "success" });
    } else {
      dispatch({
        type: "task/add",
        task: makeTask({
          title: cleanTitle,
          notes: notes.trim(),
          listId,
          dueDate: finalDue,
          dueTime: finalDue && dueTime ? dueTime : null,
          reminder: finalDue ? reminderValue : null,
          priority,
          repeat,
          tags,
          subtasks: subtasks.filter((sub) => sub.title.trim().length > 0),
        }),
      });
      notify("Task added", { tone: "success" });
    }
    onClose();
  };

  const askDelete = async () => {
    if (!task) return;
    const ok = await confirm({
      title: "Delete this task?",
      message: `“${task.title}” will be removed from every view. This cannot be undone.`,
      confirmLabel: "Delete task",
      danger: true,
    });
    if (!ok) return;
    dispatch({ type: "task/delete", id: task.id });
    notify("Task deleted");
    onClose();
  };

  const quickDate = (date: string | null) => {
    setDueDate(date ?? "");
    if (!date) {
      setDueTime("");
      setReminder("");
    }
  };

  const repeatSummary = repeatFromKey(repeatKey);

  return (
    <Modal
      open
      onClose={onClose}
      title={isNew ? "New task" : "Edit task"}
      eyebrow={isNew ? "Capture it" : "Details"}
      size="lg"
      headerAside={
        <button type="submit" form="task-form" className="text-btn modal-save">
          {isNew ? "Add" : "Save"}
        </button>
      }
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
              Cancel
            </button>
            <button type="submit" form="task-form" className="btn btn-primary">
              {isNew ? "Add task" : "Save changes"}
            </button>
          </div>
        </>
      }
    >
      <form id="task-form" className="task-form" onSubmit={handleSubmit}>
        <input
          className="task-title-input"
          value={title}
          onChange={(event) => {
            setTitle(event.target.value);
            if (error) setError("");
          }}
          placeholder="What needs doing?"
          aria-label="Task title"
          maxLength={180}
          {...(isNew ? { "data-autofocus": true } : {})}
        />
        {error ? (
          <p className="form-error" role="alert">
            {error}
          </p>
        ) : null}
        <textarea
          className="task-notes-input"
          value={notes}
          onChange={(event) => setNotes(event.target.value)}
          placeholder="Add a description, links, or context…"
          rows={3}
          aria-label="Task description"
        />

        <div className="quick-date-row">
          <span className="quick-date-label">Due</span>
          <button type="button" className={cx("chip-btn", dueDate === todayKey() && "is-active")} onClick={() => quickDate(todayKey())}>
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

        <div className="field-grid">
          <label className="field">
            <span className="field-label">
              <Icon name="folder" size={14} /> List
            </span>
            <select value={listId} onChange={(event) => setListId(event.target.value)}>
              {state.lists.map((list) => (
                <option key={list.id} value={list.id}>
                  {list.emoji} {list.name}
                </option>
              ))}
            </select>
          </label>
          <label className="field">
            <span className="field-label">
              <Icon name="calendar" size={14} /> Due date
            </span>
            <input type="date" value={dueDate} onChange={(event) => setDueDate(event.target.value)} />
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
            />
          </label>
          <label className="field">
            <span className="field-label">
              <Icon name="bell" size={14} /> Reminder
            </span>
            <select value={reminder} onChange={(event) => setReminder(event.target.value)} disabled={!dueDate}>
              {REMINDER_META.map((item) => (
                <option key={item.label} value={item.value === null ? "" : item.value}>
                  {item.label}
                </option>
              ))}
            </select>
          </label>
          <label className="field field-wide">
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
        </div>
        {repeatSummary ? (
          <p className="field-hint">
            <Icon name="repeat" size={13} /> {repeatLabel(repeatSummary)} — completing it moves the due date forward.
          </p>
        ) : null}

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
          <p className="field-label">
            <Icon name="tag" size={14} /> Tags
          </p>
          <div className="tag-editor" onClick={() => tagRef.current?.focus()}>
            {tags.map((tag) => (
              <span className="tag-pill" key={tag}>
                #{tag}
                <button
                  type="button"
                  aria-label={`Remove ${tag}`}
                  onClick={(event) => {
                    event.stopPropagation();
                    setTags((current) => current.filter((item) => item !== tag));
                  }}
                >
                  <Icon name="close" size={10} />
                </button>
              </span>
            ))}
            <input
              ref={tagRef}
              value={tagInput}
              onChange={(event) => setTagInput(event.target.value)}
              onKeyDown={handleTagKey}
              onBlur={() => tagInput && addTag(tagInput)}
              placeholder={tags.length ? "Add tag" : "design, admin, health…"}
              aria-label="Add a tag"
            />
          </div>
          {suggestionTags.length > 0 ? (
            <div className="tag-suggestions">
              {suggestionTags.map((tag) => (
                <button type="button" key={tag} className="chip-btn" onClick={() => addTag(tag)}>
                  #{tag}
                </button>
              ))}
            </div>
          ) : null}
        </div>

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
                        current.map((item) => (item.id === sub.id ? { ...item, done: !item.done } : item)),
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
                        current.map((item) => (item.id === sub.id ? { ...item, title: event.target.value } : item)),
                      )
                    }
                  />
                  <button
                    type="button"
                    className="icon-btn tiny"
                    aria-label="Remove subtask"
                    onClick={() => setSubtasks((current) => current.filter((item) => item.id !== sub.id))}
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
      </form>
    </Modal>
  );
}

