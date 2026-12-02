# GriefBridge API
# Build:  docker build -t griefbridge-api apps/api
# Run:    docker run --env-file apps/api/.env -p 8000:8000 griefbridge-api
# Works on Railway, Render, Fly.io and similar: they set $PORT, which is used below.

FROM python:3.12-slim

# LOCAL_STORAGE_ENABLED=false: a container's disk is usually wiped on redeploy, so originals
# aren't kept there. Set the R2_* variables to keep them.
ENV PYTHONDONTWRITEBYTECODE=1 \
    PYTHONUNBUFFERED=1 \
    PIP_NO_CACHE_DIR=1 \
    PIP_DISABLE_PIP_VERSION_CHECK=1 \
    PORT=8000 \
    LOCAL_STORAGE_ENABLED=false


WORKDIR /app

COPY requirements.txt .
RUN pip install -r requirements.txt

COPY . .

# Run as an unprivileged user.
RUN useradd --create-home --uid 10001 griefbridge && chown -R griefbridge /app
USER griefbridge

EXPOSE 8000

HEALTHCHECK --interval=30s --timeout=5s --start-period=20s --retries=3 \
  CMD python -c "import os, urllib.request; urllib.request.urlopen(f'http://127.0.0.1:{os.environ.get(\"PORT\", \"8000\")}/health', timeout=4)"

# Bring the database up to date before serving, so a deploy never runs on an old schema.
CMD ["sh", "-c", "python -m alembic upgrade head && exec uvicorn app.main:app --host 0.0.0.0 --port ${PORT} --proxy-headers"]
