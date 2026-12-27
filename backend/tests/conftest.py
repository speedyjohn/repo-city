import os
import subprocess
from pathlib import Path

import pytest

DAY = 86_400


class FakeRepo:
    """A temporary repository where every commit is a day later than the previous one."""

    def __init__(self, path: Path) -> None:
        self.path = path
        self.clock = 1_700_000_000
        path.mkdir()
        self.git("init", "-q", "-b", "main")

    def git(self, *args: str, author: str = "Ann") -> None:
        date = f"{self.clock} +0000"
        env = os.environ | {
            "GIT_AUTHOR_NAME": author,
            "GIT_AUTHOR_EMAIL": f"{len(author)}@example.com",
            "GIT_AUTHOR_DATE": date,
            "GIT_COMMITTER_NAME": author,
            "GIT_COMMITTER_EMAIL": "ci@example.com",
            "GIT_COMMITTER_DATE": date,
            "GIT_CONFIG_GLOBAL": os.devnull,
        }
        subprocess.run(["git", "-C", self.path, *args], check=True, capture_output=True, env=env)

    def commit(self, files: dict[str, str | bytes | None], author: str = "Ann") -> None:
        """None instead of content deletes the file."""
        for name, content in files.items():
            file = self.path / name
            if content is None:
                file.unlink()
                continue
            file.parent.mkdir(parents=True, exist_ok=True)
            file.write_bytes(content if isinstance(content, bytes) else content.encode())
        self.clock += DAY
        self.git("add", "-A")
        self.git("commit", "-q", "-m", "change", author=author)


@pytest.fixture
def repo(tmp_path: Path) -> FakeRepo:
    return FakeRepo(tmp_path / "repo")
