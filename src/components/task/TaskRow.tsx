import { memo, useState } from "react";
import type { Task, TaskList } from "../../types";
import { useAppDispatch } from "../../state/AppContext";
import { useToast } from "../Toast";
import { TaskCheck } from "../TaskCheck";
import { TaskMenu } from "./TaskMenu";
import { TaskMeta } from "./TaskMeta";
import { Icon } from "../Icon";
import { useTaskDialog } from "../TaskDialog";
import { SwipeRow } from "./SwipeRow";
import { cx } from "../../lib/utils";
import { completionMessage } from "../../lib/taskText";

interface TaskRowProps {
  task: Task;
  listName?: string;
  listColor?: string;
  showList?: boolean;
  compactMeta?: boolean;
  /** Completed rows stay normal text, without a line through the title. */
  plainDone?: boolean;
  lists: TaskList[];
}

export const TaskRow = memo(function TaskRow({ task, listName, listColor, showList, compactMeta, plainDone, lists }: TaskRowProps) {
  const dispatch = useAppDispatch();
  const { notify } = useToast();
  const { openTask } = useTaskDialog();
  const [expanded, setExpanded] = useState(false);
  const [leaving, setLeaving] = useState(false);
  const done = task.status === "done";
  const doneSubtasks = task.subtasks.filter((sub) => sub.done).length;

  const toggle = (immediate = false) => {
    const finish = () => {
      dispatch({ type: "task/toggle", id: task.id });
      if (!done) notify(completionMessage(task), { tone: "success" });
    };
    if (done || immediate || leaving) {
      if (!leaving) finish();
      return;
    }
    // A short fade hides the row leaving the list. Reduced motion and swipe
    // completion apply the change at once; swipe has its own transition.
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
      finish();
      return;
    }
    setLeaving(true);
    window.setTimeout(finish, 150);
  };

  return (
    <li
      className={cx(
        "task-row",
        done && "is-done",
        done && plainDone && "is-done-plain",
        task.status === "doing" && "is-doing",
        task.kind === "assignment" && "is-assignment",
        leaving && "is-leaving",
        `prio-${task.priority}`,
      )}
    >
      <SwipeRow
        onComplete={() => toggle(true)}
        completed={done}
        className="task-row-swipe"
        label={task.repeat ? "Done" : "Complete"}
      >
        <TaskCheck task={task} onToggle={() => toggle()} />
        <div className="task-body">
          <button type="button" className="task-title-btn" onClick={() => openTask(task)}>
            <span className="task-title">{task.title}</span>
            {task.notes ? <span className="task-note">{task.notes}</span> : null}
          </button>
          <div className="task-subline">
            <TaskMeta task={task} showList={showList} listName={listName} listColor={listColor} compact={compactMeta} />
            {task.subtasks.length > 0 ? (
              <button
                type="button"
                className={cx("subtask-toggle", expanded && "is-open")}
                onClick={() => setExpanded((value) => !value)}
                aria-expanded={expanded}
              >
                {doneSubtasks}/{task.subtasks.length} steps
                <Icon name="chevronDown" size={12} />
              </button>
            ) : null}
          </div>
          {expanded && task.subtasks.length > 0 ? (
            <ul className="subtask-list">
              {task.subtasks.map((sub) => (
                <li key={sub.id} className={cx(sub.done && "is-done")}>
                  <button
                    type="button"
                    className="mini-check"
                    aria-label={sub.done ? `Mark "${sub.title}" not done` : `Mark "${sub.title}" done`}
                    aria-pressed={sub.done}
                    onClick={() => dispatch({ type: "subtask/toggle", taskId: task.id, subtaskId: sub.id })}
                  >
                    <Icon name="check" size={10} />
                  </button>
                  <span>{sub.title}</span>
                </li>
              ))}
            </ul>
          ) : null}
        </div>
        <div className="task-actions">
          <TaskMenu task={task} lists={lists} />
        </div>
      </SwipeRow>
    </li>
  );
});
