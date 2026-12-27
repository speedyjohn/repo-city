"""Build queue, cache of finished cities and per-address rate limit."""

import asyncio
import json
import os
import signal
import sys
import tempfile
import time
from collections import OrderedDict, defaultdict, deque
from collections.abc import AsyncIterator
from pathlib import Path

PARALLEL_BUILDS = 2
MAX_WAITING = 20
BUILD_SECONDS = 270  # Vercel drops a request after 300 seconds
CACHE_SECONDS = 3600
CACHED_CITIES = 40

Event = dict[str, object]


class CityCache:
    def __init__(self, limit: int = CACHED_CITIES, ttl: float = CACHE_SECONDS) -> None:
        self._limit, self._ttl = limit, ttl
        self._cities: OrderedDict[str, tuple[float, bytes]] = OrderedDict()

    def get(self, repo: str) -> bytes | None:
        saved_at, city = self._cities.get(repo.lower(), (0.0, None))
        if city is None or time.monotonic() - saved_at > self._ttl:
            return None
        self._cities.move_to_end(repo.lower())
        return city

    def put(self, repo: str, city: bytes) -> None:
        self._cities[repo.lower()] = (time.monotonic(), city)
        self._cities.move_to_end(repo.lower())
        while len(self._cities) > self._limit:
            self._cities.popitem(last=False)


class RateLimiter:
    """Sliding window: at most `limit` requests per address in `window` seconds."""

    def __init__(self, limit: int = 10, window: float = 600) -> None:
        self._limit, self._window = limit, window
        self._hits: defaultdict[str, deque[float]] = defaultdict(deque)

    def allow(self, address: str) -> bool:
        now = time.monotonic()
        for key in [key for key, hits in self._hits.items() if now - hits[-1] > self._window]:
            del self._hits[key]
        hits = self._hits[address]
        while hits and now - hits[0] > self._window:
            hits.popleft()
        if len(hits) >= self._limit:
            return False
        hits.append(now)
        return True


class Job:
    def __init__(self, repo: str) -> None:
        self.repo = repo
        self.event: Event = {"stage": "queue", "position": 0}
        self.watchers = 0
        self.finished = False
        self.task: asyncio.Task | None = None
        self._changed = asyncio.Event()

    def update(self, event: Event, *, finished: bool = False) -> None:
        self.event, self.finished = event, finished
        self._changed.set()
        self._changed = asyncio.Event()

    async def watch(self) -> AsyncIterator[Event]:
        while True:
            changed = self._changed
            yield self.event
            if self.finished:
                return
            await changed.wait()


class QueueFull(Exception):
    pass


class BuildQueue:
    """Identical requests share one build. A build nobody waits for is cancelled."""

    def __init__(self, cache: CityCache, parallel: int = PARALLEL_BUILDS) -> None:
        self._cache = cache
        self._slots = asyncio.Semaphore(parallel)
        self._jobs: dict[str, Job] = {}
        self._waiting: list[Job] = []

    def join(self, repo: str) -> Job:
        key = repo.lower()
        job = self._jobs.get(key)
        if job is None:
            if len(self._waiting) >= MAX_WAITING:
                raise QueueFull
            job = self._jobs[key] = Job(repo)
            self._waiting.append(job)
            self._announce_positions()
            job.task = asyncio.create_task(self._run(key, job))
        job.watchers += 1
        return job

    def leave(self, job: Job) -> None:
        job.watchers -= 1
        if job.watchers == 0 and not job.finished:
            self._jobs.pop(job.repo.lower(), None)
            job.task.cancel()

    async def _run(self, key: str, job: Job) -> None:
        try:
            async with self._slots:
                self._stop_waiting(job)
                async with asyncio.timeout(BUILD_SECONDS):
                    final = await self._build(job)
        except TimeoutError:
            final = {"error": "Не успели построить город за отведённое время, история слишком большая."}
        finally:
            self._stop_waiting(job)
            if self._jobs.get(key) is job:
                del self._jobs[key]
        job.update(final, finished=True)

    async def _build(self, job: Job) -> Event:
        with tempfile.TemporaryDirectory(prefix="repocity-", ignore_cleanup_errors=True) as folder:
            target = Path(folder) / "city.json.gz"
            process = await asyncio.create_subprocess_exec(
                *(sys.executable, "-m", "repocity.worker", job.repo, str(target)),
                stdout=asyncio.subprocess.PIPE,
                env={**os.environ, "TMPDIR": folder},
                start_new_session=True,
            )
            try:
                async for line in process.stdout:
                    event = json.loads(line)
                    if "error" in event:
                        return event
                    job.update(event)
                if await process.wait():
                    return {"error": "Сборка неожиданно прервалась. Попробуй ещё раз."}
            finally:
                await _kill_group(process)
            self._cache.put(job.repo, target.read_bytes())
            return {"ready": True}

    def _stop_waiting(self, job: Job) -> None:
        if job in self._waiting:
            self._waiting.remove(job)
            self._announce_positions()

    def _announce_positions(self) -> None:
        for position, job in enumerate(self._waiting):
            job.update({"stage": "queue", "position": position})


async def _kill_group(process: asyncio.subprocess.Process) -> None:
    """Stops the worker together with the git process it started."""
    if process.returncode is None:
        os.killpg(process.pid, signal.SIGKILL)
        await process.wait()
