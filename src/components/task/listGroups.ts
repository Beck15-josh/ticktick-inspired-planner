import type { Task } from "../../types";
import { addDays, todayKey } from "../../lib/date";
import { sortByTime } from "../../lib/recurrence";

export interface TaskGroup {
  key: string;
  label: string;
  hint?: string;
  tasks: Task[];
  tone?: "overdue" | "today" | "done";
  date?: string;
}

export function openTaskGroups(tasks: Task[]): TaskGroup[] {
  const today = todayKey();
  const overdue: Task[] = [];
  const todayList: Task[] = [];
  const tomorrow: Task[] = [];
  const thisWeek: Task[] = [];
  const later: Task[] = [];
  const someday: Task[] = [];

  for (const task of tasks) {
    if (task.status === "done") continue;
    if (!task.dueDate) {
      someday.push(task);
    } else if (task.dueDate < today) {
      overdue.push(task);
    } else if (task.dueDate === today) {
      todayList.push(task);
    } else if (task.dueDate === addDays(today, 1)) {
      tomorrow.push(task);
    } else if (task.dueDate <= addDays(today, 7)) {
      thisWeek.push(task);
    } else {
      later.push(task);
    }
  }

  const groups: TaskGroup[] = [
    { key: "overdue", label: "Overdue", tasks: sortByTime(overdue), tone: "overdue" },
    { key: "today", label: "Today", tasks: sortByTime(todayList), tone: "today", date: today },
    { key: "tomorrow", label: "Tomorrow", tasks: sortByTime(tomorrow), date: addDays(today, 1) },
    { key: "week", label: "Next 7 days", tasks: sortByTime(thisWeek) },
    { key: "later", label: "Later", tasks: sortByTime(later) },
    { key: "someday", label: "No date", tasks: [...someday].sort((a, b) => a.createdAt.localeCompare(b.createdAt)) },
  ];

  return groups.filter((group) => group.tasks.length > 0);
}

export function completedTasks(tasks: Task[]): Task[] {
  return tasks
    .filter((task) => task.status === "done")
    .sort((a, b) => (b.completedAt ?? b.updatedAt).localeCompare(a.completedAt ?? a.updatedAt));
}
