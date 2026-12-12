'use client';
import { useEffect, useState } from 'react';

// Viste el sitio según la temporada activa (Navidad, Vendimia…). Arranca con lo guardado para que no "salte".
type S = { id: string; emoji: string; bar: string; link: string; cta: string; accent: string; accent2: string; decos: string[] } | null;
const KEY = 'iy_temp';

export function SeasonDress() {
  const [s, setS] = useState<S>(null);
  const [closed, setClosed] = useState(true);
  useEffect(() => {
    try { const c = JSON.parse(localStorage.getItem(KEY) || 'null'); if (c) setS(c); } catch {}
    fetch('/api/temporada').then((r) => r.json()).then((d: S) => { setS(d); try { localStorage.setItem(KEY, JSON.stringify(d)); } catch {} }).catch(() => {});
    setClosed(sessionStorage.getItem('iy_temp_bar') === '1');
  }, []);
  useEffect(() => {
    const r = document.documentElement;
    if (!s) { delete r.dataset.temporada; r.removeAttribute('data-decos'); return; }
    r.dataset.temporada = s.id;
    r.dataset.decos = s.decos.join(' ');
    r.style.setProperty('--temp-a', s.accent);
    r.style.setProperty('--temp-b', s.accent2);
    r.style.setProperty('--temp-emoji', `"${s.emoji}"`);
  }, [s]);
  if (!s) return null;
  const has = (d: string) => s.decos.includes(d);
  return (
    <>
      {has('franja') && !closed && s.bar && (
        <div className="temp-bar" role="note">
          <span aria-hidden="true">{s.emoji}</span>
          <a href={s.link || '/'} data-track="temporada" data-label={s.id}>{s.bar} {s.cta && <b>{s.cta} →</b>}</a>
          <button onClick={() => { sessionStorage.setItem('iy_temp_bar', '1'); setClosed(true); }} aria-label="Cerrar">×</button>
        </div>
      )}
      {has('nieve') && (
        <div className="temp-snow" aria-hidden="true">
          {Array.from({ length: 18 }, (_, i) => <i key={i} style={{ left: `${(i * 37) % 100}%`, animationDelay: `${-(i * 1.7) % 14}s`, animationDuration: `${10 + (i % 5) * 2}s`, fontSize: `${8 + (i % 4) * 3}px` }}>❄</i>)}
        </div>
      )}
    </>
  );
}
