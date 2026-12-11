import { createContext, useCallback, useContext, useMemo, useRef, useState, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { Icon } from "./Icon";

interface ToastOptions {
  actionLabel?: string;
  onAction?: () => void;
  tone?: "default" | "success";
}

interface ToastItem {
  id: number;
  message: string;
  options: ToastOptions;
}

interface ToastContextValue {
  notify: (message: string, options?: ToastOptions) => void;
}

const ToastContext = createContext<ToastContextValue | null>(null);

export function ToastProvider({ children }: { children: ReactNode }) {
  const [items, setItems] = useState<ToastItem[]>([]);
  const counter = useRef(0);

  const dismiss = useCallback((id: number) => {
    setItems((current) => current.filter((item) => item.id !== id));
  }, []);

  const notify = useCallback(
    (message: string, options: ToastOptions = {}) => {
      counter.current += 1;
      const id = counter.current;
      setItems((current) => [...current.slice(-2), { id, message, options }]);
      window.setTimeout(() => dismiss(id), options.actionLabel ? 5200 : 3000);
    },
    [dismiss],
  );

  const value = useMemo(() => ({ notify }), [notify]);

  return (
    <ToastContext.Provider value={value}>
      {children}
      {createPortal(
        <div className="toast-stack" aria-live="polite" aria-atomic="false">
          {items.map((item) => (
            <div className={`toast ${item.options.tone === "success" ? "is-success" : ""}`} key={item.id}>
              <span className="toast-icon">
                <Icon name={item.options.tone === "success" ? "check" : "info"} size={15} />
              </span>
              <p>{item.message}</p>
              {item.options.actionLabel ? (
                <button
                  type="button"
                  className="toast-action"
                  onClick={() => {
                    item.options.onAction?.();
                    dismiss(item.id);
                  }}
                >
                  {item.options.actionLabel}
                </button>
              ) : null}
              <button type="button" className="toast-close" onClick={() => dismiss(item.id)} aria-label="Dismiss">
                <Icon name="close" size={14} />
              </button>
            </div>
          ))}
        </div>,
        document.body,
      )}
    </ToastContext.Provider>
  );
}

export function useToast(): ToastContextValue {
  const context = useContext(ToastContext);
  if (!context) throw new Error("useToast must be used inside ToastProvider");
  return context;
}
