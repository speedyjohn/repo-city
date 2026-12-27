import pytest

from repocity.errors import RepoCityError
from repocity.source import parse_repo


@pytest.mark.parametrize(
    "link",
    [
        "https://github.com/some-user/my.repo",
        "http://www.github.com/some-user/my.repo.git",
        "  github.com/some-user/my.repo/  ",
        "some-user/my.repo",
        "https://github.com/some-user/my.repo/tree/main/src?tab=readme#top",
    ],
)
def test_links(link):
    assert parse_repo(link) == "some-user/my.repo"


@pytest.mark.parametrize(
    "link",
    [
        "",
        "repo",
        "user/..",
        "https://gitlab.com/user/repo",
        "https://github.com.evil.io/user/repo",
        "file:///etc/passwd",
        "--upload-pack=x/repo",
        "git@github.com:user/repo",
        "https://github.com/user/repo\n--config",
    ],
)
def test_other_addresses_are_rejected(link):
    with pytest.raises(RepoCityError):
        parse_repo(link)
