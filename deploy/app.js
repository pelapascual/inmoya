// Archivo de inicio para cPanel (LiteSpeed o Passenger).
// Arranca Next con un servidor simple que el hosting sabe manejar y anota cualquier error en datos/arranque.log.
// También trae el "actualizador": desde el super admin se baja una versión nueva de GitHub,
// se cambia la carpeta sitio/ (la anterior queda en sitio-anterior/ para volver atrás) y la app se reinicia sola.
// datos/ (base y fotos) nunca se toca.
const path = require('path');
const fs = require('fs');
const http = require('http');
const https = require('https');
const zlib = require('zlib');
const { execFile } = require('child_process');

const BASE = __dirname;
process.env.NODE_ENV = 'production';
process.env.DATA_DIR = process.env.DATA_DIR || path.join(BASE, 'datos');
fs.mkdirSync(process.env.DATA_DIR, { recursive: true });
const logFile = path.join(process.env.DATA_DIR, 'arranque.log');
const log = (m) => { try { fs.appendFileSync(logFile, new Date().toISOString() + ' ' + m + '\n'); } catch {} };
process.on('uncaughtException', (e) => log('Error: ' + (e && e.stack || e)));
process.on('unhandledRejection', (e) => log('Error: ' + (e && e.stack || e)));

// ---------- Actualizador ----------
const SITIO = path.join(BASE, 'sitio');
const ANTERIOR = path.join(BASE, 'sitio-anterior');
const TMP = path.join(BASE, 'actualizacion');
const estadoFile = path.join(process.env.DATA_DIR, 'actualizacion.json');
let ocupado = false;

function estado(e) {
  const v = { ...e, fecha: Date.now() };
  try { fs.writeFileSync(estadoFile, JSON.stringify(v)); } catch {}
  log('Actualización: ' + e.estado + (e.mensaje ? ' · ' + e.mensaje : ''));
}

function bajar(url, dest, saltos = 6, sinToken = false) {
  return new Promise((ok, mal) => {
    const u = new URL(url);
    const headers = { 'User-Agent': 'inmoya-actualizador', Accept: 'application/octet-stream' };
    // Si el repositorio es privado se usa un token de solo lectura, y solo se manda a GitHub.
    if (!sinToken && process.env.GITHUB_TOKEN && /(^|\.)github\.com$/.test(u.hostname)) headers.Authorization = 'Bearer ' + process.env.GITHUB_TOKEN;
    https.get(u, { headers }, (r) => {
      if (r.statusCode >= 300 && r.statusCode < 400 && r.headers.location) {
        r.resume();
        if (!saltos) return mal(new Error('Demasiadas redirecciones'));
        return bajar(new URL(r.headers.location, u).toString(), dest, saltos - 1, sinToken).then(ok, mal);
      }
      // Token vencido o mal copiado: se reintenta sin token (sirve si el repositorio es público).
      if ((r.statusCode === 401 || r.statusCode === 403) && headers.Authorization) { r.resume(); return bajar(url, dest, saltos, true).then(ok, mal); }
      if (r.statusCode !== 200) { r.resume(); return mal(new Error('GitHub respondió ' + r.statusCode)); }
      const f = fs.createWriteStream(dest);
      r.pipe(f);
      f.on('finish', () => f.close(() => ok()));
      f.on('error', mal);
      r.on('error', mal);
    }).on('error', mal);
  });
}

// Descomprime un .tar.gz: primero con el "tar" del servidor, y si no está, con un lector propio.
function destarar(archivo, destino) {
  return new Promise((ok) => {
    execFile('tar', ['-xzf', archivo, '-C', destino], { timeout: 5 * 60 * 1000 }, (err) => {
      if (!err) return ok();
      log('tar no disponible (' + err.message + '), uso el lector propio');
      ok(destararJS(archivo, destino));
    });
  });
}
function destararJS(archivo, destino) {
  const buf = zlib.gunzipSync(fs.readFileSync(archivo));
  let off = 0, nombreLargo = null, pax = null;
  const str = (a, b) => buf.toString('utf8', a, b).replace(/\0.*$/s, '');
  while (off + 512 <= buf.length) {
    const h = buf.subarray(off, off + 512);
    if (h.every((x) => x === 0)) break;
    const tam = parseInt(str(off + 124, off + 136).trim() || '0', 8);
    const tipo = String.fromCharCode(h[156] || 48);
    let nombre = str(off, off + 100);
    const prefijo = str(off + 345, off + 500);
    if (prefijo) nombre = prefijo + '/' + nombre;
    const datos = off + 512;
    off = datos + Math.ceil(tam / 512) * 512;
    if (tipo === 'L') { nombreLargo = str(datos, datos + tam); continue; }
    if (tipo === 'x') { const m = buf.toString('utf8', datos, datos + tam).match(/\d+ path=([^\n]+)\n/); pax = m ? m[1] : null; continue; }
    if (tipo === 'g') continue;
    if (pax) nombre = pax; else if (nombreLargo) nombre = nombreLargo;
    pax = nombreLargo = null;
    const dest = path.resolve(destino, nombre);
    if (!dest.startsWith(path.resolve(destino) + path.sep)) continue; // nunca fuera de la carpeta
    if (tipo === '5') fs.mkdirSync(dest, { recursive: true });
    else if (tipo === '2') { fs.mkdirSync(path.dirname(dest), { recursive: true }); try { fs.symlinkSync(str(datos - 512 + 157, datos - 512 + 257), dest); } catch {} }
    else if (tipo === '0' || tipo === '7') { fs.mkdirSync(path.dirname(dest), { recursive: true }); fs.writeFileSync(dest, buf.subarray(datos, datos + tam)); }
  }
}

