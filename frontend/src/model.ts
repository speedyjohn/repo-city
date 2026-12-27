export type Rect = [x: number, z: number, width: number, depth: number];

export interface CityFile {
  path: string;
  lang: string;
  defs: number;
  rect: Rect;
  /** Пары [срез, строк] в моменты изменений, -1 означает, что файла нет. */
  lines: number[];
  /** Пары [срез, коммитов]. */
  touches: number[];
  authors: [author: number, commits: number][];
  commits: number[];
}

export interface Snapshot {
  sha: string;
  time: number;
  message: string;
  files: number;
  lines: number;
}

export interface CommitInfo {
  sha: string;
  time: number;
  author: string;
  message: string;
}

export interface District {
  path: string;
  depth: number;
  rect: Rect;
}

export interface City {
  name: string;
  head: string;
  size: number;
  totalCommits: number;
  authors: string[];
  commits: CommitInfo[];
  snapshots: Snapshot[];
  files: CityFile[];
  districts: District[];
}

/** Состояние всех файлов на один срез истории. */
export interface CityState {
  lines: Float32Array;
  commits: Float32Array;
  recentCommits: Float32Array;
  idleDays: Float32Array;
  /** Место файла по «строки × коммиты» среди живых, от 0 до 1. */
  heat: Float32Array;
  hottest: number[];
  busiest: number[];
}

const DAY = 86_400;
const RECENT_DAYS = 90;
const HOTTEST = 8;
const BUSIEST = 5;

export function stateAt(city: City, snapshot: number): CityState {
  const count = city.files.length;
  const now = city.snapshots[snapshot].time;
  const lines = new Float32Array(count).fill(-1);
  const commits = new Float32Array(count);
  const recentCommits = new Float32Array(count);
  const idleDays = new Float32Array(count);

  city.files.forEach((file, i) => {
    for (let j = 0; j < file.lines.length && file.lines[j] <= snapshot; j += 2) lines[i] = file.lines[j + 1];
    let lastTouch = Math.min(file.lines[0] ?? 0, snapshot);
    for (let j = 0; j < file.touches.length && file.touches[j] <= snapshot; j += 2) {
      lastTouch = file.touches[j];
      commits[i] += file.touches[j + 1];
      if (now - city.snapshots[lastTouch].time <= RECENT_DAYS * DAY) recentCommits[i] += file.touches[j + 1];
    }
    idleDays[i] = (now - city.snapshots[lastTouch].time) / DAY;
  });

  const score = (i: number) => lines[i] * commits[i];
  const alive = [...lines.keys()].filter((i) => lines[i] >= 0).sort((a, b) => score(b) - score(a));
  const heat = new Float32Array(count);
  alive.forEach((i, rank) => {
    heat[i] = 1 - rank / Math.max(1, alive.length - 1);
  });
  const busiest = alive
    .filter((i) => recentCommits[i] >= 2)
    .sort((a, b) => recentCommits[b] - recentCommits[a])
    .slice(0, BUSIEST);
  return { lines, commits, recentCommits, idleDays, heat, hottest: alive.slice(0, HOTTEST), busiest };
}

export const exists = (state: CityState, file: number) => state.lines[file] >= 0;

export const fileName = (path: string) => path.slice(path.lastIndexOf("/") + 1);
export const folderName = (path: string) => path.slice(0, Math.max(0, path.lastIndexOf("/")));
