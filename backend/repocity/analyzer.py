"""Turns git history into the city description the frontend draws."""

from bisect import bisect_left
from collections import Counter, defaultdict
from collections.abc import Callable
from itertools import accumulate, chain
from pathlib import Path

from .errors import RepoCityError
from .history import Commit, Tree, measure_blobs, read_commits, read_main_branch, read_trees
from .languages import language
from .layout import layout

MAX_SNAPSHOTS = 100
MAX_FILES = 12_000
RECENT_COMMITS = 3
TOP_AUTHORS = 4
ABSENT = -1  # no file in this snapshot; 0 means an empty file

Progress = Callable[[str, float], None]


def analyze(repo: Path, name: str, on_progress: Progress = lambda stage, share: None) -> dict:
    main = read_main_branch(repo)
    snapshots = pick_snapshots(main)
    trees = read_trees(repo, main, snapshots, lambda share: on_progress("read", share * 0.8))

    last_blob = dict(chain.from_iterable(tree.items() for tree in trees))
    if len(last_blob) > MAX_FILES:
        raise RepoCityError(f"Слишком большой репозиторий: {len(last_blob)} файлов при пределе {MAX_FILES}.")
    blobs = sorted({blob for tree in trees for blob in tree.values()})
    lines, definitions = measure_blobs(repo, blobs, {blob: path for path, blob in last_blob.items()})
    paths = sorted(path for path, blob in last_blob.items() if blob in lines)
    if not paths:
        raise RepoCityError("В репозитории нет текстовых файлов, город строить не из чего.")

    on_progress("layout", 0)
    commits = read_commits(repo)
    activity = _collect_activity(commits, paths, snapshots)
    on_progress("layout", 0.6)

    counts = [definitions.get(last_blob[path], 0) for path in paths]
    # Deleted files keep a smaller lot so they don't take over the city.
    weights = [
        (3 + min(count, 60)) * (1 if path in trees[-1] else 0.4)
        for path, count in zip(paths, counts, strict=True)
    ]
    size = 9 + 1.75 * sum(weights) ** 0.5
    rects, districts = layout(paths, weights, size)

    return {
        "name": name,
        "head": main[-1].sha,
        "size": round(size, 2),
        "totalCommits": len(commits),
        "authors": activity["authors"],
        "commits": activity["commits"],
        "snapshots": [
            {
                "sha": commit.sha[:10],
                "time": time,
                "message": commit.subject,
                "files": sum(blob in lines for blob in tree.values()),
                "lines": sum(lines.get(blob, 0) for blob in tree.values()),
            }
            for commit, time, tree in zip(snapshots, _snapshot_times(snapshots), trees, strict=True)
        ],
        "files": [
            {
                "path": path,
                "lang": language(path),
                "defs": counts[i],
                "rect": _rounded(rects[i]),
                "lines": _line_changes(path, trees, lines),
                **activity["files"][i],
            }
            for i, path in enumerate(paths)
        ],
        "districts": [{"path": d.path, "depth": d.depth, "rect": _rounded(d.rect)} for d in districts],
    }


def pick_snapshots(commits: list[Commit], limit: int = MAX_SNAPSHOTS) -> list[Commit]:
    """Evenly spaced by commit count, always including the first and the last one."""
    if len(commits) <= limit:
        return commits
    step = (len(commits) - 1) / (limit - 1)
    return [commits[round(i * step)] for i in range(limit)]


def _snapshot_times(snapshots: list[Commit]) -> list[int]:
    """Author clocks can be wrong, so time is never allowed to go backwards."""
    return list(accumulate((commit.time for commit in snapshots), max))


def _line_changes(path: str, trees: list[Tree], lines: dict[str, int]) -> list[int]:
    """Pairs of [snapshot index, line count], only where the count changes."""
    changes, previous = [], ABSENT
    for i, tree in enumerate(trees):
        current = lines.get(tree.get(path, ""), ABSENT)
        if current != previous:
            changes += [i, current]
            previous = current
    return changes


def _collect_activity(commits: list[Commit], paths: list[str], snapshots: list[Commit]) -> dict:
    """Who changed each file and when. Expects commits from newest to oldest."""
    times = _snapshot_times(snapshots)
    file_ids = {path: i for i, path in enumerate(paths)}
    touches: dict[int, Counter] = defaultdict(Counter)
    file_authors: dict[int, Counter] = defaultdict(Counter)
    recent: dict[int, list[int]] = defaultdict(list)
    shown: list[dict] = []

    for commit in commits:
        snapshot = min(bisect_left(times, commit.time), len(times) - 1)
        commit_id = None
        for file_id in (file_ids[path] for path in commit.paths if path in file_ids):
            touches[file_id][snapshot] += 1
            file_authors[file_id][commit.author] += 1
            if len(recent[file_id]) == RECENT_COMMITS:
                continue
            if commit_id is None:
                commit_id = len(shown)
                shown.append(
                    {
                        "sha": commit.sha[:10],
                        "time": commit.time,
                        "author": commit.author,
                        "message": commit.subject,
                    }
                )
            recent[file_id].append(commit_id)

    authors = [author for author, _ in Counter(commit.author for commit in commits).most_common()]
    author_ids = {author: i for i, author in enumerate(authors)}
    return {
        "authors": authors,
        "commits": shown,
        "files": [
            {
                "touches": list(chain.from_iterable(sorted(touches[i].items()))),
                "authors": [[author_ids[a], n] for a, n in file_authors[i].most_common(TOP_AUTHORS)],
                "commits": recent[i],
            }
            for i in range(len(paths))
        ],
    }


def _rounded(rect: tuple[float, ...]) -> list[float]:
    return [round(value, 2) for value in rect]
