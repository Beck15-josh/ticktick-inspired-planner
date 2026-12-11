import { useEffect, useRef, useState, type FormEvent } from "react";
import type { TaskList } from "../types";
import { LIST_COLORS, LIST_ICONS } from "../types";
import { listIconName } from "../lib/entityIcons";
import { INBOX_ID } from "../data/seed";
import { useApp } from "../state/AppContext";
import { useToast } from "./Toast";
import { useConfirm } from "./Confirm";
import { Modal } from "./Modal";
import { Icon } from "./Icon";
import { cx } from "../lib/utils";

interface ListDialogProps {
  list?: TaskList;
  onClose: () => void;
}

export function ListDialog({ list, onClose }: ListDialogProps) {
  const { state, dispatch } = useApp();
  const { notify } = useToast();
  const confirm = useConfirm();
  const [name, setName] = useState(list?.name ?? "");
  const [icon, setIcon] = useState(list ? listIconName(list) : "inbox");
  const [color, setColor] = useState(list?.color ?? LIST_COLORS[state.lists.length % LIST_COLORS.length]);
  const [error, setError] = useState("");
  const [closing, setClosing] = useState(false);
  const closeTimer = useRef<number | null>(null);
  const submittedRef = useRef(false);
  const count = list ? state.tasks.filter((task) => task.listId === list.id).length : 0;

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

  const submit = (event: FormEvent) => {
    event.preventDefault();
    if (submittedRef.current) return;
    const clean = name.trim();
    if (!clean) {
      setError("Enter a list name.");
      return;
    }
    submittedRef.current = true;
    if (list) {
      dispatch({ type: "list/update", id: list.id, patch: { name: clean, icon, color } });
      notify("List updated", { tone: "success" });
    } else {
      dispatch({ type: "list/add", name: clean, emoji: "📋", icon, color });
      notify("List created", { tone: "success" });
    }
    close();
  };

  const remove = async () => {
    if (!list) return;
    const ok = await confirm({
      title: `Delete “${list.name}”?`,
      message:
        count > 0
          ? `${count} task${count === 1 ? "" : "s"} will move to your Inbox. This cannot be undone.`
          : "This list is empty. This cannot be undone.",
      confirmLabel: "Delete list",
      danger: true,
    });
    if (!ok) return;
    dispatch({ type: "list/delete", id: list.id });
    notify("List deleted — tasks moved to Inbox");
    close();
  };

  return (
    <Modal
      open
      onClose={close}
      closing={closing}
      title={list ? "Edit list" : "New list"}
      eyebrow={list ? "Organize" : "Make a home for it"}
      size="sm"
      headerAside={
        <button type="submit" form="list-form" className="text-btn modal-save">
          {list ? "Save" : "Create"}
        </button>
      }
      footer={
        <>
          {list && list.id !== INBOX_ID ? (
            <button type="button" className="btn btn-ghost btn-danger-ghost" onClick={remove}>
              <Icon name="trash" size={15} /> Delete
            </button>
          ) : (
            <span />
          )}
          <div className="foot-actions">
            <button type="button" className="btn btn-ghost" onClick={close}>
              Cancel
            </button>
            <button type="submit" form="list-form" className="btn btn-primary">
              {list ? "Save list" : "Create list"}
            </button>
          </div>
        </>
      }
    >
      <form id="list-form" className="list-form" onSubmit={submit}>
        <label className="field">
          <span className="field-label">Name</span>
          <input
            value={name}
            onChange={(event) => {
              setName(event.target.value);
              if (error) setError("");
            }}
            placeholder="e.g. Studio, Home, Reading"
            maxLength={48}
            data-autofocus
          />
        </label>
        {error ? (
          <p className="form-error" role="alert">
            {error}
          </p>
        ) : null}
        <div className="form-section">
          <p className="field-label">Icon</p>
          <div className="icon-grid">
            {LIST_ICONS.map((item) => (
              <button
                type="button"
                key={item}
                className={cx("icon-option", icon === item && "is-active")}
                onClick={() => setIcon(item)}
                aria-label={`Use ${item} icon`}
                aria-pressed={icon === item}
              >
                <Icon name={item} size={19} />
              </button>
            ))}
          </div>
        </div>
        <div className="form-section">
          <p className="field-label">Color</p>
          <div className="color-row">
            {LIST_COLORS.map((item) => (
              <button
                type="button"
                key={item}
                className={cx("color-swatch", color === item && "is-active")}
                style={{ background: item }}
                onClick={() => setColor(item)}
                aria-label="Use this color"
                aria-pressed={color === item}
              >
                <Icon name="check" size={14} />
              </button>
            ))}
          </div>
        </div>
        <div className="list-preview">
          <span className="list-emoji" style={{ background: `${color}1a`, color }}>
            <Icon name={icon} size={19} />
          </span>
          <div>
            <strong>{name.trim() || "Your list"}</strong>
            <span>{list ? `${count} task${count === 1 ? "" : "s"}` : "A fresh list"}</span>
          </div>
        </div>
      </form>
    </Modal>
  );
}
