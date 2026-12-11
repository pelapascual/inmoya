'use client';
import dynamic from 'next/dynamic';
import { useEffect, useState } from 'react';
import { track } from '@/lib/track';

// El panel del asistente se descarga recién cuando alguien lo abre: no suma peso a la carga inicial.
const YaPanel = dynamic(() => import('./YaPanel'), { ssr: false });

export function YaLauncher() {
  const [open, setOpen] = useState(false);
  const [loaded, setLoaded] = useState(false);
  useEffect(() => {
    const h = () => {
      setLoaded(true);
      setOpen(true);
    };
    window.addEventListener('ya:open', h);
    return () => window.removeEventListener('ya:open', h);
  }, []);
  return (
    <>
      {!open && (
        <button
          className="ya-fab"
          onMouseEnter={() => setLoaded(true)}
          onClick={() => {
            setLoaded(true);
            setOpen(true);
            track('ya_open');
          }}
        >
          <span className="ya-av">ya</span>
          Preguntale a Ya
        </button>
      )}
      {loaded && <YaPanel open={open} onClose={() => setOpen(false)} />}
    </>
  );
}
