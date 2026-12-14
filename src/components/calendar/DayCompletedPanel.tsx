import type { Task, TaskList } from "../../types";
import { TaskRow } from "../task/TaskRow";

interface DayCompletedPanelProps {
  tasks: Task[];
  lists: TaskList[];
}

/** Finished work for one calendar day, kept out of the active task list. */
export function DayCompletedPanel({ tasks, lists }: DayCompletedPanelProps) {
  if (tasks.length === 0) return null;

  return (
    <section className="completed-day-panel" aria-label="Completed tasks for this day">
      <header className="completed-day-head">
        <h2>Completed</h2>
        <span className="completed-day-count">{tasks.length}</span>
      </header>
      <ul className="task-list agenda-task-list completed-day-list">
        {tasks.map((task) => {
          const list = lists.find((item) => item.id === task.listId);
          return (
            <TaskRow
              key={task.id}
              task={task}
              showList
              compactMeta
              plainDone
              listName={list?.name}
              listColor={list?.color}
              lists={lists}
            />
          );
        })}
      </ul>
    </section>
  );
}
