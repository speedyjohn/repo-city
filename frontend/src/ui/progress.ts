import type { BuildEvent } from "../api";
import { byId, el } from "./dom";

const STAGES: Record<Exclude<BuildEvent["stage"], "queue">, { label: string; from: number; to: number }> = {
  clone: { label: "Скачиваем историю", from: 0, to: 0.45 },
  read: { label: "Читаем прошлое файлов", from: 0.45, to: 0.85 },
  layout: { label: "Размечаем улицы", from: 0.85, to: 1 },
};
type Stage = keyof typeof STAGES;

const panel = byId("progress");
const title = byId("progress-title");
const note = byId("progress-note");
const bar = byId("progress-bar");
const steps = byId("progress-steps");
const action = byId<HTMLButtonElement>("progress-action");

export function startProgress(repo: string, onCancel: () => void): void {
  open(`Строим ${repo}`, "Отменить", onCancel);
  note.textContent = "Отправляем бригаду.";
  steps.replaceChildren(...Object.values(STAGES).map(({ label }) => el("li", {}, label)));
  bar.style.transform = "scaleX(0)";
}

export function updateProgress(event: BuildEvent): void {
  if (event.stage === "queue") {
    note.textContent = event.position ? `В очереди, впереди ещё ${event.position}.` : "Следующий в очереди.";
    return;
  }
  const { label, from, to } = STAGES[event.stage];
  note.textContent = `${label}: ${event.percent}%`;
  bar.style.transform = `scaleX(${from + ((to - from) * event.percent) / 100})`;
  const current = (Object.keys(STAGES) as Stage[]).indexOf(event.stage);
  [...steps.children].forEach((step, i) => {
    step.className = i < current ? "done" : i === current ? "active" : "";
  });
}

export function showFailure(message: string, onClose: () => void): void {
  open("Не построили", "Понятно", onClose);
  note.textContent = message;
  steps.replaceChildren();
}

export function hideProgress(): void {
  panel.hidden = true;
}

function open(heading: string, button: string, onClick: () => void): void {
  panel.hidden = false;
  panel.classList.toggle("failed", button === "Понятно");
  title.textContent = heading;
  action.textContent = button;
  action.onclick = onClick;
}
