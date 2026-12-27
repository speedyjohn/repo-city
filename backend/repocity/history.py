"""Чтение git-истории. Код репозитория не запускается и не выкладывается на диск."""

import subprocess
from collections.abc import Callable
from dataclasses import dataclass
from pathlib import Path

from .errors import RepoCityError
from .languages import count_definitions, is_junk, language

MAX_BLOB_BYTES = 1_000_000
BLOB_BATCH = 1500
SUBJECT_LENGTH = 120

Tree = dict[str, str]  # нынешний путь файла -> blob


@dataclass(frozen=True)
class Commit:
    sha: str
    time: int
    author: str
    subject: str
    paths: frozenset[str] = frozenset()


class Renames:
    """Сводит старые имена файлов к нынешним. Историю надо обходить от новых коммитов к старым."""

    def __init__(self) -> None:
        self._current: dict[str, str] = {}

    def resolve(self, path: str) -> str:
        return self._current.get(path, path)

    def apply(self, moves: list[tuple[str, str]]) -> None:
        targets = [(old, self.resolve(new)) for old, new in moves]
        for _, new in moves:
            self._current.pop(new, None)
        self._current.update(targets)


def git(repo: Path, *args: str, stdin: bytes | None = None) -> bytes:
    result = subprocess.run(["git", "-C", str(repo), *args], input=stdin, capture_output=True)
    if result.returncode:
        raise RepoCityError("Не получилось прочитать историю репозитория.")
    return result.stdout


def git_text(repo: Path, *args: str) -> str:
    return git(repo, *args).decode("utf-8", "replace")


def read_main_branch(repo: Path) -> list[Commit]:
    """Коммиты основной ветки от старых к новым."""
    log = git_text(repo, "log", "--first-parent", "--reverse", "--format=%H%x02%ct%x02%aN%x02%s", "HEAD")
    commits = []
    for line in filter(None, log.split("\n")):
        sha, time, author, subject = line.split("\x02", 3)
        commits.append(Commit(sha, int(time), author, subject[:SUBJECT_LENGTH]))
    return commits


def read_commits(repo: Path) -> list[Commit]:
    """Все коммиты без мержей от новых к старым, с путями затронутых файлов."""
    log = git_text(
        repo, "log", "--no-merges", "--topo-order", "-M", "--numstat", "-z",
        "--format=%x01%H%x02%ct%x02%aN%x02%s%x03", "HEAD",
    )  # fmt: skip
    renames = Renames()
    commits = []
    for entry in log.split("\x01")[1:]:
        header, _, body = entry.partition("\x03")
        sha, time, author, subject = header.split("\x02", 3)
        paths, moves = _parse_numstat(body)
        touched = frozenset(renames.resolve(path) for path in paths)
        renames.apply(moves)
        commits.append(Commit(sha, int(time), author, subject[:SUBJECT_LENGTH], touched))
    return commits


def _parse_numstat(body: str) -> tuple[list[str], list[tuple[str, str]]]:
    paths, moves = [], []
    fields = iter(body.split("\0"))
    for field in fields:
        columns = field.lstrip("\n").split("\t")
        if len(columns) < 3:
            continue
        if columns[2]:
            paths.append(columns[2])
        else:  # у переименования старый и новый путь идут отдельными полями
            old, new = next(fields), next(fields)
            paths.append(new)
            moves.append((old, new))
    return paths, moves


def read_trees(
    repo: Path, main: list[Commit], snapshots: list[Commit], on_progress: Callable[[float], None]
) -> list[Tree]:
    moves = _read_moves(repo)
    wanted = {commit.sha for commit in snapshots}
    renames = Renames()
    trees = []
    for commit in reversed(main):
        if commit.sha in wanted:
            trees.append(_read_tree(repo, commit.sha, renames))
            on_progress(len(trees) / len(snapshots))
        renames.apply(moves.get(commit.sha, []))
    return trees[::-1]


def _read_moves(repo: Path) -> dict[str, list[tuple[str, str]]]:
    log = git_text(
        repo, "log", "--first-parent", "-m", "--diff-filter=R", "-M", "--name-status", "-z",
        "--format=%x01%H", "HEAD",
    )  # fmt: skip
    moves = {}
    for entry in log.split("\x01")[1:]:
        sha, *fields = (field.strip("\n") for field in entry.split("\0"))
        fields = [field for field in fields if field]
        moves[sha] = list(zip(fields[1::3], fields[2::3], strict=True))
    return moves


def _read_tree(repo: Path, sha: str, renames: Renames) -> Tree:
    tree = {}
    for row in filter(None, git_text(repo, "ls-tree", "-r", "-l", "-z", sha).split("\0")):
        meta, path = row.split("\t", 1)
        mode, kind, blob, size = meta.split()
        is_link = mode == "120000"
        if kind != "blob" or is_link or int(size) > MAX_BLOB_BYTES or is_junk(path):
            continue
        current = renames.resolve(path)
        if not is_junk(current):
            tree[current] = blob
    return tree


def measure_blobs(
    repo: Path, blobs: list[str], paths: dict[str, str]
) -> tuple[dict[str, int], dict[str, int]]:
    """Строки для всех blob и число функций для тех, чей путь известен. Бинарники пропускаются."""
    lines, definitions = {}, {}
    for start in range(0, len(blobs), BLOB_BATCH):
        batch = blobs[start : start + BLOB_BATCH]
        output = git(repo, "cat-file", "--batch", stdin="\n".join(batch).encode() + b"\n")
        position = 0
        for blob in batch:
            header_end = output.index(b"\n", position)
            size = int(output[position:header_end].split()[2])
            body = output[header_end + 1 : header_end + 1 + size]
            position = header_end + 2 + size
            if b"\0" in body[:8000]:
                continue
            lines[blob] = body.count(b"\n") + bool(body and not body.endswith(b"\n"))
            if blob in paths:
                definitions[blob] = count_definitions(body.decode("utf-8", "replace"), language(paths[blob]))
    return lines, definitions
