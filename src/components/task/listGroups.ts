import type { Task } from "../../types";
import { addDays, todayKey } from "../../lib/date";
import { compareByTime, sortByTime } from "../../lib/recurrence";
import type { TaskSort } from "../../state/selectors";

export interface TaskGroup {
  key: string;
  label: string;
  hint?: string;
  tasks: Task[];
  tone?: "overdue" | "today" | "done";
  date?: string;
}

const PRIORITY_RANK = { high: 0, medium: 1, low: 2, none: 3 };

/** The chosen sort applies inside each date group, so priority and recent
 *  additions are not undone by the group headings. */
function orderGroup(tasks: Task[], sort: TaskSort): Task[] {
  if (sort === "priority") {
    return [...tasks].sort((a, b) => {
      const diff = PRIORITY_RANK[a.priority] - PRIORITY_RANK[b.priority];
      if (diff !== 0) return diff;
      const dateDiff = (a.dueDate ?? "9999").localeCompare(b.dueDate ?? "9999");
      if (dateDiff !== 0) return dateDiff;
      return (a.dueTime ?? "99:99").localeCompare(b.dueTime ?? "99:99");
    });
  }
  if (sort === "recent") {
    return [...tasks].sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  }
  return sortByTime(tasks);
}

/** On Today, early tasks sit in the Today group after items due today. */
function orderTodayGroup(tasks: Task[], sort: TaskSort): Task[] {
  if (sort !== "due") return orderGroup(tasks, sort);
  return [...tasks].sort((a, b) => {
    const dateDiff = (a.dueDate ?? "").localeCompare(b.dueDate ?? "");
    return dateDiff !== 0 ? dateDiff : compareByTime(a, b);
  });
}

export function openTaskGroups(tasks: Task[], sort: TaskSort = "due", earlyInToday = false): TaskGroup[] {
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
    } else if (earlyInToday && task.showDailyUntilDue === true) {
      // Shown once, inside Today, with its real due date on the row.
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
    { key: "overdue", label: "Overdue", tasks: orderGroup(overdue, sort), tone: "overdue" },
    {
      key: "today",
      label: "Today",
      tasks: earlyInToday ? orderTodayGroup(todayList, sort) : orderGroup(todayList, sort),
      tone: "today",
      date: today,
    },
    { key: "tomorrow", label: "Tomorrow", tasks: orderGroup(tomorrow, sort), date: addDays(today, 1) },
    { key: "week", label: "Next 7 days", tasks: orderGroup(thisWeek, sort) },
    { key: "later", label: "Later", tasks: orderGroup(later, sort) },
    { key: "someday", label: "No date", tasks: orderGroup(someday, sort) },
  ];

  return groups.filter((group) => group.tasks.length > 0);
}

