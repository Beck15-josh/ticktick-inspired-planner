import { useState, type FormEvent } from "react";
import { useApp } from "../state/AppContext";
import { useToast } from "./Toast";
import { useTaskDialog } from "./TaskDialog";
import { makeTask } from "../data/seed";
import { Icon } from "./Icon";
import type { TaskDraft } from "../types";

interface QuickAddProps {
  listId?: string;
  dueDate?: string | null;
  placeholder?: string;
}

export function QuickAdd({ listId, dueDate, placeholder = "Add a task…" }: QuickAddProps) {
  const { state, dispatch } = useApp();
  const { notify } = useToast();
  const { openNew } = useTaskDialog();
  const [title, setTitle] = useState("");
  const targetList = listId ?? state.lists[0]?.id;

  const submit = (event: FormEvent) => {
    event.preventDefault();
    const clean = title.trim();
    if (!clean) return;
    const draft: TaskDraft = { title: clean, listId: targetList, dueDate: dueDate ?? null };
    dispatch({ type: "task/add", task: makeTask(draft) });
    setTitle("");
    notify("Task added", { tone: "success", actionLabel: "Details", onAction: () => openNew(draft) });
  };

  return (
    <form className="quick-add" onSubmit={submit}>
      <span className="quick-add-plus" aria-hidden="true">
        <Icon name="plus" size={17} />
      </span>
      <input
        value={title}
        onChange={(event) => setTitle(event.target.value)}
        placeholder={placeholder}
        aria-label="Quick add task"
        maxLength={180}
      />
      {title.trim() ? (
        <button type="button" className="quick-add-more" onClick={() => openNew({ title, listId: targetList, dueDate })}>
          <Icon name="sliders" size={15} />
          <span>Details</span>
        </button>
      ) : (
        <kbd className="quick-add-hint">↵</kbd>
      )}
      <button type="submit" className="sr-only">
        Add task
      </button>
    </form>
  );
}
