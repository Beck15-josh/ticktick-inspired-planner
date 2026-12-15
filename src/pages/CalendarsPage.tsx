import { useEffect, useRef, useState, type FormEvent } from "react";
import { Link } from "react-router-dom";
import { useCalendar } from "../calendar/CalendarContext";
import { useApp } from "../state/AppContext";
import { useConfirm } from "../components/Confirm";
import { useToast } from "../components/Toast";
import { PageHeader } from "../components/PageHeader";
import { Icon } from "../components/Icon";
import { cx } from "../lib/utils";

function canvasCalendar(name: string, description?: string): boolean {
  return /canvas|instructure/i.test(`${name} ${description ?? ""}`);
}

function syncTime(value: string | null): string {
  if (!value) return "Not synced yet";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "Not synced yet";
  return `Synced ${new Intl.DateTimeFormat(undefined, {
    month: "short",
    day: "numeric",
    hour: "numeric",
    minute: "2-digit",
  }).format(date)}`;
}

export function CalendarsPage() {
  const { state } = useApp();
  const {
    settings,
    status,
    error,
    busy,
    autoTaskBusy,
    setGoogleClientId,
    connectGoogle,
    syncGoogle,
    disconnectGoogle,
    toggleGoogleCalendar,
    setGoogleWriteCalendar,
    setGoogleAddTasks,
    setCanvasAutoTasks,
    importIcsFile,
    importIcsUrl,
    refreshIcsSource,
    removeIcsSource,
    exportTasksIcs,
    clearError,
  } = useCalendar();
  const { notify } = useToast();
  const confirm = useConfirm();
  const fileInput = useRef<HTMLInputElement>(null);
  const [clientDraft, setClientDraft] = useState(settings.googleClientId);
  const [showClientForm, setShowClientForm] = useState(!settings.googleClientId);
  const [calendarUrl, setCalendarUrl] = useState("");
  const [importingUrl, setImportingUrl] = useState(false);
  const [showSetup, setShowSetup] = useState(!settings.googleClientId);

  useEffect(() => {
    setClientDraft(settings.googleClientId);
    if (settings.googleClientId) setShowClientForm(false);
  }, [settings.googleClientId]);

  const configured = Boolean(settings.googleClientId);
  const connected = status === "connected";
  const statusLabel =
    status === "connected"
      ? "Connected"
      : status === "expired"
        ? "Reconnect needed"
        : status === "disconnected"
          ? "Not connected"
          : "Setup needed";
  const origin = typeof window === "undefined" ? "" : window.location.origin;
  const writableSelected = settings.googleCalendars.filter(
    (calendar) =>
      settings.googleSelectedIds.includes(calendar.id) &&
      (calendar.accessRole === "owner" || calendar.accessRole === "writer"),
  );
  const message = error ?? settings.googleLastError;

  const saveClientId = () => {
    const value = clientDraft.trim();
    if (!value) {
      notify("Paste your Google OAuth client ID first.");
      return;
    }
    if (!/\.apps\.googleusercontent\.com$/i.test(value)) {
      notify("That does not look like a Google client ID. It usually ends with .apps.googleusercontent.com.");
      return;
    }
    setGoogleClientId(value);
    setShowClientForm(false);
    notify("Google client ID saved", { tone: "success" });
  };

  const copyOrigin = async () => {
    try {
      await navigator.clipboard.writeText(origin);
      notify("Site address copied", { tone: "success" });
    } catch {
      notify(`Add this address in Google Cloud: ${origin}`);
    }
  };

  const importFile = async (file: File) => {
    try {
      await importIcsFile(file);
    } catch (cause) {
      notify(cause instanceof Error ? cause.message : "Could not import that calendar.");
    } finally {
      if (fileInput.current) fileInput.current.value = "";
    }
  };

  const addUrl = async (event: FormEvent) => {
    event.preventDefault();
    if (!calendarUrl.trim()) return;
    setImportingUrl(true);
    try {
      await importIcsUrl(calendarUrl);
      setCalendarUrl("");
      setShowSetup(false);
    } catch (cause) {
      notify(cause instanceof Error ? cause.message : "Could not read that calendar link.");
    } finally {
      setImportingUrl(false);
    }
  };

  const refreshSource = async (id: string) => {
    try {
      await refreshIcsSource(id);
    } catch (cause) {
      notify(cause instanceof Error ? cause.message : "Could not refresh that calendar.");
    }
  };

  const askRemoveSource = async (id: string, name: string) => {
    const ok = await confirm({
      title: `Remove ${name}?`,
      message: "Its imported events will be removed from Tempo. Your Apple Calendar is not changed.",
      confirmLabel: "Remove calendar",
      danger: true,
    });
    if (!ok) return;
    removeIcsSource(id);
    notify("Calendar removed");
  };

  const askDisconnect = async () => {
    const ok = await confirm({
      title: "Disconnect Google Calendar?",
      message:
        "Tempo will remove imported Google events and task copies from this device. Events already in Google Calendar stay there. You can reconnect later.",
      confirmLabel: "Disconnect Google",
      danger: true,
    });
    if (!ok) return;
    await disconnectGoogle();
  };

  const exportTasks = () => {
    try {
      exportTasksIcs(state.tasks);
    } catch (cause) {
      notify(cause instanceof Error ? cause.message : "Could not export tasks.");
    }
  };

  return (
    <>
      <PageHeader
        eyebrow="Bring your days together"
        title="Calendars"
        subtitle="Show Google and Apple events next to your tasks. Tempo never changes an imported event."
        actions={
          <Link to="/calendar" className="btn btn-soft">
            <Icon name="calendar" size={15} /> Open calendar
          </Link>
        }
      />

      {message ? (
        <div className="calendar-error" role="alert">
          <Icon name="info" size={16} />
          <p>{message}</p>
          <button type="button" className="icon-btn tiny" onClick={clearError} aria-label="Dismiss message">
            <Icon name="close" size={14} />
          </button>
        </div>
      ) : null}

      <div className="calendars-stack">
        <section className="settings-card calendars-card">
          <header className="calendars-card-head">
            <span className="settings-icon">
              <Icon name="calendar" size={18} />
            </span>
            <div className="calendars-card-title">
              <h2>Google Calendar</h2>
              <p>Choose calendars and decide if Tempo tasks also get Google copies.</p>
            </div>
            <span className={cx("status-pill", connected && "is-on", status === "expired" && "is-warn")}>
              {statusLabel}
            </span>
          </header>

          {!configured ? (
            <div className="setup-box">
              <p className="settings-label">First, add a Google OAuth client ID</p>
              <p className="settings-hint">
                Tempo has no server, so it needs your own Google OAuth client ID. This ID is public. Do
                not paste a client secret.
              </p>
              <div className="setup-steps">
                <span>
                  <b>1</b>
                  <span className="setup-step-copy">Open Google Cloud Console and create or choose a project.</span>
                </span>
                <span>
                  <b>2</b>
                  <span className="setup-step-copy">Enable the Google Calendar API.</span>
                </span>
                <span>
                  <b>3</b>
                  <span className="setup-step-copy">Create an OAuth client of type “Web application”.</span>
                </span>
                <span>
                  <b>4</b>
                  <span className="setup-step-copy">
                    Add this exact authorized JavaScript origin:
                    <button type="button" className="origin-copy" onClick={copyOrigin}>
                      <code>{origin}</code>
                      <Icon name="copy" size={13} />
                    </button>
                  </span>
                </span>
                <span>
                  <b>5</b>
                  <span className="setup-step-copy">
                    Paste the client ID below. Add yourself as a test user if the app is in testing.
                  </span>
                </span>
              </div>
              <a
                className="settings-link"
                href="https://console.cloud.google.com/apis/credentials"
                target="_blank"
                rel="noreferrer"
              >
                Open Google Cloud Console <Icon name="external" size={13} />
              </a>
            </div>
          ) : null}

          {showClientForm || !configured ? (
            <div className="client-id-form">
              <label className="field">
                <span className="field-label">OAuth client ID</span>
                <input
                  value={clientDraft}
                  onChange={(event) => setClientDraft(event.target.value)}
                  placeholder="1234567890-abc.apps.googleusercontent.com"
                  autoComplete="off"
                  spellCheck={false}
                  aria-label="Google OAuth client ID"
                />
              </label>
              <button type="button" className="btn btn-soft" onClick={saveClientId}>
                Save ID
              </button>
            </div>
          ) : (
            <div className="client-id-saved">
              <span><Icon name="shield" size={14} /> Client ID saved on this device</span>
              <button type="button" className="text-btn muted" onClick={() => setShowClientForm(true)}>
                Change
              </button>
            </div>
          )}

          <div className="settings-actions">
            <button
              type="button"
              className="btn btn-primary"
              onClick={() => void connectGoogle()}
              disabled={!configured || busy === "connect"}
            >
              <Icon name="link" size={15} />
              {busy === "connect"
                ? "Opening Google…"
                : status === "expired"
                  ? "Reconnect Google"
                  : connected
                    ? "Reconnect Google"
                    : "Connect Google"}
            </button>
            {configured && connected ? (
              <>
                <button
                  type="button"
                  className="btn btn-ghost"
                  onClick={() => void syncGoogle()}
                  disabled={busy === "sync"}
                >
                  <Icon name="refresh" size={15} /> {busy === "sync" ? "Syncing…" : "Sync now"}
                </button>
                <button type="button" className="btn btn-ghost" onClick={() => void askDisconnect()}>
                  Disconnect
                </button>
              </>
            ) : null}
          </div>

          <p className="calendar-sync-line">
            {status === "connected"
              ? `${syncTime(settings.googleLastSyncAt)} · Tempo refreshes while the app is open.`
              : status === "expired"
                ? "The Google connection expired. Your last imported events are still shown. Reconnect to refresh."
                : "No Google account is connected on this device."}
          </p>

          {status === "connected" && settings.googleCalendars.length > 0 ? (
            <div className="settings-section">
              <div className="settings-row">
                <div>
                  <p className="settings-label">Calendars to show</p>
                  <p className="settings-hint">
                    Canvas usually appears as a separate calendar with “Canvas” in its name.
                  </p>
                </div>
                <span className="selected-count">
                  {settings.googleSelectedIds.length} selected
                </span>
              </div>
              <div className="calendar-choice-list">
                {settings.googleCalendars.map((calendar) => {
                  const checked = settings.googleSelectedIds.includes(calendar.id);
                  const isCanvas = canvasCalendar(calendar.summary, calendar.description);
                  const writable = calendar.accessRole === "owner" || calendar.accessRole === "writer";
                  return (
                    <label key={calendar.id} className={cx("calendar-choice", checked && "is-checked")}>
                      <input
                        type="checkbox"
                        checked={checked}
                        onChange={() => toggleGoogleCalendar(calendar.id)}
                      />
                      <span
                        className="calendar-color-dot"
                        style={{ background: calendar.backgroundColor ?? "var(--line-strong)" }}
                        aria-hidden="true"
                      />
                      <span className="calendar-choice-copy">
                        <strong>
                          {calendar.summary}
                          {calendar.primary ? <span className="calendar-mini-badge">Primary</span> : null}
                          {isCanvas ? <span className="event-canvas-badge">Canvas</span> : null}
                        </strong>
                        <small>{writable ? "Can receive task copies" : "Read only"}</small>
                      </span>
                      <span className={cx("calendar-check", checked && "is-on")}>
                        <Icon name="check" size={12} />
                      </span>
                    </label>
                  );
                })}
              </div>
            </div>
          ) : null}

          {status === "connected" ? (
            <div className="settings-section">
              <div className="settings-row">
                <div>
                  <p className="settings-label">Add dated tasks to Google Calendar</p>
                  <p className="settings-hint">
                    One-way copy. Dated open tasks are added once and updated when you change them.
                    Changes in Google do not affect Tempo.
                  </p>
                </div>
                <button
                  type="button"
                  role="switch"
                  aria-checked={settings.googleAddTasks}
                  aria-label="Add dated tasks to Google Calendar"
                  className={cx("toggle", settings.googleAddTasks && "is-on")}
                  onClick={() => setGoogleAddTasks(!settings.googleAddTasks)}
                  disabled={writableSelected.length === 0}
                >
                  <span className="toggle-knob" />
                </button>
              </div>
              {writableSelected.length > 0 ? (
                <label className="settings-row compact-row">
                  <span>
                    <span className="settings-label">Task calendar</span>
                    <span className="settings-hint">Where new task copies go.</span>
                  </span>
                  <select
                    className="calendar-select"
                    value={settings.googleWriteCalendarId ?? ""}
                    onChange={(event) => setGoogleWriteCalendar(event.target.value)}
                  >
                    {writableSelected.map((calendar) => (
                      <option key={calendar.id} value={calendar.id}>
                        {calendar.summary}
                      </option>
                    ))}
                  </select>
                </label>
              ) : (
                <p className="settings-footnote">
                  Select a writable Google calendar to send tasks. Subscribed calendars such as Canvas are
                  often read only.
                </p>
              )}
              {autoTaskBusy ? <p className="settings-footnote">Adding task copies to Google Calendar…</p> : null}
            </div>
          ) : null}

          <details
            className="calendar-help"
            open={showSetup && !configured}
            onToggle={(event) => setShowSetup((event.currentTarget as HTMLDetailsElement).open)}
          >
            <summary>Google setup and permission limits</summary>
            <p>
              Google may show a consent screen for reading calendars and adding events. Access tokens last
              about one hour and are kept only for this browser session. Tempo cannot refresh them in the
              background. Reconnect when Tempo asks.
            </p>
            <p>
              In a Home Screen app, Google can block the sign-in window. Open Tempo in Safari to connect,
              then open the Home Screen app again.
            </p>
            <p>
              The OAuth client ID is visible in this app. Never put a Google client secret in a browser app.
            </p>
          </details>
        </section>

        <section className="settings-card calendars-card">
          <header className="calendars-card-head">
            <span className="settings-icon">
              <Icon name="book" size={18} />
            </span>
            <div className="calendars-card-title">
              <h2>Apple Calendar</h2>
              <p>Import or export standard .ics files. Apple has no browser calendar API.</p>
            </div>
          </header>

          <p className="settings-hint calendar-copy">
            A browser cannot read your Apple Calendar directly. Export a calendar from Apple Calendar,
            choose the .ics file here, and its events appear in Tempo. Public .ics links can refresh on
            their own. A private iCloud calendar usually cannot be read by a web app.
          </p>

          <div className="settings-actions">
            <button type="button" className="btn btn-primary" onClick={() => fileInput.current?.click()}>
              <Icon name="upload" size={15} /> Import .ics file
            </button>
            <button type="button" className="btn btn-ghost" onClick={exportTasks}>
              <Icon name="download" size={15} /> Export tasks as .ics
            </button>
            <input
              ref={fileInput}
              type="file"
              accept=".ics,text/calendar"
              className="sr-only"
              onChange={(event) => {
                const file = event.target.files?.[0];
                if (file) void importFile(file);
              }}
            />
          </div>
          <p className="settings-footnote">
            On iPhone, export tasks, open the downloaded file, and choose Add All to Calendar. This is a
            one-time copy, not a live two-way sync.
          </p>

          <form className="calendar-link-form" onSubmit={addUrl}>
            <label className="field">
              <span className="field-label">Public .ics calendar link</span>
              <input
                type="url"
                value={calendarUrl}
                onChange={(event) => setCalendarUrl(event.target.value)}
                placeholder="https://example.com/calendar.ics"
                aria-label="Public .ics calendar link"
              />
            </label>
            <button type="submit" className="btn btn-soft" disabled={importingUrl || busy === "ics"}>
              {importingUrl ? "Reading…" : "Add link"}
            </button>
          </form>
          <p className="settings-footnote">
            Paste the calendar's own .ics link. If the calendar blocks browser reads, Tempo asks its
            own server to read it instead. The link stays on your device. If Tempo still cannot read the
            link, download the .ics file instead.
          </p>

          {settings.icsSources.length > 0 ? (
            <div className="source-list">
              <p className="settings-label">Imported calendars</p>
              {settings.icsSources.map((source) => (
                <div className="source-item" key={source.id}>
                  <span className="event-icon">
                    <Icon name={canvasCalendar(source.name) ? "book" : "calendar"} size={15} />
                  </span>
                  <div className="source-copy">
                    <strong>
                      {source.name}
                      {canvasCalendar(source.name) ? <span className="event-canvas-badge">Canvas</span> : null}
                    </strong>
                    <span>
                      {source.eventCount} events · {source.url ? "Public link" : "Imported file"}
                    </span>
                    {source.lastError ? <small>{source.lastError}</small> : null}
                  </div>
                  <div className="source-actions">
                    {source.url ? (
                      <button
                        type="button"
                        className="icon-btn tiny"
                        onClick={() => void refreshSource(source.id)}
                        aria-label={`Refresh ${source.name}`}
                      >
                        <Icon name="refresh" size={14} />
                      </button>
                    ) : null}
                    <button
                      type="button"
                      className="icon-btn tiny danger"
                      onClick={() => void askRemoveSource(source.id, source.name)}
                      aria-label={`Remove ${source.name}`}
                    >
                      <Icon name="trash" size={14} />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          ) : null}

          <details className="calendar-help">
            <summary>Apple Calendar limits</summary>
            <p>
              A file import shows the events in the file at that moment. It does not update. Import the
              file again to replace its events. A public .ics link refreshes on its own while Tempo is
              open, about every 30 minutes. Tempo removes the old copy first, so a re-import or refresh
              does not create duplicates.
            </p>
            <p>
              Time zones written as TZID are shown at their written local time. A calendar made in another
              time zone can shift after you travel. Repeating events are expanded for the last year and the
              next two years.
            </p>
          </details>
        </section>

        <section className="settings-card calendars-card canvas-card">
          <header className="calendars-card-head">
            <span className="settings-icon canvas-icon">
              <Icon name="book" size={18} />
            </span>
            <div className="calendars-card-title">
              <h2>Canvas assignments</h2>
              <p>Use Google Calendar as the bridge. Tempo does not connect to Canvas directly.</p>
            </div>
            <span className="event-canvas-badge">Canvas</span>
          </header>
          <ol className="canvas-steps">
            <li>
              <span>1</span>
              <p>
                In Canvas, open Calendar and choose <b>Calendar Feed</b> at the bottom right. Copy that
                link, not the address bar link.
              </p>
            </li>
            <li>
              <span>2</span>
              <p>In Google Calendar, choose Other calendars → From URL, then paste the Canvas feed.</p>
            </li>
            <li>
              <span>3</span>
              <p>Connect Google Calendar here and select the calendar named “Canvas”.</p>
            </li>
            <li>
              <span>4</span>
              <p>
                Canvas assignments appear in your tasks on their due date. Edit, complete, or delete
                them like any other task.
              </p>
            </li>
          </ol>

          <div className="settings-row canvas-auto-row">
            <div>
              <p className="settings-label">Add Canvas assignments to my tasks</p>
              <p className="settings-hint">
                Assignments become normal tasks on the day they are due. A refresh never makes a second
                copy. If you delete one here, Tempo remembers it and does not add it again. Your Google
                Calendar is not changed.
              </p>
            </div>
            <button
              type="button"
              role="switch"
              aria-checked={settings.canvasAutoTasks}
              aria-label="Add Canvas assignments to my tasks"
              className={cx("toggle", settings.canvasAutoTasks && "is-on")}
              onClick={() => setCanvasAutoTasks(!settings.canvasAutoTasks)}
            >
              <span className="toggle-knob" />
            </button>
          </div>

          <div className="canvas-note">
            <Icon name="info" size={16} />
            <p>
              The Canvas feed link is the shorter route: paste it above and Tempo reads it for you.
              Canvas changes then reach Tempo when it refreshes, about every 30 minutes while it is open.
            </p>
          </div>
        </section>

        <section className="settings-card calendars-card">
          <header className="calendars-card-head">
            <span className="settings-icon">
              <Icon name="shield" size={18} />
            </span>
            <div className="calendars-card-title">
              <h2>Privacy and limits</h2>
              <p>Your tasks stay on this device. Calendar access is separate.</p>
            </div>
          </header>
          <ul className="calendar-limit-list">
            <li>Tasks, lists, habits, and settings remain in local browser storage.</li>
            <li>Google tokens stay in this browser session and are not saved in backups or source files.</li>
            <li>Google events refresh while Tempo is open. iOS can pause background refresh.</li>
            <li>Apple Calendar import and export are manual. Full two-way sync is not possible in a browser PWA.</li>
            <li>Imported events are read only. You can dismiss one from its details sheet, or delete its Tempo task. Both keep the original calendar event.</li>
            <li>Canvas assignments become normal Tempo tasks. Deleting one here never deletes the event in Canvas or Google Calendar, and it stays hidden after refresh.</li>
          </ul>
        </section>
      </div>
    </>
  );
}
