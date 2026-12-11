import { useState } from "react";
import { useNavigate } from "react-router-dom";
import type { TaskList } from "../types";
import { PageHeader } from "../components/PageHeader";
import { ListDialog } from "../components/ListDialog";
import { Icon } from "../components/Icon";
import { ListIcon } from "../components/EntityIcon";
import { useApp } from "../state/AppContext";
import { INBOX_ID } from "../data/seed";
import { plural } from "../lib/utils";

export function ListsPage() {
  const { state } = useApp();
  const navigate = useNavigate();
  const [dialog, setDialog] = useState<TaskList | "new" | null>(null);

  return (
    <>
      <PageHeader
        eyebrow="Organize"
        title="Lists"
        subtitle="Group tasks by project, subject, or part of life. Every view shows the same tasks."
        actions={
          <button type="button" className="btn btn-primary" onClick={() => setDialog("new")}>
            <Icon name="plus" size={16} /> New list
          </button>
        }
      />

      <div className="list-grid">
        {state.lists.map((list) => {
          const tasks = state.tasks.filter((task) => task.listId === list.id);
          const done = tasks.filter((task) => task.status === "done").length;
          const open = tasks.length - done;
          const percent = tasks.length ? Math.round((done / tasks.length) * 100) : 0;
          return (
            <article
              key={list.id}
              className="list-card"
              role="link"
              tabIndex={0}
              onClick={() => navigate(`/lists/${list.id}`)}
              onKeyDown={(event) => {
                if (event.key === "Enter" || event.key === " ") {
                  event.preventDefault();
                  navigate(`/lists/${list.id}`);
                }
              }}
            >
              <header className="list-card-head">
                <span className="list-card-emoji" style={{ background: `${list.color}1a`, color: list.color }}>
                  <ListIcon list={list} size={18} />
                </span>
                <div className="list-card-title">
                  <h2>{list.name}</h2>
                  <p>{plural(open, "open task")}</p>
                </div>
                <button
                  type="button"
                  className="icon-btn tiny"
                  aria-label={`Edit ${list.name}`}
                  onClick={(event) => {
                    event.stopPropagation();
                    setDialog(list);
                  }}
                >
                  <Icon name="edit" size={15} />
                </button>
              </header>
              <div className="list-card-progress">
                <div className="list-card-bar">
                  <span style={{ width: `${percent}%`, background: list.color }} />
                </div>
                <span>
                  {done}/{tasks.length || 0}
                </span>
              </div>
              <footer className="list-card-foot">
                <span>{list.id === INBOX_ID ? "Quick capture" : percent === 100 && tasks.length ? "All clear" : `${percent}% complete`}</span>
                <span className="list-card-open">
                  Open <Icon name="arrowRight" size={13} />
                </span>
              </footer>
            </article>
          );
        })}

        <button type="button" className="list-card list-card-new" onClick={() => setDialog("new")}>
          <span className="list-new-mark">
            <Icon name="plus" size={20} />
          </span>
          <strong>New list</strong>
          <span>Group a project, a place, or a part of life.</span>
        </button>
      </div>

      {dialog ? (
        <ListDialog list={dialog === "new" ? undefined : dialog} onClose={() => setDialog(null)} />
      ) : null}
    </>
  );
}
