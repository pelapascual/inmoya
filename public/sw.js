// Service worker de inmoya: app instalable, arranque rápido, modo sin conexión y notificaciones push.
const V = 'iy-v1';
const STATIC = V + '-static';
const PAGES = V + '-pages';
const OFFLINE = '/offline.html';
const PRIVATE = /^\/(panel|gestion|admin|entrar|sumate|api)(\/|$)/;

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(STATIC).then((c) => c.addAll([OFFLINE, '/icons/app-192.png', '/brand/isotipo.svg'])).then(() => self.skipWaiting()));
});

self.addEventListener('activate', (e) => {
  e.waitUntil(
    caches.keys().then((keys) => Promise.all(keys.filter((k) => !k.startsWith(V)).map((k) => caches.delete(k)))).then(() => self.clients.claim()),
  );
});

async function trim(name, max) {
  const c = await caches.open(name);
  const keys = await c.keys();
  for (let i = 0; i < keys.length - max; i++) await c.delete(keys[i]);
}

self.addEventListener('fetch', (e) => {
  const req = e.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.origin !== location.origin) return;

  // Archivos que nunca cambian (código, fotos, íconos): primero la copia guardada.
  if (/^\/(_next\/static|media|icons|brand)\//.test(url.pathname)) {
    e.respondWith(
      caches.match(req).then(
        (hit) =>
          hit ||
          fetch(req).then((res) => {
            if (res.ok) {
              const copy = res.clone();
              caches.open(STATIC).then((c) => c.put(req, copy)).then(() => trim(STATIC, 400));
            }
            return res;
          }),
      ),
    );
    return;
  }

  // Páginas: siempre la versión nueva; sin conexión, la última que se vio o el aviso.
  if (req.mode === 'navigate') {
    const priv = PRIVATE.test(url.pathname);
    e.respondWith(
      fetch(req)
        .then((res) => {
          if (res.ok && !priv) {
            const copy = res.clone();
            caches.open(PAGES).then((c) => c.put(req, copy)).then(() => trim(PAGES, 40));
          }
          return res;
        })
        .catch(() => (priv ? caches.match(OFFLINE) : caches.match(req).then((hit) => hit || caches.match(OFFLINE)))),
    );
  }
});

// ——— Notificaciones push ———
self.addEventListener('push', (e) => {
  let d = {};
  try { d = e.data ? e.data.json() : {}; } catch { d = { body: e.data && e.data.text() }; }
  const title = d.title || 'inmoya';
  e.waitUntil(
    self.registration.showNotification(title, {
      body: d.body || '',
      icon: d.icon || '/icons/app-192.png',
      badge: '/icons/badge-96.png',
      image: d.image || undefined,
      tag: d.tag || undefined,
      data: { url: d.url || '/', id: d.id || null },
    }),
  );
  if (d.id) fetch('/api/push/evento', { method: 'POST', body: JSON.stringify({ id: d.id, t: 'recibida' }), keepalive: true }).catch(() => {});
});

self.addEventListener('notificationclick', (e) => {
  e.notification.close();
  const { url = '/', id } = e.notification.data || {};
  if (id) fetch('/api/push/evento', { method: 'POST', body: JSON.stringify({ id, t: 'abierta' }), keepalive: true }).catch(() => {});
  e.waitUntil(
    self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then((list) => {
      for (const c of list) {
        if (new URL(c.url).origin === location.origin && 'focus' in c) {
          c.navigate(url);
          return c.focus();
        }
      }
      return self.clients.openWindow(url);
    }),
  );
});
