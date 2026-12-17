import type { SVGProps } from "react";

const paths: Record<string, React.ReactNode> = {
  inbox: (
    <>
      <path d="M4 13.5 6.2 5a2 2 0 0 1 2-1.5h7.6a2 2 0 0 1 2 1.5L20 13.5V18a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2v-4.5Z" />
      <path d="M4 13.5h4l1.2 2h5.6l1.2-2h4" />
    </>
  ),
  sun: (
    <>
      <circle cx="12" cy="12" r="4" />
      <path d="M12 2.5v2M12 19.5v2M2.5 12h2M19.5 12h2M5.3 5.3l1.4 1.4M17.3 17.3l1.4 1.4M18.7 5.3l-1.4 1.4M6.7 17.3l-1.4 1.4" />
    </>
  ),
  calendar: (
    <>
      <rect x="3.5" y="5" width="17" height="15.5" rx="3" />
      <path d="M3.5 10h17M8 3v4M16 3v4" />
    </>
  ),
  calendarDays: (
    <>
      <rect x="3.5" y="5" width="17" height="15.5" rx="3" />
      <path d="M3.5 10h17M8 3v4M16 3v4M7.5 13.5h1M11.5 13.5h1M15.5 13.5h1M7.5 17h1M11.5 17h1" />
    </>
  ),
  leaf: (
    <>
      <path d="M20 4c0 9-4.5 13.5-11 13.5A5 5 0 0 1 4 12.5C4 7 9.5 4 20 4Z" />
      <path d="M4.5 20c2-4 4.5-6.5 8.5-9" />
    </>
  ),
  timer: (
    <>
      <circle cx="12" cy="13" r="8" />
      <path d="M12 9v4.5l3 1.5M9.5 2.5h5M12 2.5V5" />
    </>
  ),
  settings: (
    <>
      <circle cx="12" cy="12" r="3" />
      <path d="M19.4 15a1.7 1.7 0 0 0 .3 1.9l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.9-.3 1.7 1.7 0 0 0-1 1.6V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.6 1.7 1.7 0 0 0-1.9.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.9 1.7 1.7 0 0 0-1.6-1H3a2 2 0 1 1 0-4h.1A1.7 1.7 0 0 0 4.7 9a1.7 1.7 0 0 0-.3-1.9l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.9.3H9a1.7 1.7 0 0 0 1-1.6V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.6 1.7 1.7 0 0 0 1.9-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.9V9a1.7 1.7 0 0 0 1.6 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1Z" />
    </>
  ),
  plus: <path d="M12 5v14M5 12h14" />,
  check: <path d="m5 12.5 4.5 4.5L19 7.5" />,
  checkCircle: (
    <>
      <circle cx="12" cy="12" r="8.5" />
      <path d="m8 12.2 2.7 2.7 5.5-5.6" />
    </>
  ),
  search: (
    <>
      <circle cx="11" cy="11" r="6.5" />
      <path d="m16 16 4.5 4.5" />
    </>
  ),
  list: <path d="M8 6h12M8 12h12M8 18h12M4 6h.01M4 12h.01M4 18h.01" />,
  board: (
    <>
      <rect x="3.5" y="4.5" width="5" height="15" rx="1.6" />
      <rect x="9.5" y="4.5" width="5" height="10" rx="1.6" />
      <rect x="15.5" y="4.5" width="5" height="13" rx="1.6" />
    </>
  ),
  timeline: (
    <>
      <path d="M5 4v16" />
      <circle cx="5" cy="8" r="1.8" />
      <circle cx="5" cy="16" r="1.8" />
      <path d="M9.5 8H20M9.5 16H20" />
    </>
  ),
  grid: (
    <>
      <rect x="3.5" y="3.5" width="7" height="7" rx="2" />
      <rect x="13.5" y="3.5" width="7" height="7" rx="2" />
      <rect x="3.5" y="13.5" width="7" height="7" rx="2" />
      <rect x="13.5" y="13.5" width="7" height="7" rx="2" />
    </>
  ),
  chevronDown: <path d="m6 9 6 6 6-6" />,
  chevronLeft: <path d="m14.5 5-7 7 7 7" />,
  chevronRight: <path d="m9.5 5 7 7-7 7" />,
  close: <path d="M6 6l12 12M18 6 6 18" />,
  trash: (
    <>
      <path d="M4 7h16M9.5 7V4.8A1.3 1.3 0 0 1 10.8 3.5h2.4a1.3 1.3 0 0 1 1.3 1.3V7M6.5 7l.8 12a2 2 0 0 0 2 1.9h5.4a2 2 0 0 0 2-1.9l.8-12" />
      <path d="M10 11v6M14 11v6" />
    </>
  ),
  edit: (
    <>
      <path d="M4 20h4l10.5-10.5a2.8 2.8 0 0 0-4-4L4 16v4Z" />
      <path d="m13.5 5.5 4 4" />
    </>
  ),
  more: (
    <>
      <circle cx="5" cy="12" r="1.4" fill="currentColor" />
      <circle cx="12" cy="12" r="1.4" fill="currentColor" />
      <circle cx="19" cy="12" r="1.4" fill="currentColor" />
    </>
  ),
  flag: (
    <>
      <path d="M6 21V4" />
      <path d="M6 4.5h9.5l-1.5 4 1.5 4H6" />
    </>
  ),
  bell: (
    <>
      <path d="M6 9a6 6 0 0 1 12 0c0 4 1.5 5.5 1.5 5.5h-15S6 13 6 9Z" />
      <path d="M10 18a2 2 0 0 0 4 0" />
    </>
  ),
  clock: (
    <>
      <circle cx="12" cy="12" r="8.5" />
      <path d="M12 7.5V12l3 2" />
    </>
  ),
  repeat: (
    <>
      <path d="M4 10V8a3 3 0 0 1 3-3h10" />
      <path d="m14 2 3 3-3 3" />
      <path d="M20 14v2a3 3 0 0 1-3 3H7" />
      <path d="m10 22-3-3 3-3" />
    </>
  ),
  tag: (
    <>
      <path d="M11 3.5H5.5A2 2 0 0 0 3.5 5.5V11a2 2 0 0 0 .6 1.4l8 8a2 2 0 0 0 2.8 0l6-6a2 2 0 0 0 0-2.8l-8-8A2 2 0 0 0 11 3.5Z" />
      <circle cx="8" cy="8" r="1.4" />
    </>
  ),
  moon: <path d="M20 14.5A8.5 8.5 0 0 1 9.5 4 8.5 8.5 0 1 0 20 14.5Z" />,
  play: <path d="M8 5.5v13l10-6.5-10-6.5Z" />,
  pause: <path d="M8.5 5v14M15.5 5v14" />,
  reset: (
    <>
      <path d="M4 5v5h5" />
      <path d="M4.5 13a7.5 7.5 0 1 0 2-5" />
    </>
  ),
  skip: (
    <>
      <path d="M5 5.5v13l9-6.5-9-6.5Z" />
      <path d="M18.5 5v14" />
    </>
  ),
  menu: <path d="M4 7h16M4 12h16M4 17h16" />,
  sparkle: (
    <>
      <path d="M12 3.5 13.8 9l5.7 1.8-5.7 1.8L12 18.2l-1.8-5.6L4.5 10.8 10.2 9 12 3.5Z" />
      <path d="M18.5 16.5 19 18l1.5.5-1.5.5-.5 1.5-.5-1.5-1.5-.5 1.5-.5.5-1.5Z" />
    </>
  ),
  arrowRight: <path d="M4 12h15m-5-5 5 5-5 5" />,
  arrowUpRight: <path d="M7 17 17 7M8 7h9v9" />,
  external: <path d="M7 17 17 7M8 7h9v9" />,
  copy: (
    <>
      <rect x="8.5" y="8.5" width="11" height="11" rx="2" />
      <path d="M15.5 8.5v-2a2 2 0 0 0-2-2h-7a2 2 0 0 0-2 2v7a2 2 0 0 0 2 2h2" />
    </>
  ),
  download: (
    <>
      <path d="M12 3.5v11" />
      <path d="m7.5 10 4.5 4.5 4.5-4.5" />
      <path d="M4 15.5v2A2.5 2.5 0 0 0 6.5 20h11a2.5 2.5 0 0 0 2.5-2.5v-2" />
    </>
  ),
  upload: (
    <>
      <path d="M12 15V4" />
      <path d="m7.5 8 4.5-4.5L16.5 8" />
      <path d="M4 15.5v2A2.5 2.5 0 0 0 6.5 20h11a2.5 2.5 0 0 0 2.5-2.5v-2" />
    </>
  ),
  folder: (
    <path d="M3.5 7.5A2.5 2.5 0 0 1 6 5h3.2a2 2 0 0 1 1.5.7l1.1 1.3H18a2.5 2.5 0 0 1 2.5 2.5v7A2.5 2.5 0 0 1 18 19H6a2.5 2.5 0 0 1-2.5-2.5v-9Z" />
  ),
  target: (
    <>
      <circle cx="12" cy="12" r="8.5" />
      <circle cx="12" cy="12" r="4.5" />
      <circle cx="12" cy="12" r="1" fill="currentColor" />
    </>
  ),
  trend: <path d="M3.5 17 9 11.5l3.5 3.5 7-7M14 8h6v6" />,
  refresh: (
    <>
      <path d="M20 5v5h-5" />
      <path d="M19.5 13a7.5 7.5 0 1 1-2-5" />
    </>
  ),
  info: (
    <>
      <circle cx="12" cy="12" r="8.5" />
      <path d="M12 11v5M12 7.8h.01" />
    </>
  ),
  quote: <path d="M9 7H5.5A1.5 1.5 0 0 0 4 8.5V12h4L6.5 17M19 7h-3.5A1.5 1.5 0 0 0 14 8.5V12h4l-1.5 5" />,
  sliders: (
    <>
      <path d="M4 7h9M17 7h3M4 17h3M11 17h9" />
      <circle cx="15" cy="7" r="2.2" />
      <circle cx="9" cy="17" r="2.2" />
    </>
  ),
  home: (
    <>
      <path d="m4 10.5 8-6.5 8 6.5V19a1.5 1.5 0 0 1-1.5 1.5h-13A1.5 1.5 0 0 1 4 19v-8.5Z" />
      <path d="M9.5 20.5V13h5v7.5" />
    </>
  ),
  briefcase: (
    <>
      <rect x="3.5" y="7.5" width="17" height="12" rx="2.5" />
      <path d="M9 7.5V5.5a2 2 0 0 1 2-2h2a2 2 0 0 1 2 2v2M3.5 12.5h17" />
    </>
  ),
  book: (
    <>
      <path d="M4 5.5A2.5 2.5 0 0 1 6.5 3H20v16H6.5A2.5 2.5 0 0 0 4 21V5.5Z" />
      <path d="M4 18.5A2.5 2.5 0 0 1 6.5 16H20M8 7h8M8 10.5h6" />
    </>
  ),
  cart: (
    <>
      <circle cx="9" cy="19" r="1.4" />
      <circle cx="17" cy="19" r="1.4" />
      <path d="M3 4h2l2.5 10.5a2 2 0 0 0 2 1.5h7.8a2 2 0 0 0 2-1.6L21 8H6" />
    </>
  ),
  palette: (
    <>
      <path d="M12 3.5a8.5 8.5 0 1 0 0 17h1.2a1.8 1.8 0 0 0 0-3.6h-.7a1.7 1.7 0 0 1 0-3.4H17a3.5 3.5 0 0 0 3.5-3.5c0-3.6-3.8-6.5-8.5-6.5Z" />
      <circle cx="8" cy="9" r="1" fill="currentColor" stroke="none" />
      <circle cx="11" cy="6.5" r="1" fill="currentColor" stroke="none" />
      <circle cx="15" cy="7" r="1" fill="currentColor" stroke="none" />
      <circle cx="6.5" cy="13" r="1" fill="currentColor" stroke="none" />
    </>
  ),
  plane: (
    <>
      <path d="M21 3.5 3.5 10.5l6.5 2.5L12 20l3.5-5.5L21 3.5Z" />
      <path d="m10 13 4-4" />
    </>
  ),
  puzzle: (
    <path d="M9.5 3.5H14v2a2 2 0 1 0 4 0v-2h2.5V8a2 2 0 1 0 0 4v4.5H16v-1a2 2 0 1 0-4 0v1H7.5V12a2 2 0 1 0 0-4V3.5H9.5Z" />
  ),
  bulb: (
    <>
      <path d="M8.5 14.5a6 6 0 1 1 7 0c-.8.7-1 1.4-1 2.5h-5c0-1.1-.2-1.8-1-2.5Z" />
      <path d="M9.5 17.5h5M10 21h4" />
    </>
  ),
  headphones: (
    <>
      <path d="M4 14v-2a8 8 0 0 1 16 0v2" />
      <rect x="3.5" y="13.5" width="4" height="5.5" rx="1.6" />
      <rect x="16.5" y="13.5" width="4" height="5.5" rx="1.6" />
    </>
  ),
  droplet: <path d="M12 3.5c3 3.6 5.5 6.3 5.5 9.5a5.5 5.5 0 0 1-11 0c0-3.2 2.5-5.9 5.5-9.5Z" />,
  run: (
    <>
      <circle cx="15" cy="5" r="2" />
      <path d="m13 8-2.5 4 3 2 1 5M10.5 12 7 13.5M13.5 10l4 1.5M8 21l2-5" />
    </>
  ),
  lotus: (
    <>
      <circle cx="12" cy="4" r="1.5" />
      <path d="M12 9c-2 2-2 5 0 7 2-2 2-5 0-7ZM6.5 12c.5 4 2.5 6 5.5 7-3 .8-5.5-.8-6.5-3.5-.4-1.2.1-2.5 1-3.5ZM17.5 12c-.5 4-2.5 6-5.5 7 3 .8 5.5-.8 6.5-3.5.4-1.2-.1-2.5-1-3.5Z" />
      <path d="M5 20c2.2 1.4 4.6 2 7 2s4.8-.6 7-2" />
    </>
  ),
  dumbbell: <path d="M4 9v6M7 7v10M17 7v10M20 9v6M7 12h10" />,
  guitar: (
    <>
      <path d="m14.5 3.5 6 6M13 5l2-2 4 4-2 2" />
      <path d="M12.5 8.5c-2-1-4 .5-4.5 2.5-.5 2-2 3-3.5 3.5-2.5 1-3 4-1.5 5.5s4.5 1 5.5-1.5c.5-1.5 1.5-3 3.5-3.5 2-.5 3.5-2.5 2.5-4.5l-2-2Z" />
      <circle cx="10.5" cy="15.5" r="1.2" />
    </>
  ),
  brain: (
    <>
      <path d="M9.5 4.5A3 3 0 0 0 4 7a3 3 0 0 0-1 5.5A3 3 0 0 0 5 17a3 3 0 0 0 4.5 2.5V4.5Z" />
      <path d="M14.5 4.5A3 3 0 0 1 20 7a3 3 0 0 1 1 5.5A3 3 0 0 1 19 17a3 3 0 0 1-4.5 2.5V4.5Z" />
      <path d="M12 4v16M7 8.5c1.5.3 2.5 1.2 2.5 2.5M17 8.5c-1.5.3-2.5 1.2-2.5 2.5M7 15c1.5-.3 2.5-1.2 2.5-2.5M17 15c-1.5-.3-2.5-1.2-2.5-2.5" />
    </>
  ),
  salad: (
    <>
      <path d="M4 12h16a8 8 0 0 1-16 0Z" />
      <path d="M8 12c-1-3 1-6 4-6s5 3 4 6M3 20h18M7 16.5l-1 2M12 17v2M17 16.5l1 2" />
    </>
  ),
  pen: (
    <>
      <path d="M4 20h4L19 9a2.8 2.8 0 0 0-4-4L4 16v4Z" />
      <path d="m13.5 6.5 4 4" />
    </>
  ),
  sprout: (
    <>
      <path d="M12 20v-8" />
      <path d="M12 12C8 12 5 9 5 5c4 0 7 3 7 7Z" />
      <path d="M12 14c0-4 3-7 7-7 0 4-3 7-7 7Z" />
    </>
  ),
  link: (
    <>
      <path d="M10 13a4.5 4.5 0 0 0 6.4 0l2.1-2.1a4.5 4.5 0 1 0-6.4-6.4L11 5.6" />
      <path d="M14 11a4.5 4.5 0 0 0-6.4 0l-2.1 2.1a4.5 4.5 0 1 0 6.4 6.4L13 18.4" />
    </>
  ),
  globe: (
    <>
      <circle cx="12" cy="12" r="8.5" />
      <path d="M3.5 12h17M12 3.5c2.2 2.3 3.4 5.2 3.4 8.5S14.2 18.2 12 20.5c-2.2-2.3-3.4-5.2-3.4-8.5S9.8 5.8 12 3.5Z" />
    </>
  ),
  shield: (
    <>
      <path d="M12 3.5 19 6v5.5c0 4.2-2.8 7.5-7 9-4.2-1.5-7-4.8-7-9V6l7-2.5Z" />
      <path d="m9 12 2 2 4-4" />
    </>
  ),
  star: (
    <path d="m12 3.6 2.6 5.3 5.9.9-4.3 4.2 1 5.9-5.2-2.8-5.2 2.8 1-5.9-4.3-4.2 5.9-.9L12 3.6Z" />
  ),
  heart: (
    <path d="M12 20.2S4 15.4 4 9.4A4.4 4.4 0 0 1 12 6.9a4.4 4.4 0 0 1 8 2.5c0 6-8 10.8-8 10.8Z" />
  ),
  sunrise: (
    <>
      <path d="M5 18h14M8 14a4 4 0 0 1 8 0M12 3v3M5.6 8.6l1.5 1.5M18.4 8.6l-1.5 1.5M2.5 14H4M20 14h1.5" />
    </>
  ),
  bolt: <path d="M13 2.8 5 13.5h5.5L10 21.2l8-10.7h-5.5L13 2.8Z" />,
  tree: (
    <>
      <path d="m12 3.5 4.5 6.5h-2.8l3.8 5.5h-4V20h-3v-4.5h-4l3.8-5.5H7.5L12 3.5Z" />
    </>
  ),
  flame: (
    <path d="M12 21c3.6 0 6.2-2.3 6.2-5.7 0-2.8-1.8-4.7-3.5-6.2-.6 1.5-1.5 2.4-2.7 3.1.2-2.8-.8-5.5-3-7.2-.3 3.2-3.2 5.8-3.2 10.2C5.8 18.7 8.4 21 12 21Z" />
  ),
  lock: (
    <>
      <rect x="5" y="10.5" width="14" height="9.5" rx="2.5" />
      <path d="M8 10.5V8a4 4 0 0 1 8 0v2.5M12 14.5v2" />
    </>
  ),
  crown: (
    <path d="m3.5 8 4.7 3.5L12 5l3.8 6.5L20.5 8l-1.8 10H5.3L3.5 8Z" />
  ),
  chart: (
    <>
      <path d="M4 20V10M10 20V4M16 20v-7M22 20H2" />
    </>
  ),
};

interface IconProps extends SVGProps<SVGSVGElement> {
  name: keyof typeof paths | string;
  size?: number;
}

export function Icon({ name, size = 20, ...rest }: IconProps) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={1.75}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      focusable="false"
      {...rest}
    >
      {paths[name] ?? paths.info}
    </svg>
  );
}
