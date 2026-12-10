import { useTaskDialog } from "../TaskDialog";
import type { TaskDraft } from "../../types";

interface EmptyStateProps {
  title: string;
  hint: string;
  actionLabel?: string;
  defaults?: Partial<TaskDraft>;
  icon?: string;
}

export function EmptyState({ title, hint, actionLabel = "Add a task", defaults, icon = "sparkle" }: EmptyStateProps) {
  const { openNew } = useTaskDialog();
  return (
    <div className="empty-state">
      <div className="empty-mark" aria-hidden="true">
        <span className="empty-ring" />
        <span className="empty-ring inner" />
        <span className="empty-glyph">
          <svg viewBox="0 0 84 84" width="84" height="84" fill="none">
            <path
              d="M18 62c9-4 14-11 18-21 4-11 11-18 22-20"
              stroke="var(--accent)"
              strokeWidth="2.4"
              strokeLinecap="round"
              strokeDasharray="2 6"
            />
            <circle cx="58" cy="21" r="5" fill="var(--accent)" opacity=".18" />
            <circle cx="58" cy="21" r="2.2" fill="var(--accent)" />
            <circle cx="36" cy="41" r="3" fill="var(--accent)" opacity=".4" />
          </svg>
        </span>
      </div>
      <h3>{title}</h3>
      <p>{hint}</p>
      <button type="button" className="btn btn-primary" onClick={() => openNew(defaults)}>
        <span aria-hidden="true">+</span> {actionLabel}
      </button>
      <span className="empty-tip">{icon === "sparkle" ? "Small steps, done daily." : ""}</span>
    </div>
  );
}
