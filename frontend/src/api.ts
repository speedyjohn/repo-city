import type { City } from "./model";

export type BuildEvent =
  { stage: "queue"; position: number } | { stage: "clone" | "read" | "layout"; percent: number };
type BuildResult = { city: City } | { error: string };

const REPO =
  /^(?:(?:https?:\/+)?(?:www\.)?github\.com\/)?([a-z\d](?:[a-z\d-]*[a-z\d])?)\/([\w.-]+?)(?:\.git)?(?:\/.*)?$/i;

/** Достаёт owner/name из любой ссылки на GitHub. */
export function parseRepo(text: string): string | null {
  const [link] = text.trim().split(/[?#]/);
  const match = REPO.exec(link.replace(/\/+$/, ""));
  return match && /[^.]/.test(match[2]) ? `${match[1]}/${match[2]}` : null;
}

export async function fetchDemo(name: string): Promise<City> {
  return readJson(await fetch(`/data/${name}.json`));
}

/** Берёт готовый город, а если его ещё нет, запускает сборку и сообщает о её ходе. */
export async function fetchCity(
  repo: string,
  onEvent: (event: BuildEvent) => void,
  signal: AbortSignal,
): Promise<City> {
  const ready = await fetch(`/api/city/${repo}`, { signal });
  if (ready.status !== 404) return readJson(ready);

  const build = await fetch(`/api/build/${repo}`, { signal });
  if (!build.ok || !build.body) return readJson(build);
  for await (const line of readLines(build.body)) {
    const event = JSON.parse(line) as BuildEvent | BuildResult;
    if ("city" in event) return event.city;
    if ("error" in event) throw new Error(event.error);
    onEvent(event);
  }
  throw new Error("Соединение оборвалось. Попробуй ещё раз.");
}

async function readJson(response: Response): Promise<City> {
  if (response.ok) return response.json();
  const body = await response.json().catch(() => null);
  throw new Error(body?.detail ?? `Сервер ответил ошибкой ${response.status}.`);
}

async function* readLines(body: ReadableStream<Uint8Array>): AsyncGenerator<string> {
  const reader = body
    .pipeThrough(new TextDecoderStream() as ReadableWritablePair<string, Uint8Array>)
    .getReader();
  const pending: string[] = [];
  for (;;) {
    const { done, value } = await reader.read();
    if (done) return;
    const [end, ...rest] = value.split("\n");
    pending.push(end);
    for (const start of rest) {
      yield pending.join("");
      pending.splice(0, pending.length, start);
    }
  }
}
