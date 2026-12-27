import gzip
import json
import os
from collections.abc import AsyncIterator
from pathlib import Path

from fastapi import FastAPI, HTTPException, Request, Response
from fastapi.responses import FileResponse, StreamingResponse

from .builds import CACHE_SECONDS, BuildQueue, CityCache, Job, QueueFull, RateLimiter
from .errors import RepoCityError
from .source import parse_repo

FRONTEND = Path(__file__).parents[2] / "frontend" / "dist"

app = FastAPI(title="Repo City", docs_url=None, redoc_url=None, openapi_url=None)
cache = CityCache()
queue = BuildQueue(cache)
limiter = RateLimiter()


@app.get("/api/city/{repo:path}")
async def get_city(repo: str) -> Response:
    """A finished city. If there is none yet, the frontend asks /api/build for it."""
    city = cache.get(_parse(repo))
    if city is None:
        raise HTTPException(404, "Этот город ещё не построен.", {"Cache-Control": "no-store"})
    headers = {
        "Content-Encoding": "gzip",
        "Cache-Control": "public, max-age=0, must-revalidate",
        "CDN-Cache-Control": f"public, s-maxage={CACHE_SECONDS}",
    }
    return Response(city, media_type="application/json", headers=headers)


@app.get("/api/build/{repo:path}")
async def build_city(repo: str, request: Request) -> StreamingResponse:
    """Build progress as JSON lines. The last line holds the city or an error."""
    name = _parse(repo)
    if not limiter.allow(_address(request)):
        raise HTTPException(429, "Слишком много городов подряд. Подожди 10 минут и попробуй снова.")
    try:
        job = queue.join(name)
    except QueueFull:
        raise HTTPException(503, "Очередь на строительство заполнена. Попробуй через пару минут.") from None
    headers = {"Cache-Control": "no-store", "X-Accel-Buffering": "no"}
    return StreamingResponse(_stream(job), media_type="application/x-ndjson", headers=headers)


async def _stream(job: Job) -> AsyncIterator[bytes]:
    try:
        async for event in job.watch():
            if "ready" in event:
                yield b'{"city":' + gzip.decompress(cache.get(job.repo)) + b"}\n"
            else:
                yield json.dumps(event, ensure_ascii=False).encode() + b"\n"
    finally:
        queue.leave(job)


def _parse(repo: str) -> str:
    try:
        return parse_repo(repo)
    except RepoCityError as error:
        raise HTTPException(422, str(error)) from error


def _address(request: Request) -> str:
    # Only trustworthy behind the Vercel proxy, which overwrites this header.
    if os.environ.get("VERCEL") and (forwarded := request.headers.get("x-forwarded-for")):
        return forwarded.split(",")[0].strip()
    return request.client.host if request.client else "unknown"


if FRONTEND.is_dir():
    # Locally the server hosts the frontend itself, on Vercel the CDN does it.
    @app.get("/{path:path}", include_in_schema=False)
    async def frontend(path: str) -> FileResponse:
        file = (FRONTEND / path).resolve()
        is_asset = file.is_relative_to(FRONTEND.resolve()) and file.is_file()
        return FileResponse(file if is_asset else FRONTEND / "index.html")
