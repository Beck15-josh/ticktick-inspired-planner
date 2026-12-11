import { useState } from "react";
import type { Task, TaskDraft, ViewMode } from "../../types";
import { VIEW_META } from "../../types";
import { useApp } from "../../state/AppContext";
import { sortTasksBy, TASK_SORTS, type TaskSort } from "../../state/selectors";
import { todayKey } from "../../lib/date";
import { Icon } from "../Icon";
import { ListView } from "./ListView";
import { BoardView } from "./BoardView";
import { CalendarTaskView } from "./CalendarTaskView";
import { TimelineView } from "./TimelineView";
import { GridView } from "./GridView";
import { EmptyState } from "./EmptyState";
import { cx } from "../../lib/utils";

interface TaskViewsProps {
  tasks: Task[];
  listId?: string;
  showList?: boolean;
  emptyTitle: string;
  emptyHint: string;
  addDefaults?: Partial<TaskDraft>;
  group?: boolean;
}

type TaskFilter = "all" | "tasks" | "assignments" | "completed" | "overdue";

const FILTERS: { id: TaskFilter; label: string }[] = [
  { id: "all", label: "All" },
  { id: "tasks", label: "Tasks" },
  { id: "assignments", label: "Assignments" },
  { id: "completed", label: "Completed" },
  { id: "overdue", label: "Overdue" },
];

const FILTER_EMPTY: Record<Exclude<TaskFilter, "all">, string> = {
  tasks: "No tasks match this filter.",
  assignments: "No assignments match this filter.",
  completed: "No completed items yet.",
  overdue: "Nothing overdue. You are up to date.",
};

export function TaskViews({ tasks, listId, showList, emptyTitle, emptyHint, addDefaults }: TaskViewsProps) {
  const { state, dispatch } = useApp();
  const view = state.settings.defaultView;
  const showCompleted = state.settings.showCompleted;
  const [filter, setFilter] = useState<TaskFilter>("all");
  const [sort, setSort] = useState<TaskSort>("due");

  const openCount = tasks.filter((task) => task.status !== "done").length;
  const doneCount = tasks.length - openCount;
  const today = todayKey();

  const filtered = tasks.filter((task) => {
    switch (filter) {
      case "tasks":
        return task.kind !== "assignment";
      case "assignments":
        return task.kind === "assignment";
      case "completed":
        return task.status === "done";
      case "overdue":
        return task.status !== "done" && task.dueDate !== null && task.dueDate < today;
      default:
        return true;
    }
  });

  const sorted = sortTasksBy(filtered, sort);
  const visibleTasks =
    filter === "completed" || view === "board"
      ? sorted
      : sorted.filter((task) => task.status !== "done" || (filter === "all" && showCompleted));
  const shownTasks = view === "board" ? sorted : visibleTasks;

  const setView = (next: ViewMode) => {
    if (next === view) return;
    dispatch({ type: "settings/update", patch: { defaultView: next } });
  };

  return (
    <section className="views-panel" aria-label="Task views">
      <div className="views-toolbar">
        <p className="view-count">
          <strong>{openCount}</strong> open
          {doneCount > 0 ? <span> · {doneCount} done</span> : null}
        </p>
        <div className="view-switch" role="tablist" aria-label="Task view">
          {VIEW_META.map((meta) => (
            <button
              key={meta.id}
              type="button"
              role="tab"
              aria-selected={view === meta.id}
              aria-label={`${meta.label} view`}
              className={cx("view-switch-btn", view === meta.id && "is-active")}
              onClick={() => setView(meta.id)}
              title={`${meta.label} view`}
            >
              <Icon name={meta.icon} size={16} />
              <span>{meta.label}</span>
            </button>
          ))}
        </div>
      </div>

      <div className="task-filters">
        <div className="filter-chips" role="group" aria-label="Filter tasks">
          {FILTERS.map((item) => (
            <button
              key={item.id}
              type="button"
              className={cx("filter-chip", filter === item.id && "is-active")}
              aria-pressed={filter === item.id}
              onClick={() => setFilter(item.id)}
            >
              {item.label}
              {item.id === "overdue" && tasks.some((task) => task.status !== "done" && task.dueDate && task.dueDate < today) ? (
                <span className="filter-dot" aria-hidden="true" />
              ) : null}
            </button>
          ))}
        </div>
        <label className="sort-picker">
          <span>Sort</span>
          <select value={sort} onChange={(event) => setSort(event.target.value as TaskSort)} aria-label="Sort tasks">
            {TASK_SORTS.map((item) => (
              <option key={item.id} value={item.id}>
                {item.label}
              </option>
            ))}
          </select>
          <Icon name="chevronDown" size={12} />
        </label>
      </div>

      {shownTasks.length === 0 ? (
        filter !== "all" && tasks.length > 0 ? (
          <div className="views-empty">
            <p>{FILTER_EMPTY[filter]}</p>
            <button type="button" className="text-btn" onClick={() => setFilter("all")}>
              Show all tasks
            </button>
          </div>
        ) : (
          <EmptyState
            title={emptyTitle}
            hint={emptyHint}
            defaults={{ listId, ...addDefaults }}
          />
        )
      ) : (
        <div className="views-body" role="tabpanel" key={`${view}-${filter}`}>
          {view === "list" ? (
            <ListView
              tasks={visibleTasks}
              lists={state.lists}
              showList={showList}
              showCompleted={filter === "completed" || showCompleted}
              openCompleted={filter === "completed"}
              sort={sort}
            />
          ) : null}
          {view === "board" ? (
            <BoardView tasks={sorted} lists={state.lists} showList={showList} listId={listId} sort={sort} />
          ) : null}
          {view === "calendar" ? (
            <CalendarTaskView tasks={visibleTasks} lists={state.lists} showList={showList} listId={listId} />
          ) : null}
          {view === "timeline" ? (
            <TimelineView tasks={visibleTasks} lists={state.lists} showList={showList} listId={listId} />
          ) : null}
          {view === "grid" ? (
            <GridView tasks={visibleTasks} lists={state.lists} listId={listId} />
          ) : null}
        </div>
      )}
    </section>
  );
}
