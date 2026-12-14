import { useRef, useState, type FormEvent } from "react";
import { useApp } from "../state/AppContext";
import { useToast } from "./Toast";
import { useTaskDialog } from "./TaskDialog";
import { makeTask } from "../data/seed";
import { formatDate, formatLongDate, formatTime, relativeDay, todayKey } from "../lib/date";
import { interpretQuickAdd } from "../lib/quickAdd";
import { Icon } from "./Icon";

interface QuickAddProps {
  listId?: string;
  dueDate?: string | null;
  placeholder?: string;
}

function previewDate(date: string): string {
  const relative = relativeDay(date);
  return relative === "Today" || relative === "Tomorrow" ? `${relative} · ${formatDate(date)}` : formatLongDate(date);
}

export function QuickAdd({ listId, dueDate, placeholder = "Add a task…" }: QuickAddProps) {
  const { state, dispatch } = useApp();
  const { notify } = useToast();
  const { openTask } = useTaskDialog();
  const [title, setTitle] = useState("");
  // A correction made with the date controls. It belongs to the text it was
  // made for and is dropped when the text changes.
  const [override, setOverride] = useState<{ raw: string; dueDate: string; dueTime: string } | null>(null);
  const [editingDue, setEditingDue] = useState(false);
  const [error, setError] = useState("");
  const lastAdd = useRef({ key: "", at: 0 });
  const targetList = listId ?? state.lists[0]?.id;

  const raw = title.trim();
  const contextDate = dueDate ?? null;
  const parsed = interpretQuickAdd(raw, todayKey(), contextDate);
  const activeOverride = override && override.raw === title ? override : null;
  const effectiveDate = activeOverride ? activeOverride.dueDate : parsed.dueDate ?? "";
  const effectiveTime = activeOverride ? activeOverride.dueTime : parsed.dueTime ?? "";
  const timeValue = effectiveDate && effectiveTime ? effectiveTime : null;
  // Keep the empty input as minimal as before. The due preview appears as soon
  // as there is text to save.
  const showDue = Boolean(raw) && Boolean(effectiveDate || parsed.recognizedDate || parsed.recognizedTime || contextDate || activeOverride);
  const cleanedTitle = parsed.title;
  const titleChanged = Boolean(raw && cleanedTitle && cleanedTitle !== raw);

  const updateDue = (nextDate: string, nextTime: string) => {
    setOverride({ raw: title, dueDate: nextDate, dueTime: nextDate ? nextTime : "" });
  };

  const clearError = () => {
    if (error) setError("");
  };

  const addTask = (openDetails: boolean) => {
    if (!raw) return;
    if (!cleanedTitle) {
      setError("Add a title for this task.");
      return;
    }
    // Rapid identical submits are one tap. A different title, date, or time
    // creates its own task, even when the names look similar.
    const key = `${cleanedTitle}|${effectiveDate}|${timeValue ?? ""}|${targetList ?? ""}`;
    const now = Date.now();
    if (lastAdd.current.key === key && now - lastAdd.current.at < 800) return;
    lastAdd.current = { key, at: now };

    const task = makeTask({
      title: cleanedTitle,
      listId: targetList,
      dueDate: effectiveDate || null,
      dueTime: timeValue,
    });
    dispatch({ type: "task/add", task });
    setTitle("");
    setOverride(null);
    setEditingDue(false);
    setError("");

    if (openDetails) {
      // The task exists now. Details edits this exact record, never a copy.
      openTask(task.id);
    } else {
      notify("Task added", { tone: "success", actionLabel: "Details", onAction: () => openTask(task.id) });
    }
  };

  const submit = (event: FormEvent) => {
    event.preventDefault();
    addTask(false);
  };

  return (
    <form className="quick-add-form" onSubmit={submit}>
      <div className="quick-add">
        <span className="quick-add-plus" aria-hidden="true">
          <Icon name="plus" size={17} />
        </span>
        <input
          value={title}
          onChange={(event) => {
            const next = event.target.value;
            setTitle(next);
            clearError();
            if (override && override.raw !== next) setOverride(null);
          }}
          placeholder={placeholder}
          aria-label="Quick add task"
          maxLength={180}
        />
        {raw ? (
          <button type="button" className="quick-add-more" onClick={() => addTask(true)}>
            <Icon name="sliders" size={15} />
            <span>Details</span>
          </button>
        ) : (
          <kbd className="quick-add-hint">↵</kbd>
        )}
        <button type="submit" className="sr-only">
          Add task
        </button>
      </div>

      {showDue ? (
        <div className="quick-add-due">
          {editingDue ? (
            <div className="quick-add-due-edit">
              <label className="quick-add-due-field">
                <span>Due date</span>
                <input
                  type="date"
                  value={effectiveDate}
                  onChange={(event) => updateDue(event.target.value, effectiveTime)}
                  aria-label="Quick add due date"
                />
              </label>
              <label className="quick-add-due-field">
                <span>Due time</span>
                <input
                  type="time"
                  value={effectiveTime}
                  onChange={(event) => updateDue(effectiveDate, event.target.value)}
                  disabled={!effectiveDate}
                  aria-label="Quick add due time"
                />
              </label>
              <div className="quick-add-due-actions">
                {effectiveDate ? (
                  <button type="button" className="quick-add-link" onClick={() => updateDue("", "")}>
                    No date
                  </button>
                ) : null}
                <button type="button" className="quick-add-link is-done" onClick={() => setEditingDue(false)}>
                  Done
                </button>
              </div>
            </div>
          ) : (
            <div className="quick-add-due-preview" aria-live="polite">
              <Icon name={effectiveDate ? "calendar" : "close"} size={13} />
              <span>
                {effectiveDate ? (
                  <>
                    Due <strong>{previewDate(effectiveDate)}</strong>
                    {timeValue ? ` · ${formatTime(timeValue)}` : ""}
                  </>
                ) : (
                  <strong>No due date</strong>
                )}
              </span>
              <button
                type="button"
                className="quick-add-link"
                onClick={() => setEditingDue(true)}
                aria-label="Change due date and time"
              >
                Change
              </button>
            </div>
          )}
        </div>
      ) : null}

      {titleChanged ? <p className="quick-add-title-hint">Title will be “{cleanedTitle}”.</p> : null}
      {error ? (
        <p className="quick-add-error" role="alert">
          {error}
        </p>
      ) : null}
    </form>
  );
}
