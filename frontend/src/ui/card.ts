import { exists, fileName, type City, type CityFile, type CityState } from "../model";
import { byId, el } from "./dom";
import { date, number, plural, wordFor, type Word } from "./format";

const card = byId("card");

export function showCard(city: City, state: CityState, index: number, onClose: () => void): void {
  const file = city.files[index];
  card.hidden = false;
  card.replaceChildren(
    el("button", { className: "close", type: "button", ariaLabel: "Закрыть", onclick: onClose }, "×"),
    el("h2", {}, fileName(file.path)),
    el("p", { className: "path" }, file.path),
    el(
      "dl",
      {},
      figure(Math.max(0, state.lines[index]), "line"),
      figure(file.defs, file.lang === "Markdown" ? "heading" : "definition"),
      figure(state.commits[index], "commit"),
    ),
    el("p", {}, describe(file, state, index)),
    ...section(
      "Авторы за всё время",
      file.authors.map(([author, commits]) =>
        el("li", {}, `${city.authors[author]}: ${plural(commits, "commit")}`),
      ),
    ),
    ...section(
      "Последние коммиты",
      file.commits.map((id) => {
        const { sha, time, author, message } = city.commits[id];
        const link = external(`https://github.com/${city.name}/commit/${sha}`, message || sha);
        return el("li", {}, link, el("small", {}, `${author}, ${date(time)}`));
      }),
    ),
  );
  if (file.lines.at(-1)! >= 0) {
    const path = file.path.split("/").map(encodeURIComponent).join("/");
    const url = `https://github.com/${city.name}/blob/${city.head}/${path}`;
    card.append(el("h3", {}, external(url, "Открыть файл на GitHub")));
  }
}

export function hideCard(): void {
  card.hidden = true;
}

function describe(file: CityFile, state: CityState, index: number): string {
  if (!exists(state, index)) return "На эту дату файла в проекте нет.";
  const days = Math.round(state.idleDays[index]);
  return `${file.lang}. ${days ? `Не меняли ${plural(days, "day")}.` : "Меняли в этот день."}`;
}

const figure = (value: number, word: Word) =>
  el("div", {}, el("dt", {}, wordFor(value, word)), el("dd", {}, number(value)));

const section = (title: string, items: HTMLElement[]) =>
  items.length ? [el("h3", {}, title), el("ul", {}, ...items)] : [];

const external = (href: string, text: string) => el("a", { href, target: "_blank", rel: "noopener" }, text);
