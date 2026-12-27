import json

import pytest
from fastapi.testclient import TestClient

from repocity import app as web
from repocity import worker
from repocity.builds import BuildQueue, CityCache, RateLimiter
from repocity.errors import ErrorCode


@pytest.fixture
def client(repo, tmp_path, monkeypatch):
    """A server that builds from a local repository instead of cloning from GitHub."""
    repo.commit({"a.py": "1\n"})
    city = tmp_path / "city.json.gz"
    monkeypatch.setattr(
        worker, "clone", lambda name, target, _: repo.git("clone", "--bare", ".", str(target))
    )
    worker.build("o/r", city)

    class LocalQueue(BuildQueue):
        async def _build(self, job):
            job.update({"stage": "clone", "percent": 50})
            if job.repo == "o/broken":
                return {"error": ErrorCode.NOT_FOUND}
            cache.put(job.repo, city.read_bytes())
            return {"ready": True}

    cache = CityCache()
    monkeypatch.setattr(web, "cache", cache)
    monkeypatch.setattr(web, "queue", LocalQueue(cache))
    monkeypatch.setattr(web, "limiter", RateLimiter(limit=3))
    return TestClient(web.app)


def last_line(response) -> dict:
    return json.loads(response.text.splitlines()[-1])


def test_city_appears_after_build(client):
    assert client.get("/api/city/o/r").status_code == 404

    built = last_line(client.get("/api/build/https://github.com/o/r"))["city"]
    assert built["files"][0]["path"] == "a.py"

    ready = client.get("/api/city/o/r")
    assert ready.json() == built
    assert "s-maxage" in ready.headers["CDN-Cache-Control"]


def test_missing_city_is_not_cached(client):
    assert client.get("/api/city/o/r").headers["Cache-Control"] == "no-store"


def test_build_error_reaches_the_user(client):
    assert last_line(client.get("/api/build/o/broken")) == {"error": "not_found"}


def test_bad_link(client):
    assert client.get("/api/build/https://gitlab.com/o/r").status_code == 422
    assert client.get("/api/city/nonsense").status_code == 422


def test_too_many_builds_from_one_address(client):
    statuses = [client.get("/api/build/o/r").status_code for _ in range(4)]
    assert statuses == [200, 200, 200, 429]
