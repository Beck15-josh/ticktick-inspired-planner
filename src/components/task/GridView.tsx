import type { Task, TaskList } from "../../types";
import { useApp } from "../../state/AppContext";
import { useToast } from "../Toast";
import { useTaskDialog } from "../TaskDialog";
import { TaskCheck } from "../TaskCheck";
import { TaskMenu } from "./TaskMenu";
import { TaskMeta } from "./TaskMeta";
import { Icon } from "../Icon";
import { cx } from "../../lib/utils";

interface GridViewProps {
  tasks: Task[];
  lists: TaskList[];
  listId?: string;
}

export function GridView({ tasks, lists, listId }: GridViewProps) {
  const { state, dispatch } = useApp();
  const { notify } = useToast();
  const { openNew, openTask } = useTaskDialog();
  const listMap = new Map(lists.map((list) => [list.id, list]));
  const density = state.settings.gridDensity;

  return (
    <div className={cx("grid-view", `density-${density}`)}>
      <div className="grid-toolbar">
        <p className="grid-toolbar-label">Card size</p>
        <div className="segment mini">
          <button
            type="button"
            className={cx(density === "compact" && "is-active")}
            onClick={() => dispatch({ type: "settings/update", patch: { gridDensity: "compact" } })}
          >
            Compact
          </button>
          <button
            type="button"
            className={cx(density === "comfortable" && "is-active")}
            onClick={() => dispatch({ type: "settings/update", patch: { gridDensity: "comfortable" } })}
          >
            Comfortable
          </button>
        </div>
      </div>
      <div className="grid-cards">
        <button type="button" className="grid-add-card" onClick={() => openNew({ listId })}>
          <span className="grid-add-mark">
            <Icon name="plus" size={20} />
          </span>
          <span>New task</span>
        </button>
        {tasks.map((task) => {
          const list = listMap.get(task.listId);
          const doneSubs = task.subtasks.filter((sub) => sub.done).length;
          return (
            <article
              key={task.id}
              className={cx(
                "task-card",
                task.status === "done" && "is-done",
                task.kind === "assignment" && "is-assignment",
                `prio-${task.priority}`,
              )}
              onClick={() => openTask(task)}
            >
              <div className="task-card-top">
                <TaskCheck
                  task={task}
                  onToggle={() => {
                    dispatch({ type: "task/toggle", id: task.id });
                    if (task.status !== "done") {
                      notify(task.repeat ? "Done — recurring task moved to its next date" : "Task completed", {
                        tone: "success",
                      });
                    }
                  }}
                />
                <TaskMenu task={task} />
              </div>
              <h3 className="task-card-title">{task.title}</h3>
              {task.notes ? <p className="task-card-note">{task.notes}</p> : null}
              {task.subtasks.length > 0 ? (
                <div className="task-card-steps">
                  <div className="board-progress-track">
                    <span style={{ width: `${(doneSubs / task.subtasks.length) * 100}%` }} />
                  </div>
                  <span>
                    {doneSubs}/{task.subtasks.length}
                  </span>
                </div>
              ) : null}
              <div className="task-card-meta">
                <TaskMeta task={task} showPriority={false} listName={list?.name} listColor={list?.color} />
              </div>
              <footer className="task-card-foot">
                <span className="task-card-list">
                  <span className="list-dot" style={{ background: list?.color }} />
                  {list?.name ?? "Inbox"}
                </span>
                {task.priority !== "none" ? (
                  <span className={cx("priority-tag", `prio-${task.priority}`)}>{task.priority}</span>
                ) : null}
              </footer>
            </article>
          );
        })}
      </div>
    </div>
  );
}
