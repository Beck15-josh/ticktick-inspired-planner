import { useState } from "react";
import { Link } from "react-router-dom";
import type { Task } from "../types";
import { PageHeader } from "../components/PageHeader";
import { Icon } from "../components/Icon";
import { TaskRow } from "../components/task/TaskRow";
import { useApp } from "../state/AppContext";
import { TASK_SORTS, type TaskSort } from "../state/selectors";
import { todayKey } from "../lib/date";
import { cx, plural } from "../lib/utils";

type CompletedFilter = "all" | "tasks" | "assignments";

const FILTERS: { id: CompletedFilter; label: string }[] = [
  { id: "all", label: "All" },
  { id: "tasks", label: "Tasks" },
  { id: "assignments", label: "Assignments" },
];

const PRIORITY_RANK = { high: 0, medium: 1, low: 2, none: 3 };

function completionStamp(task: Task): string {
  return task.completedAt ?? task.updatedAt;
}

function byDueDate(a: Task, b: Task): number {
  if (a.dueDate && b.dueDate) {
    const dateDiff = a.dueDate.localeCompare(b.dueDate);
    if (dateDiff !== 0) return dateDiff;
    return (a.dueTime ?? "99:99").localeCompare(b.dueTime ?? "99:99");
  }
  if (a.dueDate) return -1;
  if (b.dueDate) return 1;
  return completionStamp(b).localeCompare(completionStamp(a));
}

/** The active views sort done items to the end. This sort is built only for
 *  completed tasks, so priority keeps its full meaning here. */
function sortCompleted(tasks: Task[], sort: TaskSort): Task[] {
  const next = [...tasks];
  if (sort === "recent") {
    return next.sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  }
  if (sort === "priority") {
    return next.sort((a, b) => {
      const rank = PRIORITY_RANK[a.priority] - PRIORITY_RANK[b.priority];
      if (rank !== 0) return rank;
      return byDueDate(a, b);
    });
  }
  return next.sort(byDueDate);
}

export function CompletedPage() {
  const { state } = useApp();
  const [filter, setFilter] = useState<CompletedFilter>("all");
  const [sort, setSort] = useState<TaskSort>("due");

  const all = state.tasks.filter((task) => task.status === "done");
  const filtered = all.filter((task) => {
    if (filter === "tasks") return task.kind !== "assignment";
    if (filter === "assignments") return task.kind === "assignment";
    return true;
  });
  const tasks = sortCompleted(filtered, sort);
  const today = todayKey();
  const doneToday = all.filter((task) => (task.completedAt ?? "").slice(0, 10) === today).length;

  return (
    <>
      <PageHeader
        eyebrow="Review"
        title="Completed"
        subtitle={
          all.length === 0
            ? "Finished tasks will appear here, saved on this device."
            : `${plural(all.length, "completed task")} saved on this device${doneToday ? ` · ${doneToday} completed today` : ""}.`
        }
      />

      {all.length > 0 ? (
        <div className="task-filters completed-toolbar">
          <div className="filter-chips" role="group" aria-label="Filter completed tasks">
            {FILTERS.map((item) => (
              <button
                key={item.id}
                type="button"
                className={cx("filter-chip", filter === item.id && "is-active")}
                aria-pressed={filter === item.id}
                onClick={() => setFilter(item.id)}
              >
                {item.label}
              </button>
            ))}
          </div>
          <label className="sort-picker">
            <span>Sort</span>
            <select
              value={sort}
              onChange={(event) => setSort(event.target.value as TaskSort)}
              aria-label="Sort completed tasks"
            >
              {TASK_SORTS.map((item) => (
                <option key={item.id} value={item.id}>
                  {item.label}
                </option>
              ))}
            </select>
            <Icon name="chevronDown" size={12} />
          </label>
        </div>
      ) : null}

      {tasks.length > 0 ? (
        <ul className="task-list completed-list" aria-label="Completed tasks">
          {tasks.map((task) => {
            const list = state.lists.find((item) => item.id === task.listId);
            return (
              <TaskRow
                key={task.id}
                task={task}
                showList
                listName={list?.name}
                listColor={list?.color}
                lists={state.lists}
              />
            );
          })}
        </ul>
      ) : (
        <div className="completed-empty">
          <span className="completed-empty-icon" aria-hidden="true">
            <Icon name="checkCircle" size={24} />
          </span>
          <h2>{all.length === 0 ? "Nothing completed yet." : "No completed tasks match this filter."}</h2>
          <p>
            {all.length === 0
              ? "Complete a task and it will move here. You can reopen it at any time."
              : "Try All to see every completed task."}
          </p>
          {all.length === 0 ? (
            <Link to="/today" className="btn btn-soft">
              Go to Today
            </Link>
          ) : (
            <button type="button" className="text-btn" onClick={() => setFilter("all")}>
              Show all completed
            </button>
          )}
        </div>
      )}

      {all.length > 0 ? (
        <p className="completed-note">
          Completed tasks stay saved on this device. Select a check box to reopen one. It returns to its list
          and date.
        </p>
      ) : null}
    </>
  );
}
