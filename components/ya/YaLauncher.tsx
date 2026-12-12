'use client';
import dynamic from 'next/dynamic';
import { usePathname } from 'next/navigation';
import { useEffect, useState } from 'react';
import { track } from '@/lib/track';

// El panel del asistente se descarga recién cuando alguien lo abre: no suma peso a la carga inicial.
const YaPanel = dynamic(() => import('./YaPanel'), { ssr: false });

export function YaLauncher() {
  const [open, setOpen] = useState(false);
  const [loaded, setLoaded] = useState(false);
  const [ask, setAsk] = useState<{ text: string; n: number } | null>(null);
  // En la portada ya está el cuadro de Moya: el botón flotante aparece recién cuando ese cuadro sale de pantalla.
  const [composerOnScreen, setComposerOnScreen] = useState(false);
  const path = usePathname();
  useEffect(() => {
    const el = document.querySelector('.ya-composer');
    if (!el) {
      setComposerOnScreen(false);
      return;
    }
    const io = new IntersectionObserver(([e]) => setComposerOnScreen(e.isIntersecting));
    io.observe(el);
    return () => io.disconnect();
  }, [path]);
  useEffect(() => {
    const h = (e: Event) => {
      const text = (e as CustomEvent<{ text?: string }>).detail?.text ?? '';
      setLoaded(true);
      setOpen(true);
      if (text) setAsk((a) => ({ text, n: (a?.n ?? 0) + 1 }));
    };
    window.addEventListener('ya:ask', h);
    return () => window.removeEventListener('ya:ask', h);
  }, []);
  return (
    <>
      {!open && !composerOnScreen && (
        <button
          className="ya-fab"
          onMouseEnter={() => setLoaded(true)}
          onClick={() => {
            setLoaded(true);
            setOpen(true);
            track('ya_open');
          }}
        >
          <span className="ya-av">moya</span>
          <span className="ya-fab-txt">Preguntale a Moya</span>
        </button>
      )}
      {loaded && <YaPanel open={open} ask={ask} onClose={() => setOpen(false)} />}
    </>
  );
}
