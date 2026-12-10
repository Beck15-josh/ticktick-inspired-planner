import type { ReactNode } from "react";
import { Icon } from "./Icon";
import { cx } from "../lib/utils";

interface StatCardProps {
  label: string;
  value: ReactNode;
  hint?: string;
  icon: string;
  tone?: "default" | "accent" | "danger" | "muted";
}

export function StatCard({ label, value, hint, icon, tone = "default" }: StatCardProps) {
  return (
    <div className={cx("stat-card", `tone-${tone}`)}>
      <span className="stat-icon">
        <Icon name={icon} size={16} />
      </span>
      <div className="stat-body">
        <p className="stat-label">{label}</p>
        <p className="stat-value">{value}</p>
        {hint ? <p className="stat-hint">{hint}</p> : null}
      </div>
    </div>
  );
}
