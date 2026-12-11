import { useEffect, useRef, useState, type FormEvent } from "react";
import type { ImportantEvent } from "../../types";
import { todayKey } from "../../lib/date";
import { uid } from "../../lib/utils";
import { useApp } from "../../state/AppContext";
import { useToast } from "../Toast";
import { useConfirm } from "../Confirm";
import { Modal } from "../Modal";
import { Icon } from "../Icon";

interface ImportantEventDialogProps {
  event?: ImportantEvent;
  defaultDate?: string;
  onClose: () => void;
}

export function ImportantEventDialog({ event, defaultDate, onClose }: ImportantEventDialogProps) {
  const { dispatch } = useApp();
  const { notify } = useToast();
  const confirm = useConfirm();
  const [title, setTitle] = useState(event?.title ?? "");
  const [date, setDate] = useState(event?.date ?? defaultDate ?? todayKey());
  const [time, setTime] = useState(event?.time ?? "");
  const [notes, setNotes] = useState(event?.notes ?? "");
  const [error, setError] = useState("");
  const [closing, setClosing] = useState(false);
  const closeTimer = useRef<number | null>(null);
  const submittedRef = useRef(false);

  useEffect(
    () => () => {
      if (closeTimer.current !== null) window.clearTimeout(closeTimer.current);
    },
    [],
  );

  const close = () => {
    if (closeTimer.current !== null) return;
    setClosing(true);
    closeTimer.current = window.setTimeout(() => {
      closeTimer.current = null;
      onClose();
    }, 170);
  };

  const submit = (submitEvent: FormEvent) => {
    submitEvent.preventDefault();
    if (submittedRef.current) return;
    const clean = title.trim();
    if (!clean) {
      setError("Enter a name for this date.");
      return;
    }
    if (!date) {
      setError("Choose a date.");
      return;
    }
    submittedRef.current = true;
    const stamp = new Date().toISOString();
    if (event) {
      dispatch({
        type: "event/update",
        id: event.id,
        patch: { title: clean, date, time: time || null, notes: notes.trim() },
      });
      notify("Important date updated", { tone: "success" });
    } else {
      dispatch({
        type: "event/add",
        event: {
          id: uid("event"),
          title: clean,
          date,
          time: time || null,
          notes: notes.trim(),
          createdAt: stamp,
          updatedAt: stamp,
        },
      });
      notify("Important date added", { tone: "success" });
    }
    close();
  };

  const remove = async () => {
    if (!event) return;
    const ok = await confirm({
      title: "Delete this date?",
      message: `“${event.title}” will be removed from the calendar. This cannot be undone.`,
      confirmLabel: "Delete date",
      danger: true,
    });
    if (!ok) return;
    dispatch({ type: "event/delete", id: event.id });
    notify("Important date deleted");
    close();
  };

  return (
    <Modal
      open
      onClose={close}
      closing={closing}
      title={event ? "Edit important date" : "New important date"}
      eyebrow="Tests, exams, and dates to remember"
      size="sm"
      headerAside={
        <button type="submit" form="important-form" className="text-btn modal-save">
          {event ? "Save" : "Add"}
        </button>
      }
      footer={
        <>
          {event ? (
            <button type="button" className="btn btn-ghost btn-danger-ghost" onClick={remove}>
              <Icon name="trash" size={16} /> Delete
            </button>
          ) : (
            <span />
          )}
          <div className="foot-actions">
            <button type="button" className="btn btn-ghost" onClick={close}>
              Cancel
            </button>
            <button type="submit" form="important-form" className="btn btn-primary">
              {event ? "Save date" : "Add date"}
            </button>
          </div>
        </>
      }
    >
      <form id="important-form" className="important-form" onSubmit={submit}>
        <label className="field">
          <span className="field-label">Name</span>
          <input
            value={title}
            onChange={(changeEvent) => {
              setTitle(changeEvent.target.value);
              if (error) setError("");
            }}
            placeholder="e.g. Biology midterm"
            maxLength={140}
            data-autofocus
          />
        </label>
        {error ? (
          <p className="form-error" role="alert">
            {error}
          </p>
        ) : null}
        <div className="field-grid">
          <label className="field">
            <span className="field-label">
              <Icon name="calendar" size={14} /> Date
            </span>
            <input type="date" value={date} onChange={(changeEvent) => setDate(changeEvent.target.value)} />
          </label>
          <label className="field">
            <span className="field-label">
              <Icon name="clock" size={14} /> Time (optional)
            </span>
            <input type="time" value={time} onChange={(changeEvent) => setTime(changeEvent.target.value)} />
          </label>
        </div>
        <label className="field">
          <span className="field-label">Description (optional)</span>
          <textarea
            className="task-notes-input"
            value={notes}
            onChange={(changeEvent) => setNotes(changeEvent.target.value)}
            placeholder="Room, chapters to revise, what to bring…"
            rows={3}
          />
        </label>
      </form>
    </Modal>
  );
}
