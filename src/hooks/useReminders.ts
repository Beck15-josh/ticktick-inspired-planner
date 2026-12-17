import { useEffect, useRef } from "react";
import { useApp } from "../state/AppContext";
import { useToast } from "../components/Toast";
import { dueDateObject, formatTime } from "../lib/date";

/**
 * Lightweight, in-app reminder engine. It checks every 30 seconds for tasks
 * whose reminder window has opened. Browser notifications are used when the
 * user has enabled them; otherwise a toast is shown.
 */
export function useReminderEngine() {
  const { state } = useApp();
  const { notify } = useToast();
  const fired = useRef<Set<string>>(new Set());
  // Read the latest tasks without restarting the timer on every change.
  const tasksRef = useRef(state.tasks);
  tasksRef.current = state.tasks;
  const notifications = state.settings.notifications;

  useEffect(() => {
    const check = () => {
      const now = Date.now();
      tasksRef.current.forEach((task) => {
        if (task.status === "done" || !task.dueDate || task.reminder === null) return;
        const due = dueDateObject(task.dueDate, task.dueTime ?? "09:00");
        if (!due) return;
        const reminderAt = due.getTime() - task.reminder * 60_000;
        if (now < reminderAt || now > due.getTime() + 10 * 60_000) return;
        const key = `${task.id}-${task.dueDate}-${task.dueTime ?? "any"}`;
        if (fired.current.has(key)) return;
        fired.current.add(key);

        const message = task.dueTime
          ? `${task.title} · ${formatTime(task.dueTime)}`
          : `${task.title} is due today`;
        notify(message);
        if (notifications && "Notification" in window && Notification.permission === "granted") {
          try {
            new Notification("Tempo reminder", { body: message, icon: "/icons/icon-192.png", tag: key });
          } catch {
            // Notifications can fail silently in some Safari contexts.
          }
        }
      });
    };

    check();
    const timer = window.setInterval(check, 30_000);
    return () => window.clearInterval(timer);
  }, [notifications, notify]);
}
