import type { Task, TaskList } from "../../types";
import { openTaskGroups } from "./listGroups";
import { TaskRow } from "./TaskRow";
import { useTaskDialog } from "../TaskDialog";
import { Icon } from "../Icon";
import { cx } from "../../lib/utils";
import type { TaskSort } from "../../state/selectors";

interface ListViewProps {
  tasks: Task[];
  lists: TaskList[];
  showList?: boolean;
  sort?: TaskSort;
  group?: boolean;
  /** On Today, open tasks set to show every day until due sit in the Today group. */
  earlyInToday?: boolean;
}

export function ListView({ tasks, lists, showList, sort, group = true, earlyInToday = false }: ListViewProps) {
  const { openNew } = useTaskDialog();
  const listMap = new Map(lists.map((list) => [list.id, list]));

  if (!group) {
    return (
      <div className="task-groups">
        <ul className="task-list">
          {tasks
            .filter((task) => task.status !== "done")
            .map((task) => {
              const list = listMap.get(task.listId);
              return (
                <TaskRow
                  key={task.id}
                  task={task}
                  showList={showList}
                  listName={list?.name}
                  listColor={list?.color}
                  lists={lists}
                />
              );
            })}
        </ul>
      </div>
    );
  }

  const groups = openTaskGroups(tasks, sort, earlyInToday);

  return (
    <div className="task-groups">
      {groups.map((taskGroup) => (
        <section className={cx("task-group", taskGroup.tone && `tone-${taskGroup.tone}`)} key={taskGroup.key}>
          <header className="group-head">
            <div className="group-title">
              <h3>{taskGroup.label}</h3>
              <span className="group-count">{taskGroup.tasks.length}</span>
            </div>
            {taskGroup.date ? (
              <button
                type="button"
                className="icon-btn tiny group-add"
                aria-label={`Add a task for ${taskGroup.label}`}
                onClick={() => openNew({ dueDate: taskGroup.date, listId: tasks[0]?.listId })}
              >
                <Icon name="plus" size={15} />
              </button>
            ) : null}
          </header>
          <ul className="task-list">
            {taskGroup.tasks.map((task) => {
              const list = listMap.get(task.listId);
              return (
                <TaskRow
                  key={task.id}
                  task={task}
                  showList={showList}
                  listName={list?.name}
                  listColor={list?.color}
                  lists={lists}
                />
              );
            })}
          </ul>
        </section>
      ))}
    </div>
  );
}
