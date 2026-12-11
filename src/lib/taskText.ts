import type { Task } from "../types";

type TaskWord = Pick<Task, "kind">;

export function taskNoun(task: TaskWord): "task" | "assignment" {
  return task.kind === "assignment" ? "assignment" : "task";
}

export function completionMessage(task: Pick<Task, "kind" | "repeat">): string {
  const noun = taskNoun(task);
  if (task.repeat) return `Done — recurring ${noun} moved to its next date`;
  return noun === "assignment" ? "Assignment completed" : "Task completed";
}
