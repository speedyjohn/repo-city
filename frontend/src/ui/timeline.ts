import { text } from "../i18n";
import type { City } from "../model";
import { byId, el } from "./dom";
import { date, plural } from "./format";

const PLAY = "M8 5v14l11-7z";
const PAUSE = "M6.5 5h4v14h-4zM13.5 5h4v14h-4z";
const FULL_RUN_MS = 19_000;

export class Timeline {
  private readonly slider = byId<HTMLInputElement>("slider");
  private readonly button = byId<HTMLButtonElement>("play");
  private readonly bars = byId("bars");
  private timer = 0;
  private last = 0;
  private current = 0;

  constructor(private readonly onMove: (snapshot: number) => void) {
    this.slider.oninput = () => {
      this.stop();
      this.onMove(Number(this.slider.value));
    };
    this.button.onclick = () => (this.timer ? this.stop() : this.play());
  }

  setCity(city: City): void {
    this.stop();
    this.last = city.snapshots.length - 1;
    this.slider.max = String(this.last);
    const tallest = Math.max(...city.snapshots.map((snapshot) => snapshot.lines), 1);
    this.bars.replaceChildren(
      ...city.snapshots.map(({ lines }) => {
        const bar = el("i");
        bar.style.height = `${Math.max(3, (lines / tallest) * 100)}%`;
        return bar;
      }),
    );
  }

  show(city: City, snapshot: number): void {
    const { time, message, files, lines } = city.snapshots[snapshot];
    this.current = snapshot;
    this.slider.value = String(snapshot);
    this.slider.setAttribute("aria-valuetext", date(time));
    [...this.bars.children].forEach((bar, i) => {
      bar.className = i < snapshot ? "past" : i === snapshot ? "now" : "";
    });
    this.updateButton();
    byId("date").textContent = date(time);
    byId("message").textContent = message;
    byId("totals").textContent = `${plural(files, "building")}, ${plural(lines, "line")}`;
  }

  private play(): void {
    if (this.current >= this.last) this.onMove(0);
    const step = Math.min(420, Math.max(170, FULL_RUN_MS / (this.last + 1)));
    this.timer = window.setInterval(() => {
      if (this.current >= this.last) this.stop();
      else this.onMove(this.current + 1);
    }, step);
    this.updateButton();
  }

  private stop(): void {
    clearInterval(this.timer);
    this.timer = 0;
    this.updateButton();
  }

  private updateButton(): void {
    this.button.setAttribute("aria-label", this.timer ? text.pause : text.play);
    this.button.querySelector("path")!.setAttribute("d", this.timer ? PAUSE : PLAY);
  }
}
