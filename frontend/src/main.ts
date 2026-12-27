import { fetchCity, fetchDemo } from "./api";
import { paint, type ColorMode } from "./colors";
import { exists, fileName, folderName, stateAt, type City, type CityState } from "./model";
import { openRoute, readRoute, shareLink } from "./route";
import { CityScene } from "./scene/scene";
import type { Graphics } from "./scene/quality";
import "./style.css";
import { hideCard, showCard } from "./ui/card";
import { byId, el, radioGroup } from "./ui/dom";
import { date, plural } from "./ui/format";
import { hideProgress, showFailure, startProgress, updateProgress } from "./ui/progress";
import { setupRepoForm } from "./ui/repo-form";
import { Timeline } from "./ui/timeline";

const DEMOS = [
  { file: "toyzhiri", label: "toyzhiri" },
  { file: "fastapi", label: "FastAPI" },
];
const COLOR_MODES: [ColorMode, string][] = [
  ["language", "Язык"],
  ["author", "Автор"],
  ["age", "Возраст"],
  ["heat", "Горячее"],
];
const GRAPHICS: [Graphics, string][] = [
  ["auto", "Авто"],
  ["high", "Красиво"],
  ["fast", "Быстро"],
];
const GRAPHICS_KEY = "repo-city-graphics";
const FOUND_FILES = 6;

class App {
  private readonly scene = new CityScene(byId("view"), byId("labels"));
  private readonly timeline = new Timeline((snapshot) => this.show(snapshot));
  private readonly search = byId<HTMLInputElement>("search");
  private city: City | null = null;
  private state: CityState | null = null;
  private snapshot = 0;
  private mode: ColorMode = "language";
  private selected: number | null = null;
  private request = new AbortController();

  constructor() {
    this.scene.onPick = (file) => this.select(file);
    this.scene.onHover = (file, x, y) => this.showTooltip(file, x, y);
    this.setupPanels();
    this.setupHeader();
    window.addEventListener("popstate", () => void this.openFromAddress());
    window.addEventListener("keydown", (event) => {
      if (event.key !== "Escape") return;
      this.select(null);
      this.toggleHelp(false);
    });
  }

  async openFromAddress(): Promise<void> {
    const { repo, snapshot } = readRoute();
    if (repo) await this.openRepo(repo, snapshot);
    else await this.openDemo(DEMOS[0].file);
  }

  private setupHeader(): void {
    byId("demos").append(
      ...DEMOS.map(({ file, label }) => {
        const button = el("button", { type: "button", onclick: () => void this.openDemo(file, true) }, label);
        button.dataset.file = file;
        return button;
      }),
    );
    setupRepoForm((repo) => void this.openRepo(repo));
    byId("share").onclick = () => void this.share();
  }

  private setupPanels(): void {
    radioGroup(byId("modes"), COLOR_MODES, this.mode, (mode) => {
      this.mode = mode;
      this.show(this.snapshot);
    });
    const graphics = readGraphics();
    this.scene.setGraphics(graphics);
    radioGroup(byId("graphics"), GRAPHICS, graphics, (value) => {
      this.scene.setGraphics(value);
      saveGraphics(value);
    });
    this.search.oninput = () => this.showFound();
    this.search.onkeydown = (event) => {
      if (event.key !== "Enter") return;
      byId("found").querySelector("button")?.click();
      byId("found").replaceChildren();
    };
    byId("overview").onclick = () => this.scene.overview();
    byId("help-toggle").onclick = () => {
      const show = byId("help").hidden;
      this.select(null);
      this.toggleHelp(show);
    };
    byId("help-close").onclick = () => this.toggleHelp(false);
  }

  private async openDemo(file: string, fromClick = false): Promise<void> {
    if (fromClick) history.pushState(null, "", "/");
    const request = this.newRequest();
    try {
      const city = await fetchDemo(file);
      if (!request.signal.aborted) this.setCity(city, null, file);
    } catch {
      showFailure("Не получилось загрузить город. Обнови страницу.", hideProgress);
    }
  }

  private async openRepo(repo: string, snapshot: string | null = null): Promise<void> {
    const request = this.newRequest();
    startProgress(repo, () => request.abort());
    try {
      const city = await fetchCity(repo, updateProgress, request.signal);
      openRoute(repo);
      this.setCity(city, snapshot);
    } catch (error) {
      const isLatest = this.request === request;
      if (!isLatest) return;
      if (request.signal.aborted) this.leaveBuild();
      else showFailure(messageOf(error), () => this.leaveBuild());
    }
  }

  private newRequest(): AbortController {
    this.request.abort();
    this.request = new AbortController();
    hideProgress();
    return this.request;
  }

  /** После отмены или ошибки возвращает к прошлому городу, а если его не было, к демо. */
  private leaveBuild(): void {
    hideProgress();
    if (this.city) history.replaceState(null, "", this.isDemoOpen() ? "/" : `/${this.city.name}`);
    else {
      history.replaceState(null, "", "/");
      void this.openDemo(DEMOS[0].file);
    }
  }

  private isDemoOpen(): boolean {
    return Boolean(document.querySelector("#demos [aria-pressed=true]"));
  }

