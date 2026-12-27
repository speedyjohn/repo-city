import { Color } from "three";
import { text } from "./i18n";
import { exists, type City, type CityState } from "./model";

export type ColorMode = "language" | "author" | "age" | "heat";

export interface Painting {
  colors: Color[];
  legend: { color: string; label: string }[];
}

const GROUPS = ["#4f9dff", "#ff8a4c", "#3fd0a4", "#f45d8c", "#c08bff", "#ffd45e", "#7fdcff", "#b4d957"];
const OTHER = "#8d95ab";
const REST = "Other";
const AGE = ["#fff0c2", "#f0a65a", "#a8566a", "#4a4f86"];
const HEAT = ["#5b6a94", "#8f7a8a", "#ff9a3d", "#ff3b30"];

const OLDEST_DAYS = 1460;
const AGE_LEGEND_DAYS = [0, 90, 365, OLDEST_DAYS];

export function paint(city: City, state: CityState, mode: ColorMode): Painting {
  switch (mode) {
    case "language":
      return paintGroups(
        state,
        city.files.map((file) => file.lang),
      );
    case "author":
      return paintGroups(
        state,
        city.files.map((file) => (file.authors.length ? city.authors[file.authors[0][0]] : "")),
      );
    case "age":
      return {
        colors: Array.from(state.idleDays, ageColor),
        legend: AGE_LEGEND_DAYS.map((days, i) => ({
          color: `#${ageColor(days).getHexString()}`,
          label: text.ages[i],
        })),
      };
    case "heat":
      return {
        colors: Array.from(state.heat, (heat) => mix(HEAT, heat ** 3)),
        legend: [HEAT[0], HEAT[2], HEAT[3]].map((color, i) => ({ color, label: text.heats[i] })),
      };
  }
}

/** A group keeps its colour through the whole history, otherwise it would jump during playback. */
function paintGroups(state: CityState, groups: string[]): Painting {
  const top = [...countBy(groups)]
    .filter(([name]) => name && name !== REST)
    .sort((a, b) => b[1] - a[1])
    .slice(0, GROUPS.length)
    .map(([name]) => name);
  const palette = new Map(top.map((name, i) => [name, GROUPS[i]]));
  const shown = countBy(
    groups.filter((_, i) => exists(state, i)).map((name) => (palette.has(name) ? name : REST)),
  );
  return {
    colors: groups.map((name) => new Color(palette.get(name) ?? OTHER)),
    legend: [...top, REST]
      .filter((name) => shown.has(name))
      .map((name) => ({
        color: palette.get(name) ?? OTHER,
        label: `${groupLabel(name)}: ${shown.get(name)}`,
      })),
  };
}

export const groupLabel = (name: string) =>
  name === REST ? text.rest : name === "Config" ? text.config : name;

function countBy(names: string[]): Map<string, number> {
  const counts = new Map<string, number>();
  for (const name of names) counts.set(name, (counts.get(name) ?? 0) + 1);
  return counts;
}

function ageColor(days: number): Color {
  return mix(AGE, Math.log2(1 + days / 15) / Math.log2(1 + OLDEST_DAYS / 15));
}

function mix(stops: string[], share: number): Color {
  const position = Math.min(1, Math.max(0, share)) * (stops.length - 1);
  const left = Math.min(stops.length - 2, Math.floor(position));
  return new Color(stops[left]).lerp(new Color(stops[left + 1]), position - left);
}
