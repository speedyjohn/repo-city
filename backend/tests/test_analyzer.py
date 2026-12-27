import pytest

from repocity.analyzer import analyze, pick_snapshots
from repocity.errors import ErrorCode, RepoCityError
from repocity.history import Commit

THIRTY_LINES = "".join(f"line {i}\n" for i in range(30))


def files_of(city: dict) -> dict[str, dict]:
    return {file["path"]: file for file in city["files"]}


def commits_of(file: dict) -> int:
    return sum(file["touches"][1::2])


def test_history_authors_and_deleted_files(repo):
    repo.commit({"src/a.py": "def f():\n    pass\n", "old.py": "x = 1\n"})
    repo.commit({"src/a.py": "def f():\n    pass\n\nclass B:\n    pass\n"}, author="Bob")
    repo.commit({"old.py": None, "имя с пробелом.md": "# Раз\n## Два"})
    city = analyze(repo.path, "o/r")
    files = files_of(city)

    assert files["src/a.py"]["lines"] == [0, 2, 1, 5]
    assert files["src/a.py"]["defs"] == 2
    assert files["old.py"]["lines"] == [0, 1, 2, -1]
    assert files["имя с пробелом.md"]["lines"] == [2, 2]
    assert [snapshot["files"] for snapshot in city["snapshots"]] == [2, 2, 2]
    assert [snapshot["lines"] for snapshot in city["snapshots"]] == [3, 6, 7]
    authors = {city["authors"][author]: count for author, count in files["src/a.py"]["authors"]}
    assert authors == {"Ann": 1, "Bob": 1}


def test_rename_keeps_the_building_and_its_commits(repo):
    repo.commit({"a.py": THIRTY_LINES})
    repo.commit({"a.py": None, "pkg/b.py": THIRTY_LINES})
    repo.commit({"pkg/b.py": THIRTY_LINES + "end\n"})
    files = files_of(analyze(repo.path, "o/r"))

    assert list(files) == ["pkg/b.py"]
    assert files["pkg/b.py"]["lines"] == [0, 30, 2, 31]
    assert commits_of(files["pkg/b.py"]) == 3


def test_old_name_can_be_reused_after_rename(repo):
    repo.commit({"a.py": THIRTY_LINES})
    repo.commit({"a.py": None, "b.py": THIRTY_LINES})
    repo.commit({"a.py": "something else\n"})
    files = files_of(analyze(repo.path, "o/r"))

    assert files["b.py"]["lines"] == [0, 30]
    assert files["a.py"]["lines"] == [2, 1]


def test_merge_is_not_counted_twice(repo):
    repo.commit({"a.py": "1\n"})
    repo.git("checkout", "-q", "-b", "side")
    repo.commit({"b.py": "1\n"})
    repo.git("checkout", "-q", "main")
    repo.commit({"a.py": "1\n2\n"})
    repo.git("merge", "-q", "--no-ff", "-m", "merge", "side")
    city = analyze(repo.path, "o/r")

    assert city["totalCommits"] == 3
    assert commits_of(files_of(city)["b.py"]) == 1


def test_empty_file_is_still_a_building(repo):
    repo.commit({"pkg/__init__.py": "", "a.py": "1\n"})
    city = analyze(repo.path, "o/r")

    assert files_of(city)["pkg/__init__.py"]["lines"] == [0, 0]
    assert city["snapshots"][-1]["files"] == 2


def test_junk_and_binaries_are_skipped(repo):
    repo.commit(
        {
            "a.py": "1\n",
            "package-lock.json": "{}\n",
            "node_modules/x/index.js": "1\n",
            "blob.dat": b"\0\1\2",
            "logo.png": b"PNG",
        }
    )
    assert list(files_of(analyze(repo.path, "o/r"))) == ["a.py"]


def test_repo_without_text_files_is_a_clear_error(repo):
    repo.commit({"logo.png": b"\0"})
    with pytest.raises(RepoCityError, match=ErrorCode.NO_TEXT_FILES):
        analyze(repo.path, "o/r")


def test_progress_only_grows(repo):
    for i in range(5):
        repo.commit({"a.py": "1\n" * (i + 1)})
    events = []
    analyze(repo.path, "o/r", lambda stage, share: events.append((stage, share)))

    assert [stage for stage, _ in events] == sorted((stage for stage, _ in events), key="read layout".index)
    reads = [share for stage, share in events if stage == "read"]
    assert reads == sorted(reads)


def test_snapshots_keep_both_ends():
    commits = [Commit(str(i), i, "", "") for i in range(1000)]
    shas = [commit.sha for commit in pick_snapshots(commits, 100)]

    assert len(set(shas)) == 100
    assert (shas[0], shas[-1]) == ("0", "999")
