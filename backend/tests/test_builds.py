import asyncio

import pytest

from repocity import builds
from repocity.builds import BuildQueue, CityCache, QueueFull, RateLimiter


class SlowQueue(BuildQueue):
    """A queue where a build waits for a signal instead of running the worker."""

    def __init__(self) -> None:
        super().__init__(CityCache(), parallel=1)
        self.built: list[str] = []
        self.finish = asyncio.Event()

    async def _build(self, job):
        self.built.append(job.repo)
        job.update({"stage": "clone", "percent": 0})
        await self.finish.wait()
        return {"ready": True}


async def settle() -> None:
    for _ in range(5):
        await asyncio.sleep(0)


async def watch_to_end(job) -> dict:
    return [event async for event in job.watch()][-1]


def test_same_repo_is_built_once():
    async def scenario():
        queue = SlowQueue()
        first, second = queue.join("o/r"), queue.join("O/R")
        await settle()
        queue.finish.set()
        assert first is second
        assert await asyncio.gather(watch_to_end(first), watch_to_end(second)) == [{"ready": True}] * 2
        assert queue.built == ["o/r"]

    asyncio.run(scenario())


def test_waiting_jobs_know_their_position():
    async def scenario():
        queue = SlowQueue()
        jobs = [queue.join(f"o/{i}") for i in range(3)]
        await settle()
        assert [job.event for job in jobs] == [
            {"stage": "clone", "percent": 0},
            {"stage": "queue", "position": 0},
            {"stage": "queue", "position": 1},
        ]
        queue.leave(jobs[1])
        await settle()
        assert jobs[2].event == {"stage": "queue", "position": 0}

    asyncio.run(scenario())


def test_abandoned_build_frees_the_slot():
    async def scenario():
        queue = SlowQueue()
        abandoned, next_job = queue.join("o/a"), queue.join("o/b")
        await settle()
        queue.leave(abandoned)
        await settle()
        assert next_job.event["stage"] == "clone"

    asyncio.run(scenario())


def test_queue_is_limited(monkeypatch):
    monkeypatch.setattr(builds, "MAX_WAITING", 2)

    async def scenario():
        queue = SlowQueue()
        queue.join("o/running")
        await settle()
        queue.join("o/a")
        queue.join("o/b")
        with pytest.raises(QueueFull):
            queue.join("o/c")

    asyncio.run(scenario())


def test_slow_build_times_out(monkeypatch):
    monkeypatch.setattr(builds, "BUILD_SECONDS", 0.01)

    async def scenario():
        assert "error" in await watch_to_end(SlowQueue().join("o/r"))

    asyncio.run(scenario())


def test_rate_limiter(monkeypatch):
    now = 0.0
    monkeypatch.setattr(builds.time, "monotonic", lambda: now)
    limiter = RateLimiter(limit=2, window=60)
    assert [limiter.allow("a"), limiter.allow("a"), limiter.allow("a")] == [True, True, False]
    assert limiter.allow("b")
    now = 61
    assert limiter.allow("a")


def test_cache_expires_and_evicts(monkeypatch):
    now = 0.0
    monkeypatch.setattr(builds.time, "monotonic", lambda: now)
    cache = CityCache(limit=2, ttl=60)
    for name in "abc":
        cache.put(f"o/{name}", name.encode())
    assert [cache.get("o/a"), cache.get("O/C")] == [None, b"c"]
    now = 61
    assert cache.get("o/c") is None
