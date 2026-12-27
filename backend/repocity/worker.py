"""Builds one city in a separate process: python -m repocity.worker owner/name result.json.gz

Progress goes to stdout as JSON lines. A separate process can be killed without touching the server.
"""

import gzip
import json
import sys
import tempfile
from pathlib import Path

from .analyzer import analyze
from .errors import RepoCityError
from .source import clone


def report(**event: object) -> None:
    print(json.dumps(event, ensure_ascii=False), flush=True)


def report_progress(stage: str, share: float) -> None:
    report(stage=stage, percent=round(share * 100))


def build(repo: str, target: Path) -> None:
    with tempfile.TemporaryDirectory(prefix="repocity-", ignore_cleanup_errors=True) as folder:
        path = Path(folder) / "repo.git"
        report_progress("clone", 0)
        clone(repo, path, lambda share: report_progress("clone", share))
        city = analyze(path, repo, report_progress)
    data = json.dumps(city, ensure_ascii=False, separators=(",", ":")).encode()
    target.write_bytes(gzip.compress(data, compresslevel=6))


def main() -> None:
    repo, target = sys.argv[1:]
    try:
        build(repo, Path(target))
    except RepoCityError as error:
        report(error=error.code)
        sys.exit(1)


if __name__ == "__main__":
    main()
