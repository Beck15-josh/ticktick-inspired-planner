import { ACCENT_PRESETS } from "../types";

export const LEGACY_ACCENTS: Record<string, string> = {
  indigo: "tickblue",
  clay: "orange",
  plum: "purple",
};

const HEX_PATTERN = /^#(?:[0-9a-f]{3}|[0-9a-f]{6})$/i;

export function isHexColor(value: unknown): value is string {
  return typeof value === "string" && HEX_PATTERN.test(value);
}

export function normalizeAccent(value: unknown): string {
  if (typeof value !== "string") return "forest";
  const legacy = LEGACY_ACCENTS[value];
  if (legacy) return legacy;
  if (isHexColor(value)) return normalizeHex(value);
  if (ACCENT_PRESETS.some((preset) => preset.id === value)) return value;
  return "forest";
}

export function normalizeHex(value: string): string {
  const clean = value.trim().toLowerCase();
  if (/^#[0-9a-f]{3}$/.test(clean)) {
    return `#${clean[1]}${clean[1]}${clean[2]}${clean[2]}${clean[3]}${clean[3]}`;
  }
  return clean;
}

function channel(value: number): number {
  return Math.max(0, Math.min(255, Math.round(value)));
}

function hexToRgb(hex: string): [number, number, number] {
  const value = normalizeHex(hex).slice(1);
  return [
    parseInt(value.slice(0, 2), 16),
    parseInt(value.slice(2, 4), 16),
    parseInt(value.slice(4, 6), 16),
  ];
}

function rgbToHex(red: number, green: number, blue: number): string {
  return `#${[red, green, blue].map((value) => channel(value).toString(16).padStart(2, "0")).join("")}`;
}

function mix(from: string, to: string, weight: number): string {
  const [r1, g1, b1] = hexToRgb(from);
  const [r2, g2, b2] = hexToRgb(to);
  const amount = Math.max(0, Math.min(1, weight));
  return rgbToHex(r1 + (r2 - r1) * amount, g1 + (g2 - g1) * amount, b1 + (b2 - b1) * amount);
}

function luminance(hex: string): number {
  const [red, green, blue] = hexToRgb(hex).map((value) => {
    const normalized = value / 255;
    return normalized <= 0.03928 ? normalized / 12.92 : ((normalized + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * red + 0.7152 * green + 0.0722 * blue;
}

/** Values used by the custom color picker. Presets are defined in tokens.css. */
export function customAccentTokens(hex: string, theme: "light" | "dark") {
  const base = normalizeHex(hex);
  const dark = theme === "dark";
  const surface = dark ? "#17181c" : "#ffffff";
  let accent = base;

  // Keep the accent readable as text: dark enough on white, light enough on black.
  if (!dark) {
    for (let step = 0; step < 30 && luminance(accent) > 0.17; step += 1) {
      accent = mix(accent, "#000000", 0.1);
    }
  } else {
    for (let step = 0; step < 24 && luminance(accent) < 0.28; step += 1) {
      accent = mix(accent, "#ffffff", 0.12);
    }
  }

  const strong = dark ? mix(accent, "#ffffff", 0.2) : mix(accent, "#000000", 0.16);
  const soft = mix(accent, surface, dark ? 0.84 : 0.92);
  const tint = `rgba(${hexToRgb(accent).join(", ")}, ${dark ? 0.16 : 0.1})`;
  const ink = dark ? "#0a0c0e" : "#ffffff";
  return { accent, strong, soft, tint, ink };
}

const CUSTOM_PROPERTIES = [
  "--accent",
  "--accent-strong",
  "--accent-soft",
  "--accent-tint",
  "--accent-ink",
];

export function applyAccent(
  root: HTMLElement,
  accent: string,
  theme: "light" | "dark",
): void {
  if (isHexColor(accent)) {
    const tokens = customAccentTokens(accent, theme);
    root.dataset.accent = "custom";
    root.style.setProperty("--accent", tokens.accent);
    root.style.setProperty("--accent-strong", tokens.strong);
    root.style.setProperty("--accent-soft", tokens.soft);
    root.style.setProperty("--accent-tint", tokens.tint);
    root.style.setProperty("--accent-ink", tokens.ink);
    return;
  }
  CUSTOM_PROPERTIES.forEach((property) => root.style.removeProperty(property));
  root.dataset.accent = accent;
}
