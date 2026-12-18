#!/bin/sh
set -eu
cd "$(dirname "$0")/.."
if [ ! -f sketchsync.jar ]; then
  echo "Run sh scripts/rebuild.sh first to build SketchSync." >&2
  exit 1
fi
umask 077
if [ ! -f .env ]; then
  password=$(openssl rand -hex 32)
  printf 'SKETCHSYNC_DB_PASSWORD=%s\n' "$password" > .env
fi
docker compose up -d
echo "Once the app is ready, open http://localhost:8080 (default port)."
echo "Run docker compose logs -f app to follow startup. Run docker compose stop to stop."
