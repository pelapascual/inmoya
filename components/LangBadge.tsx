'use client';
import { useEffect, useState } from 'react';

/** Marquita EN/PT sobre el botón Aa cuando el sitio no está en español. */
export function LangBadge() {
  const [l, setL] = useState('es');
  useEffect(() => {
    const on = (e: Event) => setL((e as CustomEvent<string>).detail);
    window.addEventListener('iy-lang', on);
    return () => window.removeEventListener('iy-lang', on);
  }, []);
  return l === 'es' ? null : <span className="lang-badge" translate="no">{l.toUpperCase()}</span>;
}
