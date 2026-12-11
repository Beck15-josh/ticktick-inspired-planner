import { useMemo } from "react";
import type { Task, TaskList } from "../../types";
import { dayNumber, formatDate, formatWeekday, relativeDay } from "../../lib/date";
import { sortByTime } from "../../lib/recurrence";
import { useApp } from "../../state/AppContext";
import { useToast } from "../Toast";
import { useTaskDialog } from "../TaskDialog";
import { TaskCheck } from "../TaskCheck";
import { TaskMenu } from "./TaskMenu";
import { TaskMeta } from "./TaskMeta";
import { SwipeRow } from "./SwipeRow";
import { Icon } from "../Icon";
import { cx } from "../../lib/utils";

interface TimelineViewProps {
  tasks: Task[];
  lists: TaskList[];
  showList?: boolean;
  listId?: string;
}

export function TimelineView({ tasks, lists, showList, listId }: TimelineViewProps) {
  const { dispatch } = useApp();
  const { notify } = useToast();
  const { openNew, openTask } = useTaskDialog();
  const listMap = new Map(lists.map((list) => [list.id, list]));

  const toggle = (task: Task) => {
    dispatch({ type: "task/toggle", id: task.id });
    if (task.status !== "done") {
      notify(task.repeat ? "Done — recurring task moved to its next date" : "Task completed", {
        tone: "success",
      });
    }
  };

  const groups = useMemo(() => {
    const map = new Map<string, Task[]>();
    tasks.forEach((task) => {
      if (!task.dueDate) return;
      const current = map.get(task.dueDate) ?? [];
      current.push(task);
      map.set(task.dueDate, current);
    });
    return [...map.entries()]
      .sort((a, b) => a[0].localeCompare(b[0]))
      .map(([date, dateTasks]) => ({ date, tasks: sortByTime(dateTasks) }));
  }, [tasks]);

  const undated = tasks.filter((task) => !task.dueDate);

  return (
    <div className="timeline-view">
      {groups.map((group) => (
        <section className="timeline-group" key={group.date}>
          <div className="timeline-rail">
            <span className="timeline-weekday">{formatWeekday(group.date)}</span>
            <span className="timeline-day">{dayNumber(group.date)}</span>
            <span className="timeline-line" />
          </div>
          <div className="timeline-body">
            <header className="timeline-head">
              <h3>{relativeDay(group.date)}</h3>
              {relativeDay(group.date) !== formatDate(group.date) ? (
                <span className="timeline-sub">{formatDate(group.date)}</span>
              ) : null}
              <button
                type="button"
                className="icon-btn tiny"
                aria-label={`Add a task on ${formatDate(group.date)}`}
                onClick={() => openNew({ dueDate: group.date, listId })}
              >
                <Icon name="plus" size={15} />
              </button>
            </header>
            <ul className="timeline-tasks">
              {group.tasks.map((task) => {
                const list = listMap.get(task.listId);
                return (
                  <li
                    key={task.id}
                    className={cx(
                      "timeline-card",
                      task.status === "done" && "is-done",
                      task.kind === "assignment" && "is-assignment",
                      `prio-${task.priority}`,
                    )}
                  >
                    <SwipeRow
                      className="timeline-card-swipe"
                      onComplete={() => toggle(task)}
                      completed={task.status === "done"}
                      label={task.repeat ? "Done" : "Complete"}
                    >
                      <TaskCheck task={task} size="sm" onToggle={() => toggle(task)} />
                      <div className="timeline-card-body">
                        <button type="button" className="task-title-btn" onClick={() => openTask(task)}>
                          <span className="task-title">{task.title}</span>
                        </button>
                        <TaskMeta task={task} showList={showList} hideDate listName={list?.name} listColor={list?.color} />
                      </div>
                      <TaskMenu task={task} lists={lists} />
                    </SwipeRow>
                  </li>
                );
              })}
            </ul>
          </div>
        </section>
      ))}

      {groups.length === 0 && undated.length === 0 ? (
        <p className="view-placeholder">No dated tasks to lay out yet.</p>
      ) : null}

      {undated.length > 0 ? (
        <section className="timeline-group undated">
          <div className="timeline-rail">
            <span className="timeline-weekday">—</span>
            <span className="timeline-day">·</span>
            <span className="timeline-line" />
          </div>
          <div className="timeline-body">
            <header className="timeline-head">
              <h3>No date</h3>
              <span className="timeline-sub">Ready when you are</span>
            </header>
            <ul className="timeline-tasks">
              {undated.map((task) => {
                const list = listMap.get(task.listId);
                return (
                  <li
                    key={task.id}
                    className={cx(
                      "timeline-card",
                      task.status === "done" && "is-done",
                      task.kind === "assignment" && "is-assignment",
                      `prio-${task.priority}`,
                    )}
                  >
                    <SwipeRow
                      className="timeline-card-swipe"
                      onComplete={() => toggle(task)}
                      completed={task.status === "done"}
                      label={task.repeat ? "Done" : "Complete"}
                    >
                      <TaskCheck task={task} size="sm" onToggle={() => toggle(task)} />
                      <div className="timeline-card-body">
                        <button type="button" className="task-title-btn" onClick={() => openTask(task)}>
                          <span className="task-title">{task.title}</span>
                        </button>
                        <TaskMeta task={task} showList={showList} hideDate listName={list?.name} listColor={list?.color} />
                      </div>
                      <TaskMenu task={task} lists={lists} />
                    </SwipeRow>
                  </li>
                );
              })}
            </ul>
          </div>
        </section>
      ) : null}
    </div>
  );
}
