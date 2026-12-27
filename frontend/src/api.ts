import { text, type ErrorKey } from "./i18n";
import type { City } from "./model";

export type BuildEvent =
  { stage: "queue"; position: number } | { stage: "clone" | "read" | "layout"; percent: number };
type BuildResult = { city: City } | { error: string };

const REPO =
  /^(?:(?:https?:\/+)?(?:www\.)?github\.com\/)?([a-z\d](?:[a-z\d-]*[a-z\d])?)\/([\w.-]+?)(?:\.git)?(?:\/.*)?$/i;

export class CityError extends Error {
  readonly key: ErrorKey;

  constructor(code: unknown) {
    const key = typeof code === "string" && code in text.errors ? (code as ErrorKey) : "unknown";
    super(key);
    this.key = key;
  }
}

/** Extracts owner/name from any GitHub link. */
export function parseRepo(text: string): string | null {
  const [link] = text.trim().split(/[?#]/);
  const match = REPO.exec(link.replace(/\/+$/, ""));
  return match && /[^.]/.test(match[2]) ? `${match[1]}/${match[2]}` : null;
}

export async function fetchExample(): Promise<City> {
  return readJson(await fetch("/data/fastapi.json"));
}

/** Returns a finished city, or starts a build and reports its progress. */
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
    if ("error" in event) throw new CityError(event.error);
    onEvent(event);
  }
  throw new CityError("disconnected");
}

async function readJson(response: Response): Promise<City> {
  if (response.ok) return response.json();
  const body = await response.json().catch(() => null);
  throw new CityError(body?.detail);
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
