import type { Habit, TaskList } from "../types";
import { habitIconName, listIconName } from "../lib/entityIcons";
import { Icon } from "./Icon";

export function ListIcon({ list, size = 18 }: { list: TaskList; size?: number }) {
  return <Icon name={listIconName(list)} size={size} />;
}

export function HabitIcon({ habit, size = 18 }: { habit: Habit; size?: number }) {
  return <Icon name={habitIconName(habit)} size={size} />;
}
