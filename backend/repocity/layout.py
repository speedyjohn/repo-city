"""City layout: folders become districts, files become lots (squarified treemap)."""

from dataclasses import dataclass, field

Rect = tuple[float, float, float, float]  # x, z, width, depth


@dataclass
class District:
    path: str
    depth: int
    rect: Rect


@dataclass
class Node:
    path: str
    weight: float = 0.0
    file: int | None = None
    children: dict[tuple[bool, str], "Node"] = field(default_factory=dict)


def layout(paths: list[str], weights: list[float], size: float) -> tuple[list[Rect], list[District]]:
    """Places files in a square with the given side, centred at zero."""
    files: list[Rect] = [(0.0, 0.0, 0.0, 0.0)] * len(paths)
    districts: list[District] = []

    def place(node: Node, rect: Rect, depth: int) -> None:
        node = _skip_single_folders(node)
        if depth:
            districts.append(District(node.path, depth, rect))
        margin = min(max(0.35, 1.7 - 0.4 * depth), min(rect[2:]) * 0.08)
        children = sorted(node.children.values(), key=lambda child: (-child.weight, child.path))
        cells = squarify([child.weight for child in children], _inset(rect, margin))
        for child, cell in zip(children, cells, strict=True):
            if child.file is not None:
                files[child.file] = cell
            else:
                street = min(0.5 if depth else 1.1, min(cell[2:]) * 0.05)
                place(child, _inset(cell, street), depth + 1)

    place(_build_tree(paths, weights), (-size / 2, -size / 2, size, size), 0)
    return files, districts


def _build_tree(paths: list[str], weights: list[float]) -> Node:
    root = Node("")
    for i, (path, weight) in enumerate(zip(paths, weights, strict=True)):
        node, parts = root, path.split("/")
        for depth, part in enumerate(parts, 1):
            # A file and a folder may have shared a name at different times, so the key tells them apart.
            key = (depth == len(parts), part)
            node = node.children.setdefault(key, Node("/".join(parts[:depth])))
            node.weight += weight
        node.file = i
    return root


def _skip_single_folders(node: Node) -> Node:
    """Collapses chains like src/main/java into one district."""
    while len(node.children) == 1:
        child = next(iter(node.children.values()))
        if child.file is not None:
            break
        node = child
    return node


def _inset(rect: Rect, margin: float) -> Rect:
    x, z, width, depth = rect
    return x + margin, z + margin, width - 2 * margin, depth - 2 * margin


def squarify(weights: list[float], rect: Rect) -> list[Rect]:
    """Splits a rectangle in proportion to the weights, which must be in descending order."""
    x, z, width, depth = rect
    scale = width * depth / sum(weights)
    areas = [weight * scale for weight in weights]
    cells: list[Rect] = []
    while len(cells) < len(areas):
        side = min(width, depth)
        row = _pick_row(areas[len(cells) :], side)
        thickness = sum(row) / side
        offset = 0.0
        for area in row:
            length = area / thickness
            if width >= depth:
                cells.append((x, z + offset, thickness, length))
            else:
                cells.append((x + offset, z, length, thickness))
            offset += length
        if width >= depth:
            x, width = x + thickness, width - thickness
        else:
            z, depth = z + thickness, depth - thickness
    return cells


def _pick_row(areas: list[float], side: float) -> list[float]:
    """Fills a row for as long as its cells keep getting closer to squares."""
    total, worst = 0.0, float("inf")
    for i, area in enumerate(areas):
        total += area
        ratio = max(side**2 * areas[0] / total**2, total**2 / (side**2 * area))
        if ratio > worst:
            return areas[:i]
        worst = ratio
    return areas
