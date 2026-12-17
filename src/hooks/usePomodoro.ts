import { useCallback, useEffect, useRef, useState } from "react";
import { useApp } from "../state/AppContext";
import { useToast } from "../components/Toast";
import { completionMessage } from "../lib/taskText";

export type PomodoroMode = "focus" | "short" | "long";

const MODE_LABEL: Record<PomodoroMode, string> = {
  focus: "Focus",
  short: "Short break",
  long: "Long break",
};

function playChime() {
  try {
    const Ctx = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!Ctx) return;
    const context = new Ctx();
    const notes = [523.25, 659.25, 783.99];
    notes.forEach((frequency, index) => {
      const oscillator = context.createOscillator();
      const gain = context.createGain();
      oscillator.type = "sine";
      oscillator.frequency.value = frequency;
      gain.gain.setValueAtTime(0.0001, context.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.16, context.currentTime + 0.03 + index * 0.16);
      gain.gain.exponentialRampToValueAtTime(0.0001, context.currentTime + 0.5 + index * 0.16);
      oscillator.connect(gain);
      gain.connect(context.destination);
      oscillator.start(context.currentTime + index * 0.16);
      oscillator.stop(context.currentTime + 0.9 + index * 0.16);
    });
    window.setTimeout(() => context.close(), 1600);
  } catch {
    // Audio is a nice-to-have; ignore blocked contexts.
  }
}

export function usePomodoro() {
  const { state, dispatch } = useApp();
  const { notify } = useToast();
  const settings = state.settings;

  const durations: Record<PomodoroMode, number> = {
    focus: Math.max(1, settings.focusMinutes) * 60,
    short: Math.max(1, settings.shortBreakMinutes) * 60,
    long: Math.max(1, settings.longBreakMinutes) * 60,
  };

  const [mode, setMode] = useState<PomodoroMode>("focus");
  const [remaining, setRemaining] = useState(durations.focus);
  const [running, setRunning] = useState(false);
  const [finishedFocus, setFinishedFocus] = useState(0);
  const [linkedTaskId, setLinkedTaskId] = useState<string | null>(null);
  const deadline = useRef<number | null>(null);
  const finishRef = useRef<() => void>(() => {});

  const notifyBrowser = (title: string) => {
    if (settings.notifications && "Notification" in window && Notification.permission === "granted") {
      try {
        new Notification(title, { body: "Tempo focus timer", tag: "tempo-timer" });
      } catch {
        // Ignore restricted contexts.
      }
    }
  };

  finishRef.current = () => {
    if (deadline.current === null) return;
    deadline.current = null;
    setRunning(false);
    setRemaining(0);

    if (mode === "focus") {
      dispatch({ type: "session/add", minutes: settings.focusMinutes, taskId: linkedTaskId });
      const nextCount = finishedFocus + 1;
      setFinishedFocus(nextCount);
      playChime();
      notifyBrowser("Focus session complete");
      notify(`Focus session complete — ${settings.focusMinutes} minutes logged`, { tone: "success" });
      const nextMode: PomodoroMode =
        nextCount % Math.max(1, settings.sessionsBeforeLongBreak) === 0 ? "long" : "short";
      window.setTimeout(() => {
        setMode(nextMode);
        if (settings.autoStartBreaks) {
          const seconds = durations[nextMode];
          setRemaining(seconds);
          deadline.current = Date.now() + seconds * 1000;
          setRunning(true);
        } else {
          setRemaining(durations[nextMode]);
        }
        notify(nextMode === "long" ? "Long break ready" : "Short break ready");
      }, 500);
    } else {
      playChime();
      notifyBrowser("Break over — time to focus");
      window.setTimeout(() => {
        setMode("focus");
        setRemaining(durations.focus);
      }, 400);
    }
  };

  useEffect(() => {
    if (!running) return;
    const tick = () => {
      if (deadline.current === null) return;
      const left = Math.max(0, Math.ceil((deadline.current - Date.now()) / 1000));
      setRemaining(left);
      if (left <= 0) finishRef.current();
    };
    tick();
    const interval = window.setInterval(tick, 250);
    return () => window.clearInterval(interval);
  }, [running]);

  // Keep an idle timer in sync when the durations change in Settings.
  useEffect(() => {
    if (!running) setRemaining(durations[mode]);
    // Only settings changes should reset the clock.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [settings.focusMinutes, settings.shortBreakMinutes, settings.longBreakMinutes]);

  useEffect(() => {
    if (running) {
      document.title = `${String(Math.floor(remaining / 60)).padStart(2, "0")}:${String(remaining % 60).padStart(2, "0")} · ${MODE_LABEL[mode]}`;
    } else {
      document.title = "Tempo — Personal Planner";
    }
    return () => {
      document.title = "Tempo — Personal Planner";
    };
  }, [running, remaining, mode]);

  const start = () => {
    const seconds = remaining > 0 ? remaining : durations[mode];
    setRemaining(seconds);
    deadline.current = Date.now() + seconds * 1000;
    setRunning(true);
  };

  const pause = () => {
    if (deadline.current !== null) {
      setRemaining(Math.max(0, Math.ceil((deadline.current - Date.now()) / 1000)));
    }
    deadline.current = null;
    setRunning(false);
  };

  const reset = (nextMode: PomodoroMode = mode) => {
    deadline.current = null;
    setRunning(false);
    setMode(nextMode);
    setRemaining(durations[nextMode]);
  };

  const chooseMode = (next: PomodoroMode) => {
    if (next === mode && !running) return;
    reset(next);
  };

  const skip = () => {
    const next: PomodoroMode = mode === "focus" ? "short" : "focus";
    reset(next);
    notify(mode === "focus" ? "Focus session skipped" : "Break skipped");
  };

  const toggleTask = useCallback(
    (taskId: string) => {
      const task = state.tasks.find((item) => item.id === taskId);
      if (!task) return;
      dispatch({ type: "task/toggle", id: taskId });
      notify(
        task.status === "done"
          ? task.kind === "assignment"
            ? "Assignment reopened"
            : "Task reopened"
          : completionMessage(task),
        { tone: "success" },
      );
      setLinkedTaskId(null);
    },
    [dispatch, notify, state.tasks],
  );

  const total = durations[mode];
  const progress = total > 0 ? 1 - remaining / total : 0;

  return {
    mode,
    remaining,
    running,
    progress,
    finishedFocus,
    linkedTaskId,
    setLinkedTaskId,
    chooseMode,
    start,
    pause,
    reset,
    skip,
    toggleLinkedTask: toggleTask,
    total,
  };
}
