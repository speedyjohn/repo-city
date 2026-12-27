FROM python:3.13-slim

RUN apt-get update \
    && apt-get install -y --no-install-recommends git ca-certificates \
    && rm -rf /var/lib/apt/lists/*

WORKDIR /app
COPY pyproject.toml ./
COPY repocity ./repocity
RUN pip install --no-cache-dir .

ENV PORT=80
CMD ["sh", "-c", "exec uvicorn repocity.app:app --host 0.0.0.0 --port $PORT"]
