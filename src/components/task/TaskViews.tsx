import { memo, useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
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
  /** Today passes this so daily-until-due tasks stay in the Today group. */
  earlyInToday?: boolean;
}

type TaskFilter = "all" | "tasks" | "assignments" | "overdue";

const FILTERS: { id: TaskFilter; label: string }[] = [
  { id: "all", label: "All" },
  { id: "tasks", label: "Tasks" },
  { id: "assignments", label: "Assignments" },
  { id: "overdue", label: "Overdue" },
];

const FILTER_EMPTY: Record<Exclude<TaskFilter, "all">, string> = {
  tasks: "No tasks match this filter.",
  assignments: "No assignments match this filter.",
  overdue: "Nothing overdue. You are up to date.",
};

// Memoized so local Today toggles (such as collapsing a section) do not
// redraw every task view.
export const TaskViews = memo(function TaskViews({
  tasks,
  listId,
  showList,
  emptyTitle,
  emptyHint,
  addDefaults,
  earlyInToday,
}: TaskViewsProps) {
  const { state, dispatch } = useApp();
  const navigate = useNavigate();
  const view = state.settings.defaultView;
  const [filter, setFilter] = useState<TaskFilter>("all");
  const [sort, setSort] = useState<TaskSort>("due");

  // Completed tasks live in their own section. They never appear in active
  // filters, even when an old save has the inline-completed setting on.
  const today = todayKey();
  const active = useMemo(() => tasks.filter((task) => task.status !== "done"), [tasks]);
  const openCount = active.length;
  const doneCount = tasks.length - openCount;
  const hasOverdue = useMemo(
    () => active.some((task) => task.dueDate !== null && task.dueDate < today),
    [active, today],
  );

  const filtered = useMemo(
    () =>
      active.filter((task) => {
        switch (filter) {
          case "tasks":
            return task.kind !== "assignment";
          case "assignments":
            return task.kind === "assignment";
          case "overdue":
            return task.dueDate !== null && task.dueDate < today;
          default:
            return true;
        }
      }),
    [active, filter, today],
  );

  const sorted = useMemo(() => sortTasksBy(filtered, sort), [filtered, sort]);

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
              {item.id === "overdue" && hasOverdue ? <span className="filter-dot" aria-hidden="true" /> : null}
            </button>
          ))}
          <button
            type="button"
            className="filter-chip filter-chip-completed"
            onClick={() => navigate("/completed")}
            title="Open the Completed section"
            aria-label="Open completed tasks"
          >
            <Icon name="checkCircle" size={13} />
            <span className="filter-completed-label">Completed</span>
            <span className="filter-completed-short">Done</span>
          </button>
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

      {sorted.length === 0 ? (
        filter !== "all" && active.length > 0 ? (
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
              tasks={sorted}
              lists={state.lists}
              showList={showList}
              sort={sort}
              earlyInToday={earlyInToday}
            />
          ) : null}
          {view === "board" ? (
            <BoardView tasks={sorted} lists={state.lists} showList={showList} listId={listId} sort={sort} />
          ) : null}
          {view === "calendar" ? (
            <CalendarTaskView tasks={sorted} lists={state.lists} showList={showList} listId={listId} />
          ) : null}
          {view === "timeline" ? (
            <TimelineView tasks={sorted} lists={state.lists} showList={showList} listId={listId} />
          ) : null}
          {view === "grid" ? (
            <GridView tasks={sorted} lists={state.lists} listId={listId} />
          ) : null}
        </div>
      )}
    </section>
  );
});
