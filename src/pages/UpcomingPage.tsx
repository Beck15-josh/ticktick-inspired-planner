import { PageHeader } from "../components/PageHeader";
import { QuickAdd } from "../components/QuickAdd";
import { TaskViews } from "../components/task/TaskViews";
import { Icon } from "../components/Icon";
import { useTaskDialog } from "../components/TaskDialog";
import { useApp } from "../state/AppContext";
import { sortTasks } from "../state/selectors";
import { addDays, todayKey } from "../lib/date";
import { UpcomingEvents } from "../components/calendar/EventSections";

export function UpcomingPage() {
  const { state } = useApp();
  const { openNew } = useTaskDialog();
  const tomorrow = addDays(todayKey(), 1);
  const tasks = sortTasks(
    state.tasks.filter(
      (task) => task.status !== "done" && task.dueDate !== null && task.dueDate >= tomorrow,
    ),
  );
  const open = tasks.filter((task) => task.status !== "done").length;

  return (
    <>
      <PageHeader
        eyebrow="Look ahead"
        title="Upcoming"
        subtitle={open ? `${open} item${open === 1 ? "" : "s"} on the horizon.` : "Nothing scheduled yet. Space to think."}
        actions={
          <button type="button" className="btn btn-primary" onClick={() => openNew({ dueDate: tomorrow })}>
            <Icon name="plus" size={16} /> Add task
          </button>
        }
      />
      <QuickAdd dueDate={tomorrow} placeholder="Plan something ahead…" />
      <UpcomingEvents />
      <TaskViews
        tasks={tasks}
        showList
        emptyTitle="A clear horizon"
        emptyHint="Nothing is scheduled yet. Add a task or an assignment."
        addDefaults={{ dueDate: tomorrow }}
      />
    </>
  );
}
