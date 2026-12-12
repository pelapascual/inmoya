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
rm -rf .next/standalone
npm run build
rm -rf dist && mkdir -p dist/pkg/sitio
cp -r .next/standalone/. dist/pkg/sitio/
cp -r .next/static dist/pkg/sitio/.next/static
rm -rf dist/pkg/sitio/public && cp -r public dist/pkg/sitio/public
rm -rf dist/pkg/sitio/data dist/pkg/sitio/.next/server/route-cache dist/pkg/sitio/.next/cache
cp deploy/app.js dist/pkg/app.js
# Qué versión es (la muestra el super admin en "Actualizar sitio").
node -e '
const v = { tag: process.env.VERSION_TAG || "local", sha: (process.env.GITHUB_SHA || "").slice(0, 7), mensaje: process.env.VERSION_MSG || "", fecha: new Date().toISOString() };
require("fs").writeFileSync("dist/pkg/sitio/VERSION.json", JSON.stringify(v));
'
(cd dist/pkg && zip -qr ../inmoya-cpanel.zip .)
# El mismo contenido en .tar.gz: es lo que baja el botón "Actualizar sitio" del super admin.
tar -czf dist/inmoya-sitio.tar.gz -C dist/pkg app.js sitio
echo "Listo: dist/inmoya-cpanel.zip ($(du -h dist/inmoya-cpanel.zip | cut -f1))"
