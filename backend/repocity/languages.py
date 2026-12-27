"""File language, junk filter and definition counting."""

import re

OTHER = "Другое"

EXTENSIONS = {
    "py": "Python",
    "ipynb": "Notebook",
    "js": "JavaScript",
    "jsx": "JavaScript",
    "mjs": "JavaScript",
    "cjs": "JavaScript",
    "ts": "TypeScript",
    "tsx": "TypeScript",
    "vue": "Vue",
    "svelte": "Svelte",
    "java": "Java",
    "kt": "Kotlin",
    "kts": "Kotlin",
    "dart": "Dart",
    "go": "Go",
    "rs": "Rust",
    "c": "C",
    "h": "C",
    "cpp": "C++",
    "hpp": "C++",
    "cc": "C++",
    "cs": "C#",
    "rb": "Ruby",
    "php": "PHP",
    "swift": "Swift",
    "html": "HTML",
    "css": "CSS",
    "scss": "CSS",
    "sass": "CSS",
    "less": "CSS",
    "md": "Markdown",
    "mdx": "Markdown",
    "rst": "Markdown",
    "sql": "SQL",
    "sh": "Shell",
    "bash": "Shell",
    "json": "Конфиги",
    "yml": "Конфиги",
    "yaml": "Конфиги",
    "toml": "Конфиги",
    "xml": "Конфиги",
    "ini": "Конфиги",
    "cfg": "Конфиги",
    "env": "Конфиги",
    "properties": "Конфиги",
}

JUNK_DIRS = {
    "node_modules",
    "vendor",
    "dist",
    "build",
    ".next",
    ".git",
    "__pycache__",
    "venv",
    ".venv",
    "target",
    ".idea",
    ".vscode",
    "coverage",
    ".dart_tool",
    "pods",
    "third_party",
    "bower_components",
}
JUNK_NAMES = {
    "package-lock.json",
    "yarn.lock",
    "pnpm-lock.yaml",
    "poetry.lock",
    "uv.lock",
    "pipfile.lock",
    "cargo.lock",
    "composer.lock",
    "gemfile.lock",
    "pubspec.lock",
    "go.sum",
    "bun.lock",
    "podfile.lock",
}
JUNK_SUFFIXES = (
    ".min.js",
    ".min.css",
    ".map",
    ".g.dart",
    ".freezed.dart",
    "_pb2.py",
    ".pb.go",
    ".snap",
    ".svg",
    ".png",
    ".jpg",
    ".jpeg",
    ".gif",
    ".webp",
    ".ico",
    ".woff",
    ".woff2",
    ".ttf",
    ".eot",
    ".otf",
    ".pdf",
    ".zip",
    ".jar",
    ".mp4",
    ".mp3",
    ".csv",
    ".sqlite3",
    ".db",
    ".pyc",
    ".lock",
)

_PATTERNS = {
    "Python": r"^[ \t]*(?:async[ \t]+def|def|class)[ \t]+\w",
    "JavaScript": r"\bfunction\b|^[ \t]*(?:export[ \t]+)?(?:default[ \t]+)?class[ \t]+\w|=>",
    "Java": r"\b(?:class|interface|enum|record)[ \t]+[A-Z]\w*"
    r"|^[ \t]+(?:(?:public|private|protected|static|final|abstract|synchronized|default)[ \t]+)+"
    r"[\w<>\[\], ?.]+[ \t]+\w+[ \t]*\(",
    "Dart": r"^[ \t]*(?:abstract[ \t]+)?(?:class|mixin|enum|extension)[ \t]+\w"
    r"|^[ \t]*(?:static[ \t]+)?[\w<>?, ]+[ \t]+\w+\([^;]*\)[ \t]*(?:async[ \t]*)?(?:\{|=>)",
    "Go": r"^func\b|^type[ \t]+\w+[ \t]+(?:struct|interface)",
    "Rust": r"\bfn[ \t]+\w|^[ \t]*(?:pub[ \t]+)?(?:struct|enum|trait|impl)\b",
    "Kotlin": r"\bfun[ \t]+|\b(?:class|object|interface)[ \t]+\w",
    "PHP": r"\bfunction[ \t]+\w|^[ \t]*(?:final[ \t]+|abstract[ \t]+)?class[ \t]+\w",
    "Ruby": r"^[ \t]*(?:def|class|module)[ \t]+\w",
    "Markdown": r"^#{1,6}[ \t]+\S",
}
_PATTERNS |= dict.fromkeys(("TypeScript", "Vue", "Svelte"), _PATTERNS["JavaScript"])
_PATTERNS["C#"] = _PATTERNS["Java"]
DEFINITIONS = {name: re.compile(pattern, re.MULTILINE) for name, pattern in _PATTERNS.items()}


def is_junk(path: str) -> bool:
    *folders, name = path.lower().split("/")
    return name in JUNK_NAMES or name.endswith(JUNK_SUFFIXES) or not JUNK_DIRS.isdisjoint(folders)


def language(path: str) -> str:
    name = path.rsplit("/", 1)[-1].lower()
    if name in ("dockerfile", "makefile"):
        return "Shell"
    _, dot, extension = name.rpartition(".")
    return EXTENSIONS.get(extension, OTHER) if dot else OTHER


def count_definitions(text: str, lang: str) -> int:
    """An estimate based on regular expressions. For Markdown it counts headings."""
    pattern = DEFINITIONS.get(lang)
    return sum(1 for _ in pattern.finditer(text)) if pattern else 0
