import { useState } from "react";
import { Link, useParams } from "react-router-dom";
import { PageHeader } from "../components/PageHeader";
import { QuickAdd } from "../components/QuickAdd";
import { TaskViews } from "../components/task/TaskViews";
import { ListDialog } from "../components/ListDialog";
import { Icon } from "../components/Icon";
import { ListIcon } from "../components/EntityIcon";
import { useTaskDialog } from "../components/TaskDialog";
import { useApp } from "../state/AppContext";
import { INBOX_ID } from "../data/seed";
import { sortTasks } from "../state/selectors";
import { plural } from "../lib/utils";

export function ListDetailPage() {
  const { listId = "" } = useParams();
  const { state } = useApp();
  const { openNew } = useTaskDialog();
  const [editing, setEditing] = useState(false);
  const list = state.lists.find((item) => item.id === listId);

  if (!list) {
    return (
      <div className="not-found panel">
        <p className="page-eyebrow">Not found</p>
        <h1>That list is gone.</h1>
        <p className="page-sub">It may have been deleted. Your tasks were moved to the Inbox.</p>
        <Link className="btn btn-primary" to="/lists">
          Back to lists
        </Link>
      </div>
    );
  }

  const tasks = sortTasks(state.tasks.filter((task) => task.listId === list.id));
  const done = tasks.filter((task) => task.status === "done").length;
  const open = tasks.length - done;

  return (
    <>
      <PageHeader
        eyebrow={
          <span className="eyebrow-inline">
            <span className="list-dot" style={{ background: list.color }} />
            {list.id === INBOX_ID ? "Inbox list" : "Custom list"}
          </span>
        }
        title={
          <span className="list-title">
            <span className="list-title-emoji" style={{ background: `${list.color}1a`, color: list.color }}>
              <ListIcon list={list} size={18} />
            </span>
            {list.name}
          </span>
        }
        subtitle={`${plural(open, "open task")}${done ? ` · ${done} completed` : ""}`}
        actions={
          <>
            <button type="button" className="btn btn-ghost" onClick={() => setEditing(true)}>
              <Icon name="edit" size={15} /> Edit list
            </button>
            <button type="button" className="btn btn-primary" onClick={() => openNew({ listId: list.id })}>
              <Icon name="plus" size={16} /> Add task
            </button>
          </>
        }
      />
      <QuickAdd listId={list.id} placeholder={`Add a task to ${list.name}…`} />
      <TaskViews
        tasks={tasks}
        listId={list.id}
        emptyTitle={`${list.name} is quiet`}
        emptyHint="Nothing here yet. Add the first task and give this list a purpose."
        addDefaults={{ listId: list.id }}
      />
      {editing ? <ListDialog list={list} onClose={() => setEditing(false)} /> : null}
    </>
  );
}
