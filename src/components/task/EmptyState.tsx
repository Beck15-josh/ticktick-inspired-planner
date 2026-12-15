import { useTaskDialog } from "../TaskDialog";
import { Icon } from "../Icon";
import type { TaskDraft } from "../../types";

interface EmptyStateProps {
  title: string;
  hint: string;
  actionLabel?: string;
  defaults?: Partial<TaskDraft>;
  icon?: string;
}

export function EmptyState({ title, hint, actionLabel = "Add a task", defaults, icon = "checkCircle" }: EmptyStateProps) {
  const { openNew } = useTaskDialog();
  return (
    <div className="empty-state">
      <div className="empty-mark" aria-hidden="true">
        <Icon name={icon} size={21} />
      </div>
      <h3>{title}</h3>
      <p>{hint}</p>
      <button type="button" className="btn btn-primary" onClick={() => openNew(defaults)}>
        <Icon name="plus" size={15} /> {actionLabel}
      </button>
    </div>
  );
}