// Descomprime un .zip: primero con "unzip" del servidor, y si no está, con un lector propio (zip normal, sin cifrar).
function deszipar(archivo, destino) {
  return new Promise((ok) => {
    execFile('unzip', ['-q', '-o', archivo, '-d', destino], { timeout: 5 * 60 * 1000 }, (err) => {
      if (!err) return ok();
      log('unzip no disponible (' + err.message + '), uso el lector propio');
      ok(deszipJS(archivo, destino));
    });
  });
}
function deszipJS(archivo, destino) {
  const buf = fs.readFileSync(archivo);
  let eocd = -1;
  for (let i = buf.length - 22; i >= Math.max(0, buf.length - 66000); i--) if (buf.readUInt32LE(i) === 0x06054b50) { eocd = i; break; }
  if (eocd < 0) throw new Error('El archivo no es un zip válido');
  const total = buf.readUInt16LE(eocd + 10);
  let p = buf.readUInt32LE(eocd + 16);
  const raiz = path.resolve(destino);
  for (let n = 0; n < total; n++) {
    if (buf.readUInt32LE(p) !== 0x02014b50) throw new Error('Zip dañado');
    const metodo = buf.readUInt16LE(p + 10), comp = buf.readUInt32LE(p + 20);
    const ln = buf.readUInt16LE(p + 28), le = buf.readUInt16LE(p + 30), lc = buf.readUInt16LE(p + 32);
    const local = buf.readUInt32LE(p + 42);
    const nombre = buf.toString('utf8', p + 46, p + 46 + ln);
    p += 46 + ln + le + lc;
    const dest = path.resolve(raiz, nombre);
    if (!dest.startsWith(raiz + path.sep)) continue; // nunca fuera de la carpeta
    if (nombre.endsWith('/')) { fs.mkdirSync(dest, { recursive: true }); continue; }
    const ini = local + 30 + buf.readUInt16LE(local + 26) + buf.readUInt16LE(local + 28);
    const datos = buf.subarray(ini, ini + comp);
    fs.mkdirSync(path.dirname(dest), { recursive: true });
    if (metodo === 0) fs.writeFileSync(dest, datos);
    else if (metodo === 8) fs.writeFileSync(dest, zlib.inflateRawSync(datos));
    else throw new Error('Formato de zip no soportado');
  }
}

/** Revisa que un zip no tenga rutas raras antes de descomprimirlo (con unzip del sistema). */
function revisarZip(archivo) {
  const buf = fs.readFileSync(archivo);
  let eocd = -1;
  for (let i = buf.length - 22; i >= Math.max(0, buf.length - 66000); i--) if (buf.readUInt32LE(i) === 0x06054b50) { eocd = i; break; }
  if (eocd < 0) throw new Error('El archivo no es un zip válido');
  const total = buf.readUInt16LE(eocd + 10);
  let p = buf.readUInt32LE(eocd + 16), app = false, sitio = false;
  for (let n = 0; n < total; n++) {
    if (buf.readUInt32LE(p) !== 0x02014b50) throw new Error('Zip dañado');
    const ln = buf.readUInt16LE(p + 28), le = buf.readUInt16LE(p + 30), lc = buf.readUInt16LE(p + 32);
    const nombre = buf.toString('utf8', p + 46, p + 46 + ln);
    p += 46 + ln + le + lc;
    if (nombre.startsWith('/') || nombre.split(/[\\/]/).includes('..')) throw new Error('El zip trae rutas no permitidas');
    if (/^datos(\/|$)/.test(nombre)) throw new Error('El zip no puede traer la carpeta datos/');
    if (nombre === 'app.js') app = true;
    if (nombre === 'sitio/.next/required-server-files.json') sitio = true;
  }
  if (!app || !sitio) throw new Error('El zip no parece del sitio: tiene que traer app.js y la carpeta sitio/');
}

function reiniciar() {
  // Passenger y LiteSpeed reinician la app cuando cambia tmp/restart.txt; además salimos y el hosting la levanta en el próximo pedido.
  try { fs.mkdirSync(path.join(BASE, 'tmp'), { recursive: true }); fs.writeFileSync(path.join(BASE, 'tmp', 'restart.txt'), String(Date.now())); } catch {}
  setTimeout(() => process.exit(0), 1500);
}

