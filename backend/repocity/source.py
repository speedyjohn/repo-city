"""Разбор ссылки и клонирование публичного репозитория с GitHub."""

import os
import re
import subprocess
import threading
import time
from collections.abc import Callable
from pathlib import Path

from .errors import RepoCityError

MAX_REPO_MB = 300
MAX_CLONE_SECONDS = 150

_REPO = re.compile(
    r"(?:(?:https?://)?(?:www\.)?github\.com/)?"
    r"(?P<owner>[a-z\d](?:[a-z\d-]*[a-z\d])?)/(?P<name>[\w.-]+?)(?:\.git)?(?:/.*)?",
    re.IGNORECASE | re.ASCII,
)
_PROGRESS = re.compile(rb"Receiving objects:\s+(\d+)%")

# Без сохранённых логинов и запроса пароля: приватные репозитории просто не откроются.
_GIT = ["git", "-c", "credential.helper=", "-c", "protocol.allow=never", "-c", "protocol.https.allow=always"]
_ENV = {**os.environ, "GIT_TERMINAL_PROMPT": "0", "GIT_ASKPASS": "true", "LC_ALL": "C"}


def parse_repo(link: str) -> str:
    """Возвращает owner/name или бросает ошибку, если это не ссылка на репозиторий."""
    match = _REPO.fullmatch(re.split(r"[?#]", link.strip(), maxsplit=1)[0].rstrip("/"))
    if not match or not match["name"].strip("."):
        raise RepoCityError("Нужна ссылка вида https://github.com/владелец/репозиторий.")
    return f"{match['owner']}/{match['name']}"


def clone(repo: str, target: Path, on_progress: Callable[[float], None]) -> None:
    command = [*_GIT, "clone", "--bare", "--single-branch", "--no-tags", "--progress", "--"]
    process = subprocess.Popen(
        [*command, f"https://github.com/{repo}.git", str(target)],
        stdout=subprocess.DEVNULL,
        stderr=subprocess.PIPE,
        env=_ENV,
    )
    stopped: list[str] = []
    guard = threading.Thread(target=_stop_if_too_big, args=(process, target, stopped), daemon=True)
    guard.start()

    log = b""
    while chunk := process.stderr.read1(4096):
        log = (log + chunk)[-8192:]
        if found := _PROGRESS.findall(log):
            on_progress(int(found[-1]) / 100)

    failed = process.wait() != 0
    guard.join()
    if stopped:
        raise RepoCityError(stopped[0])
    if failed:
        raise RepoCityError(_explain(log))


def _stop_if_too_big(process: subprocess.Popen, target: Path, stopped: list[str]) -> None:
    deadline = time.monotonic() + MAX_CLONE_SECONDS
    while process.poll() is None:
        if time.monotonic() > deadline:
            stopped.append("Репозиторий скачивается слишком долго.")
        elif _size_mb(target) > MAX_REPO_MB:
            stopped.append(f"Репозиторий больше {MAX_REPO_MB} МБ, такой пока не построить.")
        if stopped:
            process.kill()
            return
        time.sleep(0.3)


def _size_mb(folder: Path) -> float:
    total = 0
    for root, _, names in os.walk(folder):
        for name in names:
            try:
                total += os.lstat(os.path.join(root, name)).st_size
            except FileNotFoundError:
                continue  # git переименовывает временные файлы на ходу
    return total / 1e6


def _explain(log: bytes) -> str:
    if b"not found" in log or b"could not read" in log or b"Authentication failed" in log:
        return "Репозиторий не найден или он приватный."
    return "Не получилось скачать репозиторий. Попробуй ещё раз чуть позже."
