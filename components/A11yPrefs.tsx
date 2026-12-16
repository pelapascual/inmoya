'use client';
import { LangPicker } from './LangRuntime';
import { LangBadge } from './LangBadge';
// Botón chico, siempre a mano: tamaño de letra (A-, A, A+) y modo claro, oscuro o el del teléfono. Se recuerda en el dispositivo.
import { useEffect, useRef, useState } from 'react';

type Fs = 's' | 'm' | 'l';
type Th = 'auto' | 'light' | 'dark';
import { PREF_KEY as KEY } from '@/lib/prefs';
import { ColsPicker } from './ColsPicker';


function apply(fs: Fs, th: Th) {
  const d = document.documentElement;
  if (fs === 'm') delete d.dataset.fs; else d.dataset.fs = fs;
  if (th === 'auto') delete d.dataset.theme; else d.dataset.theme = th;
  try { localStorage.setItem(KEY, JSON.stringify({ fs, th })); } catch {}
}

export function A11yPrefs() {
  const [open, setOpen] = useState(false);
  const [fs, setFs] = useState<Fs>('m');
  const [th, setTh] = useState<Th>('auto');
  const box = useRef<HTMLDivElement>(null);

  useEffect(() => {
    try {
      const p = JSON.parse(localStorage.getItem(KEY) || '{}');
      if (p.fs === 's' || p.fs === 'l') setFs(p.fs);
      if (p.th === 'light' || p.th === 'dark') setTh(p.th);
    } catch {}
  }, []);
  useEffect(() => {
    if (!open) return;
    const off = (e: PointerEvent) => { if (box.current && !box.current.contains(e.target as Node)) setOpen(false); };
    const esc = (e: KeyboardEvent) => e.key === 'Escape' && setOpen(false);
    document.addEventListener('pointerdown', off);
    document.addEventListener('keydown', esc);
    return () => { document.removeEventListener('pointerdown', off); document.removeEventListener('keydown', esc); };
  }, [open]);

  const pickFs = (v: Fs) => { setFs(v); apply(v, th); };
  const pickTh = (v: Th) => { setTh(v); apply(fs, v); };

  return (
    <div className="a11y" ref={box}>
      {open && (
        <div className="a11y-pop" role="dialog" aria-label="Letra, modo, idioma y propiedades por fila">
          <b>Tamaño de letra</b>
          <div className="a11y-row">
            {([['s', 'A-', 'Letra chica'], ['m', 'A', 'Letra normal'], ['l', 'A+', 'Letra grande']] as const).map(([v, l, a]) => (
              <button key={v} type="button" aria-pressed={fs === v} aria-label={a} onClick={() => pickFs(v)} style={{ fontSize: v === 's' ? 13 : v === 'l' ? 18 : 15 }}>{l}</button>
            ))}
          </div>
          <b>Modo</b>
          <div className="a11y-row">
            {([['light', 'Claro'], ['dark', 'Oscuro'], ['auto', 'Auto']] as const).map(([v, l]) => (
              <button key={v} type="button" aria-pressed={th === v} onClick={() => pickTh(v)} title={v === 'auto' ? 'Igual que tu teléfono o compu' : undefined}>{l}</button>
            ))}
          </div>
          <b>Idioma · Language</b>
          <LangPicker className="a11y-row" />
          <b>Propiedades por fila</b>
          <ColsPicker className="in-a11y" />
        </div>
      )}
      <button type="button" className="a11y-btn" aria-expanded={open} aria-label="Tamaño de letra, modo claro u oscuro e idioma" onClick={() => setOpen((o) => !o)}>Aa<LangBadge /></button>
    </div>
  );
}
