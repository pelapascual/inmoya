'use client';
// Notificaciones push del lado del navegador: pedir permiso, suscribirse y mantener al día qué alertas y favoritos avisar.

export type PushState = 'nosoporta' | 'ios' | 'bloqueado' | 'apagado' | 'activo';

const isIOS = () => /iphone|ipad|ipod/i.test(navigator.userAgent);
const standalone = () => matchMedia('(display-mode: standalone)').matches || (navigator as unknown as { standalone?: boolean }).standalone === true;

function tokens() {
  const out: string[] = [];
  try { out.push(...(JSON.parse(localStorage.getItem('iy_alerts') || '[]') as string[])); } catch {}
  try { const w = localStorage.getItem('iy_watch'); if (w) out.push(w); } catch {}
  return out;
}
const b64 = (s: string) => {
  const p = '='.repeat((4 - (s.length % 4)) % 4);
  const raw = atob((s + p).replace(/-/g, '+').replace(/_/g, '/'));
  return Uint8Array.from(raw, (c) => c.charCodeAt(0));
};

async function reg() {
  if (!('serviceWorker' in navigator)) return null;
  return (await navigator.serviceWorker.getRegistration()) ?? (await navigator.serviceWorker.register('/sw.js'));
}

export async function pushState(): Promise<PushState> {
  if (typeof window === 'undefined' || !('Notification' in window) || !('PushManager' in window) || !('serviceWorker' in navigator)) return isIOS() && !standalone() ? 'ios' : 'nosoporta';
  if (Notification.permission === 'denied') return 'bloqueado';
  const r = await navigator.serviceWorker.getRegistration();
  const s = await r?.pushManager.getSubscription();
  return s && Notification.permission === 'granted' ? 'activo' : 'apagado';
}

async function post(sub: PushSubscription, kind: string, extra: Record<string, unknown> = {}) {
  await fetch('/api/push/suscribir', {
    method: 'POST', headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ sub: sub.toJSON(), kind, tokens: tokens(), device: matchMedia('(max-width: 800px)').matches ? 'celu' : 'compu', ...extra }),
  });
}

/** Pide permiso y suscribe. Devuelve el estado final. */
export async function enablePush(kind: 'cliente' | 'negocio' = 'cliente'): Promise<PushState> {
  const st = await pushState();
  if (st === 'nosoporta' || st === 'ios' || st === 'bloqueado') return st;
  const perm = await Notification.requestPermission();
  if (perm !== 'granted') return perm === 'denied' ? 'bloqueado' : 'apagado';
  const r = await reg();
  if (!r) return 'nosoporta';
  await navigator.serviceWorker.ready;
  let sub = await r.pushManager.getSubscription();
  if (!sub) {
    const { key } = (await (await fetch('/api/push/clave')).json()) as { key: string };
    sub = await r.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: b64(key) });
  }
  await post(sub, kind);
  try { localStorage.setItem('iy_push', kind); } catch {}
  return 'activo';
}

export async function disablePush() {
  const r = await navigator.serviceWorker.getRegistration();
  const sub = await r?.pushManager.getSubscription();
  if (sub) {
    await fetch('/api/push/suscribir', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ sub: sub.toJSON(), off: true }) }).catch(() => {});
    await sub.unsubscribe().catch(() => {});
  }
  try { localStorage.removeItem('iy_push'); } catch {}
}

/** Si ya tiene las notificaciones prendidas, actualiza qué alertas y favoritos avisarle. */
export async function syncPush() {
  try {
    const kind = localStorage.getItem('iy_push');
    if (!kind || !('serviceWorker' in navigator)) return;
    const r = await navigator.serviceWorker.getRegistration();
    const sub = await r?.pushManager.getSubscription();
    if (sub) await post(sub, kind);
  } catch {}
}
