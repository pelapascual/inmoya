'use client';
import { useEffect, useRef, useState } from 'react';
import { MODO_COOKIE, MODOS, type Modo } from '@/lib/modos';
import { track } from '@/lib/track';

const DOT: Record<Modo, string> = { buscar: 'var(--mint)', publicar: '#8fb8ff', gestion: 'var(--gold)' };

const remember = (m: Modo) => {
  document.cookie = `${MODO_COOKIE}=${m}; path=/; max-age=${400 * 86400}; samesite=lax`;
};

/**
 * Selector de modo de la app: Buscar, Publicar o Gestión. Es una pastilla chica con el modo actual que abre la lista.
 * Solo aparece si la cuenta tiene más de un modo. Además recuerda el último modo usado, para que la app abra ahí.
 */
export function ModeSwitch({ modos, current }: { modos: Modo[]; current: Modo }) {
  const [open, setOpen] = useState(false);
  const box = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (modos.length > 1) remember(current);
  }, [modos.length, current]);
  useEffect(() => {
    if (!open) return;
    const off = (e: Event) => { if (!box.current?.contains(e.target as Node)) setOpen(false); };
    const esc = (e: KeyboardEvent) => { if (e.key === 'Escape') setOpen(false); };
    document.addEventListener('pointerdown', off);
    document.addEventListener('keydown', esc);
    return () => { document.removeEventListener('pointerdown', off); document.removeEventListener('keydown', esc); };
  }, [open]);
  if (modos.length < 2) return null;
  return (
    <div className="modo" ref={box}>
      <button type="button" className="modo-btn" aria-haspopup="menu" aria-expanded={open} onClick={() => setOpen(!open)} title="Cambiar de modo">
        <i style={{ background: DOT[current] }} aria-hidden="true" />
        <span className="modo-k">Modo</span> {MODOS[current].label}
        <svg width="12" height="12" viewBox="0 0 12 12" aria-hidden="true"><path d="M3 4.5 6 7.5 9 4.5" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" /></svg>
      </button>
      {open && (
        <div className="modo-menu" role="menu">
          {modos.map((m) => (
            <a
              key={m}
              href={MODOS[m].href}
              role="menuitemradio"
              aria-checked={m === current}
              className={m === current ? 'on' : undefined}
              onClick={() => { remember(m); track('modo_cambio', { de: current, a: m }); }}
            >
              <i style={{ background: DOT[m] }} aria-hidden="true" />
              <span><b>{MODOS[m].label}</b><small>{MODOS[m].sub}</small></span>
              {m === current && <em aria-hidden="true">✓</em>}
            </a>
          ))}
        </div>
      )}
    </div>
  );
}
