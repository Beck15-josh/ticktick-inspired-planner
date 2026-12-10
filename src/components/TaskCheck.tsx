import type { Task } from "../types";
import { cx } from "../lib/utils";
import { Icon } from "./Icon";

interface TaskCheckProps {
  task: Task;
  onToggle: () => void;
  size?: "sm" | "md";
}

export function TaskCheck({ task, onToggle, size = "md" }: TaskCheckProps) {
  const done = task.status === "done";
  return (
    <button
      type="button"
      className={cx("task-check", `check-${size}`, `prio-${task.priority}`, done && "is-done")}
      onClick={(event) => {
        event.stopPropagation();
        onToggle();
      }}
      aria-label={done ? `Reopen ${task.title}` : `Complete ${task.title}`}
      aria-pressed={done}
    >
      <span className="check-box">
        <Icon name="check" size={size === "sm" ? 12 : 14} />
      </span>
    </button>
  );
}
