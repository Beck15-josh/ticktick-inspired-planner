import { useState } from "react";
import { useNavigate } from "react-router-dom";
import type { TaskList } from "../types";
import { ListDialog } from "../components/ListDialog";
import { Icon } from "../components/Icon";
import { ListIcon } from "../components/EntityIcon";
import { useApp } from "../state/AppContext";
import { INBOX_ID } from "../data/seed";
import { openMobileNav } from "../lib/uiEvents";
import { cx, plural } from "../lib/utils";

export function ListsPage() {
  const { state } = useApp();
  const navigate = useNavigate();
  const [dialog, setDialog] = useState<TaskList | "new" | null>(null);

  const activeGoals = state.tasks.filter((task) => task.status !== "done").length;
  const completedGoals = state.tasks.filter((task) => task.status === "done").length;

  return (
    <div className="goals-page">
      <header className="done-page-head">
        <div>
          <h1>Goals</h1>
          <p className="done-page-sub">
            {plural(state.lists.length, "goal")} · {activeGoals} open · {completedGoals} done
          </p>
        </div>
        <div className="done-head-actions">
          <button type="button" className="done-head-icon" onClick={openMobileNav} aria-label="Open all sections">
            <Icon name="grid" size={23} />
          </button>
          <button type="button" className="done-head-icon" onClick={() => setDialog("new")} aria-label="New goal">
            <Icon name="plus" size={27} />
          </button>
        </div>
      </header>

      <div className="done-goal-grid">
        {state.lists.map((list) => {
          const tasks = state.tasks.filter((task) => task.listId === list.id);
          const done = tasks.filter((task) => task.status === "done").length;
          const open = tasks.length - done;
          const percent = tasks.length ? Math.round((done / tasks.length) * 100) : 0;
          const nextTask = tasks.find((task) => task.status !== "done");
          return (
            <article
              key={list.id}
              className={cx("done-goal-card", list.id === INBOX_ID && "is-inbox")}
              style={{ ["--goal-color" as string]: list.color }}
            >
              <header className="done-goal-card-head">
                <button type="button" className="done-goal-open" onClick={() => navigate(`/lists/${list.id}`)}>
                  <span className="done-goal-icon" style={{ background: `${list.color}26`, color: list.color }}>
                    <ListIcon list={list} size={20} />
                  </span>
                  <span className="done-goal-copy">
                    <strong>{list.name}</strong>
                    <small>
                      {plural(open, "open task")} · {done} done
                    </small>
                  </span>
                </button>
                <button
                  type="button"
                  className="done-goal-edit"
                  aria-label={`Edit ${list.name}`}
                  onClick={() => setDialog(list)}
                >
                  <Icon name="edit" size={16} />
                </button>
              </header>

              <div className="done-goal-progress">
                <div className="done-goal-bar" aria-hidden="true">
                  <span style={{ width: `${percent}%`, background: list.color }} />
                </div>
                <strong>{percent}%</strong>
              </div>

              <footer className="done-goal-foot">
                <span className="done-goal-next">
                  {nextTask ? (
                    <>
                      <span className="list-dot" style={{ background: list.color }} />
                      {nextTask.title}
                    </>
                  ) : tasks.length > 0 ? (
                    <>
                      <Icon name="checkCircle" size={14} /> All clear
                    </>
                  ) : (
                    "No tasks yet"
                  )}
                </span>
                <button type="button" className="done-goal-cta" onClick={() => navigate(`/lists/${list.id}`)}>
                  Open <Icon name="arrowRight" size={14} />
                </button>
              </footer>
            </article>
          );
        })}

        <button type="button" className="done-goal-new" onClick={() => setDialog("new")}>
          <span className="done-goal-new-mark">
            <Icon name="plus" size={22} />
          </span>
          <span>
            <strong>New goal</strong>
            <small>Group a project, a class, or a part of life.</small>
          </span>
        </button>
      </div>

      {dialog ? (
        <ListDialog list={dialog === "new" ? undefined : dialog} onClose={() => setDialog(null)} />
      ) : null}
    </div>
  );
}
