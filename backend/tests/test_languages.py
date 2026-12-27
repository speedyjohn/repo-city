import pytest

from repocity.languages import count_definitions, is_junk, language


@pytest.mark.parametrize(
    ("path", "expected"),
    [("a/b.py", "Python"), ("App.TSX", "TypeScript"), ("Dockerfile", "Shell"), ("LICENSE", "Другое")],
)
def test_language(path, expected):
    assert language(path) == expected


def test_junk_is_matched_by_folder_not_by_name():
    assert is_junk("web/node_modules/a.js")
    assert is_junk("yarn.lock")
    assert not is_junk("src/build.py")


def test_count_definitions():
    java = "public class A {\n  private final int x = f();\n  public void go(int a) {\n  }\n}\n"
    assert count_definitions(java, "Java") == 2
    assert count_definitions("async def a(): pass\nclass B: pass\n", "Python") == 2
    assert count_definitions("def a(): pass\n", "SQL") == 0
