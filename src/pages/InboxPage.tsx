import { PageHeader } from "../components/PageHeader";
import { QuickAdd } from "../components/QuickAdd";
import { TaskViews } from "../components/task/TaskViews";
import { Icon } from "../components/Icon";
import { useTaskDialog } from "../components/TaskDialog";
import { useApp } from "../state/AppContext";
import { INBOX_ID } from "../data/seed";

export function InboxPage() {
  const { state } = useApp();
  const { openNew } = useTaskDialog();
  const tasks = state.tasks.filter((task) => task.listId === INBOX_ID);
  const open = tasks.filter((task) => task.status !== "done").length;

  return (
    <>
      <PageHeader
        eyebrow="Capture"
        title="Inbox"
        subtitle={open ? `${open} item${open === 1 ? "" : "s"} waiting to be sorted.` : "A quiet place for new items."}
        actions={
          <button type="button" className="btn btn-primary" onClick={() => openNew({ listId: INBOX_ID })}>
            <Icon name="plus" size={16} /> Add task
          </button>
        }
      />
      <QuickAdd listId={INBOX_ID} placeholder="Write it down before it slips away…" />
      <TaskViews
        tasks={tasks}
        listId={INBOX_ID}
        emptyTitle="Inbox zero"
        emptyHint="Nothing is waiting. Add a task or an assignment."
        addDefaults={{ listId: INBOX_ID }}
      />
    </>
  );
}
