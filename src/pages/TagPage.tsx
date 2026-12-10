import { useParams } from "react-router-dom";
import { PageHeader } from "../components/PageHeader";
import { QuickAdd } from "../components/QuickAdd";
import { TaskViews } from "../components/task/TaskViews";
import { Icon } from "../components/Icon";
import { useTaskDialog } from "../components/TaskDialog";
import { useApp } from "../state/AppContext";
import { sortTasks } from "../state/selectors";

export function TagPage() {
  const { tag = "" } = useParams();
  const decoded = decodeURIComponent(tag);
  const { state } = useApp();
  const { openNew } = useTaskDialog();
  const tasks = sortTasks(state.tasks.filter((task) => task.tags.includes(decoded)));
  const open = tasks.filter((task) => task.status !== "done").length;

  return (
    <>
      <PageHeader
        eyebrow="Tag"
        title={`#${decoded}`}
        subtitle={`${open} open task${open === 1 ? "" : "s"} across your lists.`}
        actions={
          <button
            type="button"
            className="btn btn-primary"
            onClick={() => openNew({ tags: [decoded] })}
          >
            <Icon name="plus" size={16} /> Add task
          </button>
        }
      />
      <QuickAdd placeholder={`Add a task tagged #${decoded}…`} />
      <TaskViews
        tasks={tasks}
        showList
        emptyTitle="No tagged tasks"
        emptyHint="Tag tasks to group work across lists. Add one here to start."
        addDefaults={{ tags: [decoded] }}
      />
    </>
  );
}
