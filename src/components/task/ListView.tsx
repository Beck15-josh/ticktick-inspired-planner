import type { Task, TaskList } from "../../types";
import { completedTasks, openTaskGroups } from "./listGroups";
import { TaskRow } from "./TaskRow";
import { useApp } from "../../state/AppContext";
import { useTaskDialog } from "../TaskDialog";
import { Icon } from "../Icon";
import { cx } from "../../lib/utils";

interface ListViewProps {
  tasks: Task[];
  lists: TaskList[];
  showList?: boolean;
  showCompleted: boolean;
  group?: boolean;
}

export function ListView({ tasks, lists, showList, showCompleted, group = true }: ListViewProps) {
  const { dispatch } = useApp();
  const { openNew } = useTaskDialog();
  const listMap = new Map(lists.map((list) => [list.id, list]));
  const open = tasks.filter((task) => task.status !== "done");
  const done = showCompleted ? completedTasks(tasks) : [];

  if (!group) {
    return (
      <div className="task-groups">
        <ul className="task-list">
          {open.map((task) => {
            const list = listMap.get(task.listId);
            return (
              <TaskRow key={task.id} task={task} showList={showList} listName={list?.name} listColor={list?.color} />
            );
          })}
        </ul>
        {done.length > 0 ? (
          <section className="task-group completed-group">
            <header className="group-head">
              <h3>Completed</h3>
              <span className="group-count">{done.length}</span>
            </header>
            <ul className="task-list">
              {done.map((task) => (
                <TaskRow key={task.id} task={task} showList={showList} listName={listMap.get(task.listId)?.name} listColor={listMap.get(task.listId)?.color} />
              ))}
            </ul>
          </section>
        ) : null}
      </div>
    );
  }

  const groups = openTaskGroups(tasks);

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
                />
              );
            })}
          </ul>
        </section>
      ))}

      {done.length > 0 ? (
        <section className="task-group completed-group">
          <header className="group-head">
            <div className="group-title">
              <h3>Completed</h3>
              <span className="group-count">{done.length}</span>
            </div>
            <button
              type="button"
              className="text-btn muted"
              onClick={() => dispatch({ type: "task/clearCompleted" })}
            >
              Clear
            </button>
          </header>
          <ul className="task-list">
            {done.map((task) => {
              const list = listMap.get(task.listId);
              return (
                <TaskRow key={task.id} task={task} showList={showList} listName={list?.name} listColor={list?.color} />
              );
            })}
          </ul>
        </section>
      ) : null}
    </div>
  );
}
