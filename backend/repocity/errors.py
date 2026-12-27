from enum import StrEnum


class ErrorCode(StrEnum):
    """Codes the frontend turns into messages in the user's language."""

    INVALID_LINK = "invalid_link"
    NOT_FOUND = "not_found"
    NOT_BUILT = "not_built"
    CLONE_FAILED = "clone_failed"
    CLONE_TOO_SLOW = "clone_too_slow"
    REPO_TOO_BIG = "repo_too_big"
    TOO_MANY_FILES = "too_many_files"
    NO_TEXT_FILES = "no_text_files"
    UNREADABLE_HISTORY = "unreadable_history"
    BUILD_TIMEOUT = "build_timeout"
    BUILD_CRASHED = "build_crashed"
    RATE_LIMITED = "rate_limited"
    QUEUE_FULL = "queue_full"


class RepoCityError(Exception):
    def __init__(self, code: ErrorCode) -> None:
        super().__init__(code)
        self.code = code
