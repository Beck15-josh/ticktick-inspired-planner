import type { Task, TaskDraft, ViewMode } from "../../types";
import { VIEW_META } from "../../types";
import { useApp } from "../../state/AppContext";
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

export function TaskViews({ tasks, listId, showList, emptyTitle, emptyHint, addDefaults }: TaskViewsProps) {
  const { state, dispatch } = useApp();
  const view = state.settings.defaultView;
  const showCompleted = state.settings.showCompleted;

  const openCount = tasks.filter((task) => task.status !== "done").length;
  const doneCount = tasks.length - openCount;

  const visibleTasks =
    view === "board"
      ? tasks
      : tasks.filter((task) => task.status !== "done" || showCompleted);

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

      {visibleTasks.length === 0 && openCount === 0 ? (
        <EmptyState
          title={emptyTitle}
          hint={emptyHint}
          defaults={{ listId, ...addDefaults }}
        />
      ) : (
        <div className="views-body" role="tabpanel" key={view}>
          {view === "list" ? (
            <ListView
              tasks={visibleTasks}
              lists={state.lists}
              showList={showList}
              showCompleted={showCompleted}
            />
          ) : null}
          {view === "board" ? (
            <BoardView tasks={tasks} lists={state.lists} showList={showList} listId={listId} />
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
