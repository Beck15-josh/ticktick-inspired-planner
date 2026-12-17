import { useRef, useState } from "react";
import type { Theme, ViewMode } from "../types";
import { ACCENT_PRESETS, VIEW_META } from "../types";
import { isHexColor } from "../lib/accent";
import { PageHeader } from "../components/PageHeader";
import { Icon } from "../components/Icon";
import { useApp } from "../state/AppContext";
import { useCalendar } from "../calendar/CalendarContext";
import { useToast } from "../components/Toast";
import { useConfirm } from "../components/Confirm";
import { usePremium } from "../components/Premium";
import { SCENERIES } from "../lib/done";
import { normalizeState } from "../data/repository";
import { useInstallPrompt } from "../hooks/useInstallPrompt";
import { todayKey } from "../lib/date";
import { cx } from "../lib/utils";
import { Link } from "react-router-dom";

const THEMES: { value: Theme; label: string; hint: string }[] = [
  { value: "light", label: "Light", hint: "Daylight" },
  { value: "dark", label: "Dark", hint: "Low light" },
  { value: "system", label: "System", hint: "Follow device" },
];

export function SettingsPage() {
  const { state, dispatch } = useApp();
  const { settings: calendarSettings, status: googleStatus, events } = useCalendar();
  const { notify } = useToast();
  const confirm = useConfirm();
  const { premium, openPaywall } = usePremium();
  const { canInstall, installed, promptInstall } = useInstallPrompt();
  const fileInput = useRef<HTMLInputElement>(null);
  const [notificationState, setNotificationState] = useState(
    "Notification" in window ? Notification.permission : "unsupported",
  );
  const settings = state.settings;
  const isAppleMobile = /iPad|iPhone|iPod/.test(navigator.userAgent);
  const customAccent = isHexColor(settings.accent) ? settings.accent : "#3b66e8";
  const accentName = ACCENT_PRESETS.find((preset) => preset.id === settings.accent)?.label;

  const update = (patch: Partial<typeof settings>) => dispatch({ type: "settings/update", patch });

  const enableNotifications = async () => {
    if (!("Notification" in window)) {
      notify("This browser does not support notifications.");
      return;
    }
    try {
      const permission = await Notification.requestPermission();
      setNotificationState(permission);
      if (permission === "granted") {
        update({ notifications: true });
        new Notification("Done! reminders are on", { body: "You will get a quiet nudge before tasks are due.", icon: "/icons/icon-192.png" });
        notify("Notifications turned on", { tone: "success" });
      } else {
        notify("Notifications were not allowed. Reminders still appear inside Done!.");
      }
    } catch {
      notify("Could not request notification permission.");
    }
  };

  const sendTest = () => {
    try {
      new Notification("A quiet reminder from Done!", { body: "This is how a reminder will look.", icon: "/icons/icon-192.png" });
      notify("Test notification sent", { tone: "success" });
    } catch {
      notify("The browser blocked the test notification.");
    }
  };

  const exportData = () => {
    try {
      const blob = new Blob([JSON.stringify(state, null, 2)], { type: "application/json" });
      const url = URL.createObjectURL(blob);
      const anchor = document.createElement("a");
      anchor.href = url;
      anchor.download = `tempo-backup-${todayKey()}.json`;
      document.body.appendChild(anchor);
      anchor.click();
      anchor.remove();
      URL.revokeObjectURL(url);
      notify("Backup downloaded", { tone: "success" });
    } catch {
      notify("Could not create the backup file.");
    }
  };

  const importData = async (file: File) => {
    try {
      const text = await file.text();
      const imported = normalizeState(JSON.parse(text));
      if (!imported) {
        notify("That file is not a Done! backup.");
        return;
      }
      const ok = await confirm({
        title: "Replace your planner?",
        message: `This imports ${imported.tasks.length} tasks and ${imported.lists.length} lists, replacing what is on this device.`,
        confirmLabel: "Import backup",
      });
      if (!ok) return;
      dispatch({ type: "state/import", state: imported });
      notify("Backup imported", { tone: "success" });
    } catch {
      notify("Could not read that file. Use a Done! JSON backup.");
    } finally {
      if (fileInput.current) fileInput.current.value = "";
    }
  };

  const clearCompleted = async () => {
    const completed = state.tasks.filter((task) => task.status === "done");
    if (completed.length === 0) {
      notify("No completed tasks to delete.");
      return;
    }
    const ok = await confirm({
      title: `Delete ${completed.length} completed task${completed.length === 1 ? "" : "s"}?`,
      message: "This permanently removes finished tasks from this device. Export a backup first if you need one.",
      confirmLabel: "Delete completed",
      danger: true,
    });
    if (!ok) return;
    dispatch({ type: "task/clearCompleted" });
    notify("Completed tasks deleted");
  };

  const reset = async (sample: boolean) => {
    const ok = await confirm({
      title: sample ? "Load the sample planner?" : "Clear all data?",
      message: sample
        ? "This replaces your current tasks, lists, habits and focus sessions with sample content."
        : "This removes all tasks, lists, habits and focus sessions on this device. Export a backup first if you need one.",
      confirmLabel: sample ? "Load sample" : "Clear all data",
      danger: !sample,
    });
    if (!ok) return;
    dispatch({ type: "state/reset", sample });
    notify(sample ? "Sample planner loaded" : "All data cleared");
  };

  return (
    <>
      <PageHeader
        title="Settings"
        subtitle="Appearance, task defaults, focus lengths, and your data."
      />

      <div className="settings-grid">
        <section className="settings-card">
          <header className="settings-head">
            <span className="settings-icon">
              <Icon name="sun" size={18} />
            </span>
            <div>
              <h2>Appearance</h2>
              <p>Theme and accent color.</p>
            </div>
          </header>

          <div className="theme-picker">
            {THEMES.map((theme) => (
              <button
                key={theme.value}
                type="button"
                className={cx("theme-option", settings.theme === theme.value && "is-active")}
                onClick={() => update({ theme: theme.value })}
                aria-pressed={settings.theme === theme.value}
              >
                <span className={cx("theme-preview", `preview-${theme.value}`)}>
                  <span className="theme-preview-side" />
                  <span className="theme-preview-body">
                    <span />
                    <span />
                    <span />
                  </span>
                </span>
                <span className="theme-option-copy">
                  <strong>{theme.label}</strong>
                  <span>{theme.hint}</span>
                </span>
                {settings.theme === theme.value ? <Icon name="check" size={15} /> : null}
              </button>
            ))}
          </div>

          <div className="settings-row accent-heading">
            <div>
              <p className="settings-label">Accent color</p>
              <p className="settings-hint">Buttons, checks, links and active tabs.</p>
            </div>
            <span
              className="accent-current"
              style={{ background: isHexColor(settings.accent) ? settings.accent : "var(--accent)" }}
              aria-hidden="true"
            />
          </div>

          <div className="accent-picker" role="group" aria-label="Accent color">
            {ACCENT_PRESETS.map((preset) => (
              <button
                key={preset.id}
                type="button"
                className={cx("accent-swatch", settings.accent === preset.id && "is-active")}
                style={{ background: preset.color }}
                onClick={() => update({ accent: preset.id })}
                aria-label={`${preset.label} accent`}
                aria-pressed={settings.accent === preset.id}
              >
                <Icon name="check" size={15} />
              </button>
            ))}
            <label
              className={cx("accent-swatch", "accent-custom", isHexColor(settings.accent) && "is-active")}
              style={isHexColor(settings.accent) ? { background: settings.accent } : undefined}
              title="Custom color"
            >
              <input
                type="color"
                value={customAccent}
                onChange={(event) => update({ accent: event.target.value })}
                aria-label="Choose a custom accent color"
              />
              <Icon name="plus" size={15} />
            </label>
          </div>
          <p className="accent-note">
            {isHexColor(settings.accent)
              ? `Custom color ${settings.accent.toUpperCase()}`
              : `${accentName ?? "Sky"} accent`}
          </p>

          <div className="settings-row scenery-heading">
            <div>
              <p className="settings-label">Today scenery</p>
              <p className="settings-hint">
                {premium
                  ? "Choose the artwork behind the Today header."
                  : "Dusk peaks is free. Unlock three more sceneries with Premium."}
              </p>
            </div>
            {!premium ? (
              <button type="button" className="text-btn" onClick={openPaywall}>
                Unlock
              </button>
            ) : null}
          </div>
          <div className="scenery-picker" role="group" aria-label="Today scenery">
            {SCENERIES.map((scenery) => {
              const locked = scenery.premium && !premium;
              const active = settings.scenery === scenery.id;
              return (
                <button
                  key={scenery.id}
                  type="button"
                  className={cx(
                    "scenery-option",
                    `scenery-${scenery.id}`,
                    active && "is-active",
                    locked && "is-locked",
                  )}
                  aria-pressed={active}
                  aria-label={locked ? `${scenery.label}, Premium` : scenery.label}
                  onClick={() => {
                    if (locked) {
                      openPaywall();
                      return;
                    }
                    update({ scenery: scenery.id });
                  }}
                >
                  <span className="scenery-thumb" aria-hidden="true">
                    <span className="scenery-thumb-sun" />
                    <span className="scenery-thumb-hills" />
                  </span>
                  <span className="scenery-option-label">
                    {scenery.label}
                    {locked ? <Icon name="lock" size={12} /> : null}
                  </span>
                </button>
              );
            })}
          </div>
        </section>

        <section className="settings-card">
          <header className="settings-head">
            <span className="settings-icon">
              <Icon name="calendar" size={18} />
            </span>
            <div>
              <h2>Calendars</h2>
              <p>Google and Apple events next to your tasks.</p>
            </div>
          </header>
          <div className="settings-row">
            <div>
              <p className="settings-label">Google Calendar</p>
              <p className="settings-hint">
                {googleStatus === "connected"
                  ? `${calendarSettings.googleSelectedIds.length} calendar${calendarSettings.googleSelectedIds.length === 1 ? "" : "s"} selected.`
                  : googleStatus === "expired"
                    ? "Connection expired. Reconnect to update events."
                    : googleStatus === "not_configured"
                      ? "Add a free Google OAuth client ID to connect."
                      : "Not connected."}
              </p>
            </div>
            <span className={cx("status-pill", googleStatus === "connected" && "is-on")}>
              {googleStatus === "connected" ? "On" : googleStatus === "expired" ? "Expired" : "Off"}
            </span>
          </div>
          <div className="settings-row">
            <div>
              <p className="settings-label">Calendar events</p>
              <p className="settings-hint">
                {events.length > 0
                  ? `${events.length} event${events.length === 1 ? "" : "s"} imported. Apple .ics files are included.`
                  : "Import Apple .ics files or connect Google to see events here."}
              </p>
            </div>
          </div>
          <Link to="/calendars" className="settings-link">
            Manage calendars <Icon name="arrowRight" size={14} />
          </Link>
        </section>

        <section className="settings-card">
          <header className="settings-head">
            <span className="settings-icon">
              <Icon name="list" size={18} />
            </span>
            <div>
              <h2>Tasks and views</h2>
              <p>How your planner behaves.</p>
            </div>
          </header>

          <div className="settings-row">
            <div>
              <p className="settings-label">Default task view</p>
              <p className="settings-hint">Used for Inbox, Today, and every list. List is the starting point.</p>
            </div>
          </div>
          <div className="view-picker">
            {VIEW_META.map((view) => (
              <button
                key={view.id}
                type="button"
                className={cx("view-pick", settings.defaultView === view.id && "is-active")}
                onClick={() => update({ defaultView: view.id as ViewMode })}
                aria-pressed={settings.defaultView === view.id}
              >
                <Icon name={view.icon} size={17} />
                {view.label}
              </button>
            ))}
          </div>

          <div className="settings-row">
            <div>
              <p className="settings-label">Week starts on</p>
              <p className="settings-hint">Used by calendars and habit weeks.</p>
            </div>
            <div className="segment mini">
              <button
                type="button"
                className={cx(settings.weekStartsOn === 1 && "is-active")}
                onClick={() => update({ weekStartsOn: 1 })}
              >
                Monday
              </button>
              <button
                type="button"
                className={cx(settings.weekStartsOn === 0 && "is-active")}
                onClick={() => update({ weekStartsOn: 0 })}
              >
                Sunday
              </button>
            </div>
          </div>

          <div className="settings-row">
            <div>
              <p className="settings-label">Completed tasks</p>
              <p className="settings-hint">Finished tasks move to their own section, out of active lists.</p>
            </div>
            <Link to="/completed" className="text-btn">
              Open
            </Link>
          </div>

          <div className="settings-row">
            <div>
              <p className="settings-label">Grid card density</p>
              <p className="settings-hint">Comfortable cards or a tighter scan.</p>
            </div>
            <div className="segment mini">
              <button
                type="button"
                className={cx(settings.gridDensity === "compact" && "is-active")}
                onClick={() => update({ gridDensity: "compact" })}
              >
                Compact
              </button>
              <button
                type="button"
                className={cx(settings.gridDensity === "comfortable" && "is-active")}
                onClick={() => update({ gridDensity: "comfortable" })}
              >
                Comfortable
              </button>
            </div>
          </div>
        </section>

        <section className="settings-card">
          <header className="settings-head">
            <span className="settings-icon">
              <Icon name="timer" size={18} />
            </span>
            <div>
              <h2>Focus timer</h2>
              <p>Set your own rhythm.</p>
            </div>
          </header>

          <div className="number-grid">
            <NumberField
              label="Focus"
              value={settings.focusMinutes}
              min={1}
              max={120}
              suffix="min"
              onChange={(value) => update({ focusMinutes: value })}
            />
            <NumberField
              label="Short break"
              value={settings.shortBreakMinutes}
              min={1}
              max={30}
              suffix="min"
              onChange={(value) => update({ shortBreakMinutes: value })}
            />
            <NumberField
              label="Long break"
              value={settings.longBreakMinutes}
              min={1}
              max={60}
              suffix="min"
              onChange={(value) => update({ longBreakMinutes: value })}
            />
            <NumberField
              label="Long break after"
              value={settings.sessionsBeforeLongBreak}
              min={2}
              max={8}
              suffix="sessions"
              onChange={(value) => update({ sessionsBeforeLongBreak: value })}
            />
          </div>

          <div className="settings-row">
            <div>
              <p className="settings-label">Auto-start breaks</p>
              <p className="settings-hint">Begin the break as soon as focus ends.</p>
            </div>
            <Toggle
              checked={settings.autoStartBreaks}
              onChange={(value) => update({ autoStartBreaks: value })}
              label="Auto-start breaks"
            />
          </div>
          <Link to="/focus" className="settings-link">
            Open the focus timer <Icon name="arrowRight" size={14} />
          </Link>
        </section>

        <section className="settings-card">
          <header className="settings-head">
            <span className="settings-icon">
              <Icon name="bell" size={18} />
            </span>
            <div>
              <h2>Reminders</h2>
              <p>Quiet nudges before a task is due.</p>
            </div>
          </header>
          <div className="settings-row">
            <div>
              <p className="settings-label">Browser notifications</p>
              <p className="settings-hint">
                {notificationState === "granted"
                  ? "Allowed on this device. Reminders also show as in-app toasts."
                  : notificationState === "denied"
                    ? "Blocked in your browser settings. In-app toasts will still appear."
                    : "Ask for permission to show reminders outside the app."}
              </p>
            </div>
            <span className={cx("status-pill", settings.notifications && notificationState === "granted" && "is-on")}>
              {settings.notifications && notificationState === "granted" ? "On" : "Off"}
            </span>
          </div>
          <div className="settings-actions">
            <button type="button" className="btn btn-soft" onClick={enableNotifications}>
              <Icon name="bell" size={15} /> {notificationState === "granted" ? "Re-check permission" : "Enable notifications"}
            </button>
            <button
              type="button"
              className="btn btn-ghost"
              onClick={sendTest}
              disabled={notificationState !== "granted"}
            >
              Send test
            </button>
            {settings.notifications ? (
              <button type="button" className="btn btn-ghost" onClick={() => update({ notifications: false })}>
                Turn off
              </button>
            ) : null}
          </div>
          <p className="settings-footnote">
            Reminders need a due date. In-app toasts work even when notifications are off.
          </p>
        </section>

        <section className="settings-card">
          <header className="settings-head">
            <span className="settings-icon">
              <Icon name="download" size={18} />
            </span>
            <div>
              <h2>Your data</h2>
              <p>Saved on this device. Export a backup any time.</p>
            </div>
          </header>
          <div className="data-summary">
            <div>
              <strong>{state.tasks.length}</strong>
              <span>tasks</span>
            </div>
            <div>
              <strong>{state.lists.length}</strong>
              <span>lists</span>
            </div>
            <div>
              <strong>{state.habits.length}</strong>
              <span>habits</span>
            </div>
            <div>
              <strong>{state.sessions.length}</strong>
              <span>sessions</span>
            </div>
          </div>
          <div className="settings-actions">
            <button type="button" className="btn btn-soft" onClick={exportData}>
              <Icon name="download" size={15} /> Export backup
            </button>
            <button type="button" className="btn btn-ghost" onClick={() => fileInput.current?.click()}>
              <Icon name="upload" size={15} /> Import
            </button>
            <input
              ref={fileInput}
              type="file"
              accept="application/json,.json"
              className="sr-only"
              onChange={(event) => {
                const file = event.target.files?.[0];
                if (file) void importData(file);
              }}
            />
            <button type="button" className="btn btn-ghost" onClick={() => void clearCompleted()}>
              Delete completed
            </button>
          </div>
          <div className="settings-actions">
            <button type="button" className="btn btn-ghost" onClick={() => reset(true)}>
              Load sample planner
            </button>
            <button type="button" className="btn btn-danger-ghost" onClick={() => reset(false)}>
              <Icon name="trash" size={15} /> Clear all data
            </button>
          </div>
          <p className="settings-footnote">
            New planners start empty. Load the sample only if you want to explore Done! first.
          </p>
        </section>

        <section className="settings-card settings-premium-card">
          <header className="settings-head">
            <span className="settings-icon">
              <Icon name="crown" size={18} />
            </span>
            <div>
              <h2>Done! Premium</h2>
              <p>{premium ? "Active on this device." : "Mood tracker, advanced insights and premium sceneries."}</p>
            </div>
          </header>
          <div className="settings-row">
            <div>
              <p className="settings-label">Local preview</p>
              <p className="settings-hint">
                {premium
                  ? "All premium tools are unlocked. No payment was taken."
                  : "Unlock every premium tool with one tap. No payment is taken in this local build."}
              </p>
            </div>
            <span className={cx("status-pill", premium && "is-on")}>{premium ? "Unlocked" : "Locked"}</span>
          </div>
          <div className="settings-actions">
            {premium ? (
              <button
                type="button"
                className="btn btn-ghost"
                onClick={() => {
                  update({ premium: false });
                  notify("Premium preview turned off");
                }}
              >
                Turn off preview
              </button>
            ) : (
              <button type="button" className="btn btn-primary" onClick={openPaywall}>
                <Icon name="sparkle" size={15} /> Upgrade to Done! Premium
              </button>
            )}
          </div>
        </section>

        <section className="settings-card">
          <header className="settings-head">
            <span className="settings-icon">
              <Icon name="sparkle" size={18} />
            </span>
            <div>
              <h2>App</h2>
              <p>Install Done! and use it offline.</p>
            </div>
          </header>
          <div className="settings-row">
            <div>
              <p className="settings-label">Install on this device</p>
              <p className="settings-hint">
                {installed
                  ? "Done! is already installed. It opens in its own window."
                  : canInstall
                    ? "Add Done! to your home screen for a full-screen app."
                    : isAppleMobile
                      ? "In Safari, tap Share, then Add to Home Screen."
                      : "Use your browser menu to install this app."}
              </p>
            </div>
            <button
              type="button"
              className="btn btn-soft"
              disabled={!canInstall || installed}
              onClick={async () => {
                const accepted = await promptInstall();
                notify(accepted ? "Installing Done!" : "Install was dismissed");
              }}
            >
              <Icon name="download" size={15} /> Install
            </button>
          </div>
          <div className="about-list">
            <div>
              <span>Done! — Happy Productivity</span>
              <span>Version 1.14</span>
            </div>
            <div>
              <span>Storage</span>
              <span>This device (LocalStorage)</span>
            </div>
            <div>
              <span>Offline</span>
              <span>Cached app shell</span>
            </div>
            <div>
              <span>Views</span>
              <span>List · Board · Calendar · Timeline · Grid</span>
            </div>
          </div>
        </section>
      </div>
    </>
  );
}

function Toggle({
  checked,
  onChange,
  label,
}: {
  checked: boolean;
  onChange: (value: boolean) => void;
  label: string;
}) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={label}
      className={cx("toggle", checked && "is-on")}
      onClick={() => onChange(!checked)}
    >
      <span className="toggle-knob" />
    </button>
  );
}

function NumberField({
  label,
  value,
  onChange,
  min,
  max,
  suffix,
}: {
  label: string;
  value: number;
  onChange: (value: number) => void;
  min: number;
  max: number;
  suffix: string;
}) {
  const set = (next: number) => onChange(Math.max(min, Math.min(max, next)));
  return (
    <div className="number-field">
      <span className="settings-label">{label}</span>
      <div className="number-control">
        <button type="button" onClick={() => set(value - 1)} disabled={value <= min} aria-label={`Decrease ${label}`}>
          −
        </button>
        <span>
          {value} <small>{suffix}</small>
        </span>
        <button type="button" onClick={() => set(value + 1)} disabled={value >= max} aria-label={`Increase ${label}`}>
          +
        </button>
      </div>
    </div>
  );
}
