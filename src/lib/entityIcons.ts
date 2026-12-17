import type { Habit, TaskList } from "../types";
import { HABIT_ICONS, LIST_ICONS } from "../types";

const LEGACY_LIST_ICONS: Record<string, string> = {
  "📥": "inbox",
  "🏠": "home",
  "💼": "briefcase",
  "🎯": "target",
  "📚": "book",
  "🛒": "cart",
  "🌿": "leaf",
  "🎨": "palette",
  "✈️": "plane",
  "🧩": "puzzle",
  "💡": "bulb",
  "🎧": "headphones",
  "📋": "list",
};

const LEGACY_HABIT_ICONS: Record<string, string> = {
  "🌱": "sprout",
  "💧": "droplet",
  "📖": "book",
  "📚": "book",
  "🏃": "run",
  "🧘": "lotus",
  "☀️": "sun",
  "🌙": "moon",
  "💪": "dumbbell",
  "🎸": "guitar",
  "🧠": "brain",
  "🥗": "salad",
  "✍️": "pen",
};

export const HABIT_ICON_EMOJI: Record<string, string> = {
  sprout: "🌱",
  droplet: "💧",
  book: "📚",
  run: "🏃",
  lotus: "🧘",
  sun: "☀️",
  moon: "🌙",
  dumbbell: "💪",
  guitar: "🎸",
  brain: "🧠",
  salad: "🥗",
  pen: "✍️",
};

const LIST_ICON_SET = new Set(LIST_ICONS);
const HABIT_ICON_SET = new Set(HABIT_ICONS);

export function habitEmoji(habit: Pick<Habit, "emoji" | "icon">): string {
  const icon = habitIconName(habit);
  return HABIT_ICON_EMOJI[icon] ?? (habit.emoji || "🌱");
}

export function emojiForHabitIcon(icon: string): string {
  return HABIT_ICON_EMOJI[icon] ?? "🌱";
}

export function listIconName(list: Pick<TaskList, "emoji" | "icon">): string {
  if (list.icon && LIST_ICON_SET.has(list.icon)) return list.icon;
  return LEGACY_LIST_ICONS[list.emoji] ?? "list";
}

export function habitIconName(habit: Pick<Habit, "emoji" | "icon">): string {
  if (habit.icon && HABIT_ICON_SET.has(habit.icon)) return habit.icon;
  return LEGACY_HABIT_ICONS[habit.emoji] ?? "sprout";
}

export function normalizeListIcon(emoji: string, icon?: string): string {
  return listIconName({ emoji, icon });
}

export function normalizeHabitIcon(emoji: string, icon?: string): string {
  return habitIconName({ emoji, icon });
}

export function listIconForEmoji(emoji: string): string {
  return LEGACY_LIST_ICONS[emoji] ?? "list";
}

export function habitIconForEmoji(emoji: string): string {
  return LEGACY_HABIT_ICONS[emoji] ?? "sprout";
}
