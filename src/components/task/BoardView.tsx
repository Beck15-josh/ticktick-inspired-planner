import { useState } from "react";
import type { Task, TaskList, TaskStatus } from "../../types";
import { useApp } from "../../state/AppContext";
import { useToast } from "../Toast";
import { useTaskDialog } from "../TaskDialog";
import { TaskCheck } from "../TaskCheck";
import { TaskMenu } from "./TaskMenu";
import { TaskMeta } from "./TaskMeta";
import { Icon } from "../Icon";
import { cx } from "../../lib/utils";
import { todayKey } from "../../lib/date";

const COLUMNS: { status: TaskStatus; label: string; hint: string }[] = [
  { status: "todo", label: "To do", hint: "Queued up" },
  { status: "doing", label: "In progress", hint: "In motion" },
  { status: "done", label: "Completed", hint: "Done and dusted" },
];

interface BoardViewProps {
  tasks: Task[];
  lists: TaskList[];
  showList?: boolean;
  listId?: string;
}

export function BoardView({ tasks, lists, showList, listId }: BoardViewProps) {
  const { dispatch } = useApp();
  const { notify } = useToast();
  const { openNew, openTask } = useTaskDialog();
  const [dragId, setDragId] = useState<string | null>(null);
  const [overColumn, setOverColumn] = useState<TaskStatus | null>(null);
  const listMap = new Map(lists.map((list) => [list.id, list]));

  const moveTo = (task: Task, status: TaskStatus) => {
    if (task.status === status) return;
    dispatch({ type: "task/status", id: task.id, status });
    if (status === "done") {
      notify(task.repeat ? "Done — recurring task moved to its next date" : "Task completed", { tone: "success" });
    }
  };

  return (
    <div className="board">
      {COLUMNS.map((column) => {
        const columnTasks = tasks
          .filter((task) => task.status === column.status)
          .sort((a, b) => {
            const priority = { high: 0, medium: 1, low: 2, none: 3 };
            const byPriority = priority[a.priority] - priority[b.priority];
            return byPriority !== 0 ? byPriority : a.createdAt.localeCompare(b.createdAt);
          });
        return (
          <section
            key={column.status}
            className={cx("board-column", `col-${column.status}`, overColumn === column.status && "is-over")}
            onDragOver={(event) => {
              event.preventDefault();
              event.dataTransfer.dropEffect = "move";
              setOverColumn(column.status);
            }}
            onDragLeave={(event) => {
              if (!event.currentTarget.contains(event.relatedTarget as Node)) setOverColumn(null);
            }}
            onDrop={(event) => {
              event.preventDefault();
              setOverColumn(null);
              const id = event.dataTransfer.getData("text/plain") || dragId;
              const task = tasks.find((item) => item.id === id);
              if (task) moveTo(task, column.status);
              setDragId(null);
            }}
          >
            <header className="board-head">
              <div className="board-title">
                <span className={cx("status-dot", `status-${column.status}`)} />
                <h3>{column.label}</h3>
                <span className="group-count">{columnTasks.length}</span>
              </div>
              {column.status !== "done" ? (
                <button
                  type="button"
                  className="icon-btn tiny"
                  aria-label={`Add task to ${column.label}`}
                  onClick={() =>
                    openNew({
                      listId,
                      status: column.status,
                      dueDate: column.status === "doing" ? todayKey() : undefined,
                    })
                  }
                >
                  <Icon name="plus" size={16} />
                </button>
              ) : null}
            </header>
            <p className="board-hint">{column.hint}</p>
            <div className="board-cards">
              {columnTasks.map((task) => {
                const list = listMap.get(task.listId);
                const doneSubs = task.subtasks.filter((sub) => sub.done).length;
                return (
                  <article
                    key={task.id}
                    className={cx(
                      "board-card",
                      `prio-${task.priority}`,
                      task.status === "done" && "is-done",
                      task.kind === "assignment" && "is-assignment",
                    )}
                    draggable
                    onDragStart={(event) => {
                      setDragId(task.id);
                      event.dataTransfer.setData("text/plain", task.id);
                      event.dataTransfer.effectAllowed = "move";
                    }}
                    onDragEnd={() => {
                      setDragId(null);
                      setOverColumn(null);
                    }}
                    onClick={() => openTask(task)}
                  >
                    <div className="board-card-top">
                      <TaskCheck
                        task={task}
                        size="sm"
                        onToggle={() => {
                          dispatch({ type: "task/toggle", id: task.id });
                          if (task.status !== "done") {
                            notify(task.repeat ? "Done — recurring task moved to its next date" : "Task completed", {
                              tone: "success",
                            });
                          }
                        }}
                      />
                      <span className="board-card-title">{task.title}</span>
                      <TaskMenu task={task} />
                    </div>
                    {task.notes ? <p className="board-card-note">{task.notes}</p> : null}
                    {task.subtasks.length > 0 ? (
                      <div className="board-progress">
                        <div className="board-progress-track">
                          <span style={{ width: `${(doneSubs / task.subtasks.length) * 100}%` }} />
                        </div>
                        <span>
                          {doneSubs}/{task.subtasks.length}
                        </span>
                      </div>
                    ) : null}
                    <div className="board-card-meta">
                      <TaskMeta
                        task={task}
                        showList={showList}
                        listName={list?.name}
                        listColor={list?.color}
                        compact
                      />
                    </div>
                    <div className="board-mobile-move">
                      <label>
                        <span className="sr-only">Status</span>
                        <select
                          value={task.status}
                          onClick={(event) => event.stopPropagation()}
                          onChange={(event) => moveTo(task, event.target.value as TaskStatus)}
                        >
                          {COLUMNS.map((option) => (
                            <option key={option.status} value={option.status}>
                              {option.label}
                            </option>
                          ))}
                        </select>
                      </label>
                    </div>
                  </article>
                );
              })}
              {columnTasks.length === 0 ? (
                <button
                  type="button"
                  className="board-empty"
                  onClick={() => openNew({ listId, status: column.status })}
                >
                  <Icon name="plus" size={14} /> {column.status === "done" ? "Nothing here yet" : "Add a task"}
                </button>
              ) : null}
            </div>
          </section>
        );
      })}
    </div>
  );
}
