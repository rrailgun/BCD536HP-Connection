#!/bin/sh
set -eu

PROJECT_DIR=$(CDPATH= cd -- "$(dirname -- "$0")/.." && pwd)
DOCKER_BIN=${DOCKER_BIN:-/usr/bin/docker}

# Docker may still be starting when cron runs.
while ! "$DOCKER_BIN" info >/dev/null 2>&1; do
    sleep 5
done

cd "$PROJECT_DIR"
exec "$DOCKER_BIN" compose up -d --no-build
