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
cp -r public dist/pkg/sitio/public
rm -rf dist/pkg/sitio/data dist/pkg/sitio/.next/server/route-cache dist/pkg/sitio/.next/cache
cat > dist/pkg/app.js <<'JS'
// Archivo de inicio para cPanel (LiteSpeed o Passenger).
// Arranca Next con un servidor simple que el hosting sabe manejar y anota cualquier error en datos/arranque.log.
const path = require('path');
const fs = require('fs');
const http = require('http');
process.env.NODE_ENV = 'production';
process.env.DATA_DIR = process.env.DATA_DIR || path.join(__dirname, 'datos');
fs.mkdirSync(process.env.DATA_DIR, { recursive: true });
const logFile = path.join(process.env.DATA_DIR, 'arranque.log');
const log = (m) => { try { fs.appendFileSync(logFile, new Date().toISOString() + ' ' + m + '\n'); } catch {} };
process.on('uncaughtException', (e) => log('Error: ' + (e && e.stack || e)));
process.on('unhandledRejection', (e) => log('Error: ' + (e && e.stack || e)));

const dir = path.join(__dirname, 'sitio');
process.chdir(dir);
const { config } = require('./sitio/.next/required-server-files.json');
process.env.__NEXT_PRIVATE_STANDALONE_CONFIG = JSON.stringify(config);
const next = require('./sitio/node_modules/next');
const app = next({ dev: false, dir, conf: config });
const handle = app.getRequestHandler();
const port = process.env.PORT || 3000;
app.prepare().then(() => {
  http.createServer((req, res) => handle(req, res)).listen(port, () => log('inmoya arrancó (Node ' + process.version + ')'));
}).catch((e) => { log('No pudo arrancar: ' + (e && e.stack || e)); process.exit(1); });
JS
(cd dist/pkg && zip -qr ../inmoya-cpanel.zip .)
echo "Listo: dist/inmoya-cpanel.zip ($(du -h dist/inmoya-cpanel.zip | cut -f1))"
