'use client';
// Medición propia y liviana (sin cookies, sin librerías de terceros).
// - Visitas de página y tiempo real de lectura (solo cuenta cuando la pestaña está visible).
// - Clics en cualquier elemento con data-track="nombre" (+ data-prop="id" opcional).
// - Profundidad de scroll.
// Los eventos se agrupan y se mandan con sendBeacon, que no bloquea nada.
// El lugar (país, provincia, ciudad) lo agrega el servidor a partir de la IP, sin guardarla.

type Ev = { t: string; ts: number; path: string; prop?: number; data?: Record<string, unknown> };

let queue: Ev[] = [];
let timer: ReturnType<typeof setTimeout> | null = null;

function sid() {
  try {
    let s = sessionStorage.getItem('iy_sid');
    if (!s) {
      s = Math.random().toString(36).slice(2) + Date.now().toString(36);
      sessionStorage.setItem('iy_sid', s);
    }
    return s;
  } catch {
    return 'na';
  }
}

/** utm_source / utm_medium de la primera página de la visita (links compartidos, campañas). */
function utm() {
  try {
    let u = sessionStorage.getItem('iy_utm');
    if (u === null) {
      const q = new URLSearchParams(location.search);
      u = q.get('utm_source') ? [q.get('utm_source'), q.get('utm_medium') || ''].join('|').slice(0, 60) : '';
      sessionStorage.setItem('iy_utm', u);
    }
    return u || null;
  } catch {
    return null;
  }
}

function flush() {
  if (!queue.length) return;
  const body = JSON.stringify({ sid: sid(), ref: document.referrer || null, utm: utm(), vw: window.innerWidth, events: queue });
  queue = [];
  timer = null;
  const ok = navigator.sendBeacon?.('/api/track', new Blob([body], { type: 'application/json' }));
  if (!ok) fetch('/api/track', { method: 'POST', body, keepalive: true, headers: { 'content-type': 'application/json' } }).catch(() => {});
}

// Acciones que también se mandan a Google Analytics (si está prendido) como "eventos clave".
const GA_EVENTS: Record<string, string> = { lead: 'consulta', whatsapp: 'whatsapp', llamar: 'llamada', temp_consulta: 'consulta_temporario', compartir: 'compartir', pwa_instalada: 'app_instalada', aviso_baja_creado: 'alerta_precio' };
function toGA(t: string, data?: Record<string, unknown>, prop?: number) {
  const g = (window as unknown as { gtag?: (...a: unknown[]) => void }).gtag;
  const name = GA_EVENTS[t === 'click' ? String(data?.name) : t];
  if (g && name) g('event', name, prop ? { propiedad: prop } : {});
}

export function track(t: string, data?: Record<string, unknown>, prop?: number) {
  if (typeof window === 'undefined') return;
  toGA(t, data, prop);
  queue.push({ t, ts: Date.now(), path: location.pathname + location.search, prop, data });
  if (!timer) timer = setTimeout(flush, 4000);
}

// ——— Tiempo visible en página ———
let visibleSince = 0;
let visibleMs = 0;
let maxScroll = 0;
let currentPath = '';

function endPage() {
  if (!currentPath) return;
  if (visibleSince) visibleMs += Date.now() - visibleSince;
  track('page_time', { ms: visibleMs, scroll: maxScroll, page: currentPath });
  visibleMs = 0;
  visibleSince = document.visibilityState === 'visible' ? Date.now() : 0;
  maxScroll = 0;
}

export function pageview(path: string) {
  endPage();
  currentPath = path;
  visibleSince = document.visibilityState === 'visible' ? Date.now() : 0;
  const m = path.match(/^\/propiedad\/(\d+)/);
  track('pageview', undefined, m ? Number(m[1]) : undefined);
}

let installed = false;
export function installTracking() {
  if (installed || typeof window === 'undefined') return;
  installed = true;
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'hidden') {
      if (visibleSince) visibleMs += Date.now() - visibleSince;
      visibleSince = 0;
      endPage();
      flush();
    } else {
      visibleSince = Date.now();
    }
  });
  window.addEventListener(
    'scroll',
    () => {
      const h = document.documentElement;
      const pct = Math.round(((h.scrollTop + innerHeight) / h.scrollHeight) * 100);
      if (pct > maxScroll) maxScroll = Math.min(100, pct);
    },
    { passive: true },
  );
  document.addEventListener(
    'click',
    (e) => {
      const el = (e.target as HTMLElement | null)?.closest<HTMLElement>('[data-track]');
      if (!el) return;
      const prop = el.dataset.prop ? Number(el.dataset.prop) : undefined;
      track('click', { name: el.dataset.track, label: el.dataset.label ?? el.textContent?.trim().slice(0, 60) }, prop);
    },
    { capture: true, passive: true },
  );
  window.addEventListener('pagehide', flush);
}

// ——— Propiedades vistas en resultados (para el embudo "la vieron → abrieron → contactaron") ———
let seenIO: IntersectionObserver | null = null;
const seen = new Set<number>();
export function observeSeen(el: Element | null, id: number) {
  if (!el || typeof window === 'undefined' || seen.has(id) || !('IntersectionObserver' in window)) return () => {};
  if (!seenIO)
    seenIO = new IntersectionObserver(
      (es) =>
        es.forEach((e) => {
          if (!e.isIntersecting) return;
          const pid = Number((e.target as HTMLElement).dataset.seen);
          seenIO!.unobserve(e.target);
          if (pid && !seen.has(pid)) {
            seen.add(pid);
            track('seen', undefined, pid);
          }
        }),
      { threshold: 0.5 },
    );
  (el as HTMLElement).dataset.seen = String(id);
  seenIO.observe(el);
  return () => seenIO?.unobserve(el);
}

/** Visita a una ficha (página o ventana) y tiempo visible en ella. */
export function fichaView(id: number, modal: boolean) {
  track('ficha_view', { name: modal ? 'ventana' : 'pagina' }, id);
  let since = document.visibilityState === 'visible' ? Date.now() : 0;
  let ms = 0;
  const vis = () => {
    if (document.visibilityState === 'hidden') {
      if (since) ms += Date.now() - since;
      since = 0;
    } else since = Date.now();
  };
  document.addEventListener('visibilitychange', vis);
  return () => {
    document.removeEventListener('visibilitychange', vis);
    if (since) ms += Date.now() - since;
    if (ms > 500) track('ficha_time', { ms }, id);
  };
}
