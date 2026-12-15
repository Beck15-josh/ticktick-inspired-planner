import {
  createContext,
  useContext,
  useEffect,
  useMemo,
  useReducer,
  useRef,
  type Dispatch,
  type ReactNode,
} from "react";
import type { AppState } from "../types";
import { repository } from "../data/repository";
import { appReducer, loadInitialState, type AppAction } from "./reducer";
import { applyAccent } from "../lib/accent";

interface AppContextValue {
  state: AppState;
  dispatch: React.Dispatch<AppAction>;
}

const AppContext = createContext<AppContextValue | null>(null);
/** A stable dispatch. Rows subscribe to this, not to the whole state, so one
 *  task change does not re-render every other row. */
const AppDispatchContext = createContext<Dispatch<AppAction> | null>(null);

function resolveTheme(theme: AppState["settings"]["theme"]): "light" | "dark" {
  if (theme === "system") {
    return window.matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light";
  }
  return theme;
}

export function AppProvider({ children }: { children: ReactNode }) {
  const [state, dispatch] = useReducer(appReducer, undefined, loadInitialState);
  const latestState = useRef(state);
  const savePending = useRef(false);

  // Persist the whole document to LocalStorage after a short idle moment.
  useEffect(() => {
    latestState.current = state;
    savePending.current = true;
    const timer = window.setTimeout(() => {
      repository.save(state);
      savePending.current = false;
    }, 180);
    return () => window.clearTimeout(timer);
  }, [state]);

  // Flush only an unsaved edit before the page is hidden or closed. On iPhone
  // a tab can be suspended without another timer tick, so waiting is not
  // enough. An idle tab must not overwrite a newer save from another tab.
  useEffect(() => {
    const flush = () => {
      if (!savePending.current) return;
      repository.save(latestState.current);
      savePending.current = false;
    };
    const onVisibility = () => {
      if (document.visibilityState === "hidden") flush();
    };
    window.addEventListener("pagehide", flush);
    document.addEventListener("visibilitychange", onVisibility);
    return () => {
      window.removeEventListener("pagehide", flush);
      document.removeEventListener("visibilitychange", onVisibility);
    };
  }, []);

  // Theme + accent are plain data attributes, so CSS does the rest.
  useEffect(() => {
    const root = document.documentElement;
    const apply = () => {
      const resolved = resolveTheme(state.settings.theme);
      root.dataset.theme = resolved;
      applyAccent(root, state.settings.accent, resolved);

      // Keep Safari's toolbar and standalone status bar in sync, including system changes.
      document.querySelectorAll('meta[name="theme-color"]').forEach((meta) => {
        meta.setAttribute("content", resolved === "dark" ? "#0c0d0f" : "#f4f5f7");
      });
      document
        .querySelector('meta[name="apple-mobile-web-app-status-bar-style"]')
        ?.setAttribute("content", resolved === "dark" ? "black-translucent" : "default");
    };
    apply();

    const media = window.matchMedia("(prefers-color-scheme: dark)");
    media.addEventListener("change", apply);
    return () => media.removeEventListener("change", apply);
  }, [state.settings.theme, state.settings.accent]);

  // Drop deleted lists' selections and keep the Inbox in place.
  const value = useMemo(() => ({ state, dispatch }), [state]);

  return (
    <AppContext.Provider value={value}>
      <AppDispatchContext.Provider value={dispatch}>{children}</AppDispatchContext.Provider>
    </AppContext.Provider>
  );
}

export function useApp(): AppContextValue {
  const context = useContext(AppContext);
  if (!context) throw new Error("useApp must be used inside AppProvider");
  return context;
}

export function useAppDispatch(): Dispatch<AppAction> {
  const context = useContext(AppDispatchContext);
  if (!context) throw new Error("useAppDispatch must be used inside AppProvider");
  return context;
}
