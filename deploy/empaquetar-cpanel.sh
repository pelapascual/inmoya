#!/usr/bin/env bash
# Arma un .zip listo para subir a un hosting con cPanel ("Setup Node.js App").
# Se compila acá (no en el hosting, que suele tener poca memoria) y se sube ya armado.
# Debe correrse en Linux x64 para que la librería de imágenes (sharp) sea la correcta.
set -euo pipefail
cd "$(dirname "$0")/.."
npm ci
npm run build
rm -rf dist && mkdir -p dist/inmoya
cp -r .next/standalone/. dist/inmoya/
cp -r .next/static dist/inmoya/.next/static
cp -r public dist/inmoya/public
# cPanel/Passenger busca app.js por defecto: lo apuntamos al server de Next.
echo "require('./server.js');" > dist/inmoya/app.js
(cd dist && zip -qr inmoya-cpanel.zip inmoya)
echo "Listo: dist/inmoya-cpanel.zip ($(du -h dist/inmoya-cpanel.zip | cut -f1))"
