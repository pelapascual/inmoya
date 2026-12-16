'use client';
import { useEffect, useState } from 'react';
import { LANGS, getLang, savedLang, setLang, type Lang } from '@/lib/i18n-client';

/** Arranca el idioma guardado (si no es español) apenas carga la página. */
export function LangRuntime() {
  useEffect(() => {
    const l = savedLang();
    if (l === 'es') return;
    // Esperamos a que React termine de armar la página (si traducimos antes, React se queja y la vuelve a dibujar).
    const go = () => {
      const ric = (window as unknown as { requestIdleCallback?: (f: () => void, o?: { timeout: number }) => number }).requestIdleCallback;
      if (ric) ric(() => setLang(l), { timeout: 400 });
      else setTimeout(() => setLang(l), 120);
    };
    if (document.readyState === 'complete') go();
    else window.addEventListener('load', go, { once: true });
  }, []);
  return null;
}

/** Botones ES · EN · PT. */
export function LangPicker({ className }: { className?: string }) {
  const [l, setL] = useState<Lang>('es');
  useEffect(() => {
    setL(getLang() === 'es' ? savedLang() : getLang());
    const on = (e: Event) => setL((e as CustomEvent<Lang>).detail);
    window.addEventListener('iy-lang', on);
    return () => window.removeEventListener('iy-lang', on);
  }, []);
  return (
    <div className={'lang-pick ' + (className ?? '')} role="group" aria-label="Idioma · Language · Idioma" translate="no">
      {LANGS.map((x) => (
        <button key={x.id} type="button" aria-pressed={l === x.id} title={x.name} lang={x.id} onClick={() => setLang(x.id)}>{x.label}</button>
      ))}
    </div>
  );
}
