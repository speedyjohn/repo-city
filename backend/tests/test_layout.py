from itertools import combinations

import pytest

from repocity.layout import layout, squarify

EPSILON = 1e-6


def overlap(a, b) -> bool:
    return all(a[i] + a[i + 2] > b[i] + EPSILON and b[i] + b[i + 2] > a[i] + EPSILON for i in (0, 1))


def test_squarify_fills_the_whole_rect():
    cells = squarify([9, 5, 3, 2, 1], (0, 0, 10, 4))
    areas = [width * depth for _, _, width, depth in cells]
    assert areas == pytest.approx([18, 10, 6, 4, 2])


def test_buildings_stay_inside_and_never_overlap():
    paths = [f"d{i % 7}/s{i % 3}/f{i}.py" for i in range(200)] + ["root.py", "x", "x/y.py"]
    rects, _ = layout(paths, [1 + i % 11 for i in range(len(paths))], size=100)

    for x, z, width, depth in rects:
        assert width > 0
        assert depth > 0
        assert min(x, z) >= -50
        assert max(x + width, z + depth) <= 50 + EPSILON
    assert not any(overlap(a, b) for a, b in combinations(rects, 2))


def test_single_folder_chain_becomes_one_district():
    _, districts = layout(["src/main/java/a.java", "src/main/java/b.java", "x.md"], [1, 1, 1], size=10)
    assert [district.path for district in districts] == ["src/main/java"]
