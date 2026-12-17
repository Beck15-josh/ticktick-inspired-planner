import { createContext, useCallback, useContext, useMemo, useState, type ReactNode } from "react";
import { useApp } from "../state/AppContext";
import { useToast } from "./Toast";
import { Modal } from "./Modal";
import { Icon } from "./Icon";
import { cx } from "../lib/utils";

interface PremiumContextValue {
  premium: boolean;
  openPaywall: () => void;
  unlockPremium: () => void;
}

const PremiumContext = createContext<PremiumContextValue | null>(null);

const FEATURES = [
  { icon: "sparkle", title: "Mood & energy tracker", copy: "Daily check-ins, a weekly mood chart and a personal optimizer." },
  { icon: "chart", title: "Advanced insights & analytics", copy: "Best time of day, consistency grid, focus time and mood links." },
  { icon: "palette", title: "Premium sceneries", copy: "Rose dawn, pine mist and starry night headers for Today." },
  { icon: "timer", title: "Flow Timer, fully unlocked", copy: "Focus sessions, breaks and a quiet log of where your time went." },
  { icon: "checkCircle", title: "Unlimited task history", copy: "Keep every finished task and every completion in your stats." },
];

export function PremiumProvider({ children }: { children: ReactNode }) {
  const { state, dispatch } = useApp();
  const { notify } = useToast();
  const [open, setOpen] = useState(false);
  const premium = state.settings.premium === true;

  const openPaywall = useCallback(() => setOpen(true), []);
  const unlockPremium = useCallback(() => {
    dispatch({ type: "settings/update", patch: { premium: true } });
    setOpen(false);
    notify("Done! Premium unlocked on this device", { tone: "success" });
  }, [dispatch, notify]);

  const value = useMemo(
    () => ({ premium, openPaywall, unlockPremium }),
    [premium, openPaywall, unlockPremium],
  );

  return (
    <PremiumContext.Provider value={value}>
      {children}
      <Modal
        open={open}
        onClose={() => setOpen(false)}
        title="Done! Premium"
        eyebrow="More insight, more calm"
        size="md"
        footer={
          <>
            <button type="button" className="btn btn-ghost" onClick={() => setOpen(false)}>
              Not now
            </button>
            <div className="foot-actions">
              {premium ? (
                <button type="button" className="btn btn-primary" onClick={() => setOpen(false)}>
                  Premium is active
                </button>
              ) : (
                <button type="button" className="btn btn-primary premium-unlock-btn" onClick={unlockPremium}>
                  <Icon name="sparkle" size={15} /> Unlock on this device
                </button>
              )}
            </div>
          </>
        }
      >
        <div className="premium-sheet">
          <div className="premium-hero">
            <span className="premium-hero-mark">
              <Icon name="crown" size={24} />
            </span>
            <div>
              <strong>{premium ? "Premium is active on this device." : "Unlock Advanced Insights & Analytics"}</strong>
              <p>
                {premium
                  ? "Your mood tracker, advanced stats and premium sceneries are ready."
                  : "Early adopter preview: $29 / year. This local build unlocks with one tap and takes no payment."}
              </p>
            </div>
          </div>

          <ul className="premium-feature-list">
            {FEATURES.map((feature) => (
              <li key={feature.title}>
                <span className="premium-feature-icon">
                  <Icon name={feature.icon} size={17} />
                </span>
                <span>
                  <strong>{feature.title}</strong>
                  <small>{feature.copy}</small>
                </span>
              </li>
            ))}
          </ul>

          <div className={cx("premium-note", premium && "is-active")}>
            <Icon name={premium ? "checkCircle" : "info"} size={15} />
            <span>
              {premium
                ? "Manage or turn off the preview in Settings → Done! Premium."
                : "No card is needed. Unlocking changes only this browser."}
            </span>
          </div>
        </div>
      </Modal>
    </PremiumContext.Provider>
  );
}

export function usePremium(): PremiumContextValue {
  const context = useContext(PremiumContext);
  if (!context) throw new Error("usePremium must be used inside PremiumProvider");
  return context;
}
