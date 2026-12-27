import { parseRepo } from "./api";
import type { City } from "./model";

export interface Route {
  repo: string | null;
  snapshot: string | null;
}

/** Адрес города это /owner/name, но подойдёт и ссылка на GitHub, приписанная к адресу сайта. */
export function readRoute(): Route {
  return {
    repo: parseRepo(decodeURIComponent(location.pathname.slice(1))),
    snapshot: new URLSearchParams(location.search).get("at"),
  };
}

/** Без репозитория открывает главную с примером. */
export function openRoute(repo: string | null): void {
  if (readRoute().repo !== repo) history.pushState(null, "", `/${repo ?? ""}`);
}

export function shareLink(city: City, snapshot: number): string {
  const link = new URL(`/${city.name}`, location.origin);
  if (snapshot < city.snapshots.length - 1) link.searchParams.set("at", city.snapshots[snapshot].sha);
  return link.href;
}
