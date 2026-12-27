import type { BuildEvent } from "../api";
import { text, type ErrorKey } from "../i18n";
import { byId, el } from "./dom";

type Stage = Exclude<BuildEvent["stage"], "queue">;

const STAGES: Stage[] = ["clone", "read", "layout"];
const SHARES: Record<Stage, [from: number, to: number]> = {
  clone: [0, 0.45],
  read: [0.45, 0.85],
  layout: [0.85, 1],
};

const panel = byId("progress");
const title = byId("progress-title");
const note = byId("progress-note");
const bar = byId("progress-bar");
const steps = byId("progress-steps");
const action = byId<HTMLButtonElement>("progress-action");

export function startProgress(repo: string, onCancel: () => void): void {
  open(text.building(repo), text.cancel, onCancel);
  note.textContent = text.starting;
  steps.replaceChildren(...STAGES.map((stage) => el("li", {}, text.stages[stage])));
  bar.style.transform = "scaleX(0)";
}

export function updateProgress(event: BuildEvent): void {
  if (event.stage === "queue") {
    note.textContent = event.position ? text.queue(event.position) : text.nextInQueue;
    return;
  }
  const [from, to] = SHARES[event.stage];
  note.textContent = `${text.stages[event.stage]}: ${event.percent}%`;
  bar.style.transform = `scaleX(${from + ((to - from) * event.percent) / 100})`;
  const current = STAGES.indexOf(event.stage);
  [...steps.children].forEach((step, i) => {
    step.className = i < current ? "done" : i === current ? "active" : "";
  });
}

export function showFailure(error: ErrorKey, onClose: () => void): void {
  open(text.buildFailed, text.ok, onClose);
  panel.classList.add("failed");
  note.textContent = text.errors[error];
  steps.replaceChildren();
}

export function hideProgress(): void {
  panel.hidden = true;
}

function open(heading: string, button: string, onClick: () => void): void {
  panel.hidden = false;
  panel.classList.remove("failed");
  title.textContent = heading;
  action.textContent = button;
  action.onclick = onClick;
}
