#!/usr/bin/env bash
# Actualiza el sitio en el server con la última versión del repo (modo Docker).
set -euo pipefail
cd "$(dirname "$0")/.."
git pull --ff-only
docker compose -f deploy/docker-compose.yml up -d --build
docker image prune -f >/dev/null
echo "Listo: inmoya actualizado."
