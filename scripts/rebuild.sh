#!/bin/sh
set -eu
cd "$(dirname "$0")/.."
(cd frontend && npm ci && npm test && npm run build)
(cd backend && mvn clean package)
cp backend/target/sketchsync.jar .
