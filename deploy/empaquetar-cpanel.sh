#!/usr/bin/env bash
# Arma un .zip listo para subir a un hosting con cPanel (sección "Node.js" / "Setup Node.js App").
# Se compila acá (no en el hosting, que suele tener poca memoria) y se sube ya armado.
# Debe correrse en Linux x64 para que la librería de imágenes (sharp) sea la correcta.
#
# Estructura del zip (se extrae dentro de la carpeta de la aplicación):
#   app.js        → archivo de inicio que usa cPanel
#   sitio/        → el servidor de Next con sus dependencias (sitio/node_modules)
# No hay node_modules en la raíz a propósito: el selector de Node de cPanel (CloudLinux) usa ese nombre para lo suyo.
# Los datos (base y fotos) viven en "datos/", que el zip nunca trae, así que actualizar no los pisa.
set -euo pipefail
cd "$(dirname "$0")/.."
npm ci
npm run build
rm -rf dist && mkdir -p dist/pkg/sitio
cp -r .next/standalone/. dist/pkg/sitio/
cp -r .next/static dist/pkg/sitio/.next/static
cp -r public dist/pkg/sitio/public
rm -rf dist/pkg/sitio/data
cat > dist/pkg/app.js <<'JS'
// Archivo de inicio para cPanel. Guarda los datos fuera de la carpeta del sitio y arranca Next.
const path = require('path');
process.env.NODE_ENV = 'production';
process.env.DATA_DIR = process.env.DATA_DIR || path.join(__dirname, 'datos');
require('./sitio/server.js');
JS
(cd dist/pkg && zip -qr ../inmoya-cpanel.zip .)
echo "Listo: dist/inmoya-cpanel.zip ($(du -h dist/inmoya-cpanel.zip | cut -f1))"
