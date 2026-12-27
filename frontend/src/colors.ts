import { Color } from "three";
import { exists, type City, type CityState } from "./model";

export type ColorMode = "language" | "author" | "age" | "heat";

export interface Painting {
  colors: Color[];
  legend: { color: string; label: string }[];
}

const GROUPS = ["#4f9dff", "#ff8a4c", "#3fd0a4", "#f45d8c", "#c08bff", "#ffd45e", "#7fdcff", "#b4d957"];
const OTHER = "#8d95ab";
const AGE = ["#fff0c2", "#f0a65a", "#a8566a", "#4a4f86"];
const HEAT = ["#5b6a94", "#8f7a8a", "#ff9a3d", "#ff3b30"];

const OLDEST_DAYS = 1460;
const AGE_LEGEND: [days: number, label: string][] = [
  [0, "меняли только что"],
  [90, "3 месяца назад"],
  [365, "год назад"],
  [OLDEST_DAYS, "4 года и больше"],
];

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
        legend: AGE_LEGEND.map(([days, label]) => ({ color: `#${ageColor(days).getHexString()}`, label })),
      };
    case "heat":
      return {
        colors: Array.from(state.heat, (heat) => mix(HEAT, heat ** 3)),
        legend: [
          { color: HEAT[0], label: "маленький или спокойный" },
          { color: HEAT[2], label: "большой и часто меняется" },
          { color: HEAT[3], label: "проверь в первую очередь" },
        ],
      };
  }
}

/** A group keeps its colour through the whole history, otherwise it would jump during playback. */
function paintGroups(state: CityState, groups: string[]): Painting {
  const top = [...countBy(groups)]
    .filter(([name]) => name && name !== "Другое")
    .sort((a, b) => b[1] - a[1])
    .slice(0, GROUPS.length)
    .map(([name]) => name);
  const palette = new Map(top.map((name, i) => [name, GROUPS[i]]));
  const shown = countBy(
    groups.filter((_, i) => exists(state, i)).map((name) => (palette.has(name) ? name : "остальное")),
  );
  return {
    colors: groups.map((name) => new Color(palette.get(name) ?? OTHER)),
    legend: [...top, "остальное"]
      .filter((name) => shown.has(name))
      .map((name) => ({ color: palette.get(name) ?? OTHER, label: `${name}: ${shown.get(name)}` })),
  };
}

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