  private setCity(city: City, snapshotSha: string | null, demo?: string): void {
    hideProgress();
    this.select(null);
    this.city = city;
    this.search.value = "";
    this.scene.setCity(city);
    this.timeline.setCity(city);

    const last = city.snapshots.length - 1;
    const requested = city.snapshots.findIndex(({ sha }) => sha === snapshotSha);
    this.show(requested < 0 ? last : requested, true);
    this.showFound();

    document.title = `${city.name} как город`;
    byId("name").textContent = city.name;
    byId("facts").textContent =
      `${plural(city.totalCommits, "commit")}, ${plural(city.authors.length, "author")}. ` +
      `С ${date(city.snapshots[0].time)} по ${date(city.snapshots[last].time)}`;
    for (const button of document.querySelectorAll<HTMLButtonElement>("#demos button")) {
      button.ariaPressed = String(button.dataset.file === demo);
    }
  }

  private show(snapshot: number, instant = false): void {
    if (!this.city) return;
    this.snapshot = snapshot;
    this.state = stateAt(this.city, snapshot);
    const { colors, legend } = paint(this.city, this.state, this.mode);
    this.scene.setState(this.state, colors, { instant, alarm: this.mode === "heat" });
    this.timeline.show(this.city, snapshot);
    byId("legend").replaceChildren(
      ...legend.map(({ color, label }) => {
        const mark = el("i");
        mark.style.background = color;
        return el("li", {}, mark, el("span", {}, label));
      }),
    );
    this.showHottest(this.state);
    if (this.selected !== null) this.drawCard(this.selected);
  }

  private showHottest(state: CityState): void {
    byId("hottest").hidden = this.mode !== "heat";
    byId("hottest-list").replaceChildren(
      ...state.hottest.map((file) =>
        this.fileItem(file, `${plural(state.commits[file], "commit")}, ${plural(state.lines[file], "line")}`),
      ),
    );
  }

  private showFound(): void {
    const query = this.search.value.trim().toLowerCase();
    const { city, state } = this;
    if (!query || !city || !state) {
      byId("found").replaceChildren();
      return;
    }
    const inName = (file: number) => fileName(city.files[file].path).toLowerCase().includes(query);
    const found = [...city.files.keys()]
      .filter((file) => exists(state, file) && city.files[file].path.toLowerCase().includes(query))
      .sort((a, b) => Number(inName(b)) - Number(inName(a)) || state.lines[b] - state.lines[a])
      .slice(0, FOUND_FILES)
      .map((file) => this.fileItem(file, folderName(city.files[file].path) || "корень проекта"));
    byId("found").replaceChildren(
      ...(found.length ? found : [el("li", {}, "Таких файлов на эту дату нет.")]),
    );
  }

  private fileItem(file: number, note: string): HTMLLIElement {
    const { path } = this.city!.files[file];
    const props = {
      type: "button",
      className: "file",
      title: path,
      onclick: () => this.select(file, true),
    } as const;
    return el("li", {}, el("button", props, fileName(path), el("small", {}, note)));
  }

  private select(file: number | null, fly = false): void {
    this.selected = file;
    this.scene.select(file, fly);
    if (file === null) return hideCard();
    this.toggleHelp(false);
    this.drawCard(file);
  }

  private drawCard(file: number): void {
    showCard(this.city!, this.state!, file, () => this.select(null));
  }

  private showTooltip(file: number | null, x: number, y: number): void {
    const tooltip = byId("tooltip");
    tooltip.hidden = file === null;
    if (file === null || !this.city || !this.state) return;
    tooltip.textContent = `${fileName(this.city.files[file].path)}, ${plural(this.state.lines[file], "line")}`;
    const left = Math.min(x + 14, window.innerWidth - tooltip.offsetWidth - 8);
    tooltip.style.transform = `translate(${left}px, ${y + 16}px)`;
  }

  private toggleHelp(show: boolean): void {
    byId("help").hidden = !show;
    byId("help-toggle").ariaExpanded = String(show);
  }

  private async share(): Promise<void> {
    if (!this.city) return;
    const button = byId("share");
    const link = shareLink(this.city, this.snapshot);
    try {
      await navigator.clipboard.writeText(link);
      button.textContent = "Скопировано";
      setTimeout(() => (button.textContent = "Поделиться"), 1800);
    } catch {
      window.prompt("Ссылка на город", link);
    }
  }
}

const messageOf = (error: unknown) =>
  error instanceof TypeError || !(error instanceof Error)
    ? "Нет связи с сервером. Проверь интернет и попробуй ещё раз."
    : error.message;

function readGraphics(): Graphics {
  try {
    const saved = localStorage.getItem(GRAPHICS_KEY);
    return GRAPHICS.find(([value]) => value === saved)?.[0] ?? "auto";
  } catch {
    return "auto";
  }
}

function saveGraphics(value: Graphics): void {
  try {
    localStorage.setItem(GRAPHICS_KEY, value);
  } catch {
    // В приватном режиме хранилище бывает закрыто, выбор проживёт до перезагрузки.
  }
}

try {
  void new App().openFromAddress();
} catch {
  showFailure("Браузер не дал включить 3D. Проверь, что включено аппаратное ускорение.", hideProgress);
}
