'use client';
// Favoritos con aviso ("Avisame si baja"), del lado del navegador. Sin cuenta: se guarda un código en este celu o compu.
const KEY = 'iy_watch';
export const watchToken = () => { try { return localStorage.getItem(KEY) || ''; } catch { return ''; } };
export const setWatchToken = (t: string) => { try { localStorage.setItem(KEY, t); } catch {} import('./push-client').then((m) => m.syncPush()).catch(() => {}); };

export type Similar = { query: string; summary: string };
type Ask = { listing: number; reason: 'fav' | 'boton'; similar?: Similar } | null;
let ask: Ask = null;
const subs = new Set<(a: Ask) => void>();
export const onAsk = (f: (a: Ask) => void) => { subs.add(f); return () => { subs.delete(f); }; };
export const askWatch = (listing: number, reason: 'fav' | 'boton' = 'boton', similar?: Similar) => { ask = { listing, reason, similar }; subs.forEach((f) => f(ask)); };
export const closeAsk = () => { ask = null; subs.forEach((f) => f(null)); };

/** Al marcar favorito: si ya dejó sus datos, se vigila sola; si no, le ofrecemos el aviso una vez por visita. */
export async function onFavAdded(listing: number) {
  const t = watchToken();
  if (t) {
    await fetch('/api/favoritos', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ token: t, listing }) }).catch(() => null);
    return;
  }
  try { if (sessionStorage.getItem('iy_watch_no')) return; } catch {}
  askWatch(listing, 'fav');
}
export function onFavRemoved(listing: number) {
  const t = watchToken();
  if (t) fetch('/api/favoritos', { method: 'DELETE', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ token: t, listing }) }).catch(() => {});
}