async function instalar(prep, version) {
  if (ocupado) throw new Error('Ya hay una actualización en curso');
  ocupado = true;
  try {
    fs.rmSync(TMP, { recursive: true, force: true });
    fs.mkdirSync(TMP, { recursive: true });
    await prep(TMP);
    if (!fs.existsSync(path.join(TMP, 'sitio', '.next', 'required-server-files.json'))) throw new Error('El paquete no trae el sitio completo');
    fs.rmSync(ANTERIOR, { recursive: true, force: true });
    fs.renameSync(SITIO, ANTERIOR);
    fs.renameSync(path.join(TMP, 'sitio'), SITIO);
    const nuevoApp = path.join(TMP, 'app.js');
    if (fs.existsSync(nuevoApp)) {
      fs.copyFileSync(path.join(BASE, 'app.js'), path.join(BASE, 'app-anterior.js'));
      fs.copyFileSync(nuevoApp, path.join(BASE, 'app.js'));
    }
    fs.rmSync(TMP, { recursive: true, force: true });
    estado({ estado: 'listo', version, mensaje: 'Instalada. Reiniciando…' });
    reiniciar();
  } catch (e) {
    estado({ estado: 'error', version, mensaje: String(e && e.message || e) });
    fs.rmSync(TMP, { recursive: true, force: true });
    ocupado = false;
    throw e;
  }
}

/** Baja una versión de GitHub (.tar.gz) y la instala. */
function actualizar(url, version) {
  estado({ estado: 'bajando', version });
  return instalar(async (dir) => {
    const tgz = path.join(dir, 'version.tar.gz');
    await bajar(url, tgz);
    estado({ estado: 'instalando', version });
    await destarar(tgz, dir);
    fs.rmSync(tgz, { force: true });
  }, version);
}

/** Instala un zip subido desde el super admin (ya guardado en disco). */
function instalarZip(archivo, nombre) {
  const version = 'zip ' + (nombre || '').slice(0, 60);
  estado({ estado: 'instalando', version });
  return instalar(async (dir) => {
    revisarZip(archivo);
    await deszipar(archivo, dir);
    fs.rmSync(archivo, { force: true });
    if (!fs.existsSync(path.join(dir, 'app.js'))) throw new Error('El zip no trae app.js en la raíz');
    fs.rmSync(path.join(dir, 'datos'), { recursive: true, force: true }); // nunca se toca datos/
  }, version).finally(() => fs.rmSync(archivo, { force: true }));
}

function volverAtras() {
  if (ocupado) throw new Error('Hay una actualización en curso');
  if (!fs.existsSync(path.join(ANTERIOR, '.next', 'required-server-files.json'))) throw new Error('No hay una versión anterior guardada');
  ocupado = true;
  const aux = path.join(BASE, 'sitio-cambio');
  fs.rmSync(aux, { recursive: true, force: true });
  fs.renameSync(SITIO, aux);
  fs.renameSync(ANTERIOR, SITIO);
  fs.renameSync(aux, ANTERIOR); // la que estaba queda guardada: se puede volver a cambiar
  const appAnt = path.join(BASE, 'app-anterior.js');
  if (fs.existsSync(appAnt)) {
    const actual = fs.readFileSync(path.join(BASE, 'app.js'));
    fs.copyFileSync(appAnt, path.join(BASE, 'app.js'));
    fs.writeFileSync(appAnt, actual);
  }
  estado({ estado: 'listo', mensaje: 'Volviste a la versión anterior. Reiniciando…' });
  reiniciar();
}

function leerVersion(dir) {
  try { return JSON.parse(fs.readFileSync(path.join(dir, 'VERSION.json'), 'utf8')); } catch { return null; }
}

globalThis.__inmoyaActualizador = {
  actualizar,
  instalarZip,
  carpetaSubida: path.join(BASE, 'subida'),
  volverAtras,
  reiniciar,
  info: () => ({
    actual: leerVersion(SITIO),
    anterior: fs.existsSync(ANTERIOR) ? leerVersion(ANTERIOR) || { tag: 'sin dato' } : null,
    estado: (() => { try { return JSON.parse(fs.readFileSync(estadoFile, 'utf8')); } catch { return null; } })(),
    ocupado,
  }),
};

// ---------- Arranque ----------
process.chdir(SITIO);
const { config } = require('./sitio/.next/required-server-files.json');
process.env.__NEXT_PRIVATE_STANDALONE_CONFIG = JSON.stringify(config);
const next = require('./sitio/node_modules/next');
const port = process.env.PORT || 3000;
// Next necesita saber el puerto real para resolver sus propias redirecciones.
const app = next({ dev: false, dir: SITIO, conf: config, hostname: 'localhost', port: Number(port) || undefined });
const handle = app.getRequestHandler();
app.prepare().then(() => {
  http.createServer((req, res) => handle(req, res)).listen(port, () => log('inmoya arrancó (Node ' + process.version + ')'));
}).catch((e) => { log('No pudo arrancar: ' + (e && e.stack || e)); process.exit(1); });
