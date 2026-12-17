import type { SVGProps } from "react";

interface MoodFaceProps extends Omit<SVGProps<SVGSVGElement>, "children"> {
  /** 1 = rough ... 5 = great. */
  level: number;
  size?: number;
}

/** A simple line-art face that matches Tempo's icon set. */
export function MoodFace({ level, size = 24, ...rest }: MoodFaceProps) {
  const rounded = Math.max(1, Math.min(5, Math.round(level)));
  const mouth =
    rounded <= 1
      ? "M8 16.5c1.5-2.1 6.5-2.1 8 0"
      : rounded === 2
        ? "M8.4 16c1.4-1.3 5.8-1.3 7.2 0"
        : rounded === 3
          ? "M8.6 15.4h6.8"
          : rounded === 4
            ? "M8.4 14c1.5 2.2 5.7 2.2 7.2 0"
            : "M7.7 13.4c1.8 4.2 6.8 4.2 8.6 0";
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={1.7}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      focusable="false"
      {...rest}
    >
      <circle cx="12" cy="12" r="9" />
      <circle cx="9" cy="9.8" r="1.05" fill="currentColor" stroke="none" />
      <circle cx="15" cy="9.8" r="1.05" fill="currentColor" stroke="none" />
      <path d={mouth} />
    </svg>
  );
}
