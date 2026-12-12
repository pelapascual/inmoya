'use client';
import { useEffect } from 'react';

/** Mientras se instala, recarga la página cada 5 segundos (cuando el sitio se reinicia vuelve solo). */
export function AutoRefresh() {
  useEffect(() => {
    const t = setTimeout(() => {
      const u = new URL(location.href);
      u.searchParams.delete('ok');
      location.replace(u.toString());
    }, 5000);
    return () => clearTimeout(t);
  }, []);
  return <p className="muted" aria-live="polite">Actualizando esta página sola…</p>;
}
