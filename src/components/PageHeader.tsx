import type { ReactNode } from "react";
import { cx } from "../lib/utils";

interface PageHeaderProps {
  eyebrow?: ReactNode;
  title: ReactNode;
  subtitle?: string;
  actions?: ReactNode;
  aside?: ReactNode;
  className?: string;
}

export function PageHeader({ eyebrow, title, subtitle, actions, aside, className }: PageHeaderProps) {
  return (
    <header className={cx("page-head", className)}>
      <div className="page-head-main">
        {eyebrow ? <p className="page-eyebrow">{eyebrow}</p> : null}
        <h1>{title}</h1>
        {subtitle ? <p className="page-sub">{subtitle}</p> : null}
      </div>
      {aside ? <div className="page-head-aside">{aside}</div> : null}
      {actions ? <div className="page-actions">{actions}</div> : null}
    </header>
  );
}
