import { useState, type FormEvent } from "react";
import type { TaskList } from "../types";
import { LIST_COLORS, LIST_EMOJI } from "../types";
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
  const [emoji, setEmoji] = useState(list?.emoji ?? "📋");
  const [color, setColor] = useState(list?.color ?? LIST_COLORS[state.lists.length % LIST_COLORS.length]);
  const [error, setError] = useState("");
  const count = list ? state.tasks.filter((task) => task.listId === list.id).length : 0;

  const submit = (event: FormEvent) => {
    event.preventDefault();
    const clean = name.trim();
    if (!clean) {
      setError("Name your list first.");
      return;
    }
    if (list) {
      dispatch({ type: "list/update", id: list.id, patch: { name: clean, emoji, color } });
      notify("List updated", { tone: "success" });
    } else {
      dispatch({ type: "list/add", name: clean, emoji, color });
      notify("List created", { tone: "success" });
    }
    onClose();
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
    onClose();
  };

  return (
    <Modal
      open
      onClose={onClose}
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
            <button type="button" className="btn btn-ghost" onClick={onClose}>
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
          <div className="emoji-grid">
            {LIST_EMOJI.map((item) => (
              <button
                type="button"
                key={item}
                className={cx("emoji-option", emoji === item && "is-active")}
                onClick={() => setEmoji(item)}
                aria-label={`Use ${item}`}
                aria-pressed={emoji === item}
              >
                {item}
              </button>
            ))}
          </div>
        </div>
        <div className="form-section">
          <p className="field-label">Colour</p>
          <div className="color-row">
            {LIST_COLORS.map((item) => (
              <button
                type="button"
                key={item}
                className={cx("color-swatch", color === item && "is-active")}
                style={{ background: item }}
                onClick={() => setColor(item)}
                aria-label={`Use colour ${item}`}
                aria-pressed={color === item}
              >
                <Icon name="check" size={14} />
              </button>
            ))}
          </div>
        </div>
        <div className="list-preview">
          <span className="list-emoji" style={{ background: `${color}1a` }}>
            {emoji}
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
