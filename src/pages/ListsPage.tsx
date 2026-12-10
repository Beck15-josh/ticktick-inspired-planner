import { useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import type { TaskList } from "../types";
import { PageHeader } from "../components/PageHeader";
import { ListDialog } from "../components/ListDialog";
import { Icon } from "../components/Icon";
import { useApp } from "../state/AppContext";
import { tagCounts } from "../state/selectors";
import { INBOX_ID } from "../data/seed";
import { plural } from "../lib/utils";

export function ListsPage() {
  const { state } = useApp();
  const navigate = useNavigate();
  const [dialog, setDialog] = useState<TaskList | "new" | null>(null);
  const tags = tagCounts(state);

  return (
    <>
      <PageHeader
        eyebrow="Organize"
        title="Lists"
        subtitle="Give every kind of work a home. Tasks stay in sync across all five views."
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
                  {list.emoji}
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

      {tags.length > 0 ? (
        <section className="tag-overview">
          <header className="tag-overview-head">
            <div>
              <p className="aside-eyebrow">Across lists</p>
              <h2>Tags</h2>
            </div>
            <p>Tags connect tasks in different lists.</p>
          </header>
          <div className="tag-cloud">
            {tags.map((tag) => (
              <Link to={`/tag/${encodeURIComponent(tag.tag)}`} key={tag.tag} className="tag-cloud-item">
                <span>#{tag.tag}</span>
                <span className="tag-cloud-count">{tag.count}</span>
              </Link>
            ))}
          </div>
        </section>
      ) : null}

      {dialog ? (
        <ListDialog list={dialog === "new" ? undefined : dialog} onClose={() => setDialog(null)} />
      ) : null}
    </>
  );
}
