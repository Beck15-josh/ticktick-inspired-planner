import { createContext, useContext, useEffect, useMemo, useReducer, type ReactNode } from "react";
import type { AppState } from "../types";
import { repository } from "../data/repository";
import { appReducer, loadInitialState, type AppAction } from "./reducer";

interface AppContextValue {
  state: AppState;
  dispatch: React.Dispatch<AppAction>;
}

const AppContext = createContext<AppContextValue | null>(null);

function resolveTheme(theme: AppState["settings"]["theme"]): "light" | "dark" {
  if (theme === "system") {
    return window.matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light";
  }
  return theme;
}

export function AppProvider({ children }: { children: ReactNode }) {
  const [state, dispatch] = useReducer(appReducer, undefined, loadInitialState);

  // Persist the whole document to LocalStorage after a short idle moment.
  useEffect(() => {
    const timer = window.setTimeout(() => repository.save(state), 180);
    return () => window.clearTimeout(timer);
  }, [state]);

  // Theme + accent are plain data attributes, so CSS does the rest.
  useEffect(() => {
    const root = document.documentElement;
    const apply = () => {
      root.dataset.theme = resolveTheme(state.settings.theme);
    };
    apply();
    root.dataset.accent = state.settings.accent;

    const media = window.matchMedia("(prefers-color-scheme: dark)");
    media.addEventListener("change", apply);
    return () => media.removeEventListener("change", apply);
  }, [state.settings.theme, state.settings.accent]);

  // Keep Safari's toolbar and standalone status bar in sync with the theme.
  useEffect(() => {
    const dark = resolveTheme(state.settings.theme) === "dark";
    const metas = document.querySelectorAll('meta[name="theme-color"]');
    metas.forEach((meta) => {
      meta.setAttribute("content", dark ? "#0f1311" : "#f4f2ec");
    });
    document
      .querySelector('meta[name="apple-mobile-web-app-status-bar-style"]')
      ?.setAttribute("content", dark ? "black-translucent" : "default");
  }, [state.settings.theme]);

  // Drop deleted lists' selections and keep the Inbox in place.
  const value = useMemo(() => ({ state, dispatch }), [state]);

  return <AppContext.Provider value={value}>{children}</AppContext.Provider>;
}

export function useApp(): AppContextValue {
  const context = useContext(AppContext);
  if (!context) throw new Error("useApp must be used inside AppProvider");
  return context;
}
