'use client';
import { useCallback, useEffect, useState } from 'react';
import { usePathname } from 'next/navigation';
import { ShareButton } from './ShareButton';

type Data = { path: string; title: string; text?: string; campaign: string; prop?: number };

/** Lee qué compartir: si la página marcó algo (ficha de propiedad: <span hidden data-share ...>), eso; si no, la página actual. */
function read(): Data {
  const el = document.querySelector<HTMLElement>('[data-share]');
  if (el?.dataset.path) {
    const d = el.dataset;
    return { path: d.path!, title: d.title || document.title, text: d.text, campaign: d.campaign || 'pagina', prop: d.prop ? Number(d.prop) : undefined };
  }
  const u = new URL(location.href);
  [...u.searchParams.keys()].filter((k) => k.startsWith('utm_')).forEach((k) => u.searchParams.delete(k));
  const desc = document.querySelector<HTMLMetaElement>('meta[name="description"]')?.content;
  const seg = u.pathname.split('/')[1] || 'inicio';
  return { path: u.pathname + u.search, title: document.title, text: desc ? `${document.title}: ${desc}` : undefined, campaign: 'flotante_' + seg };
}

/** Botón Compartir flotante, fijo arriba del botón de Ya en todas las páginas del sitio. */
export function FloatingShare() {
  const pathname = usePathname();
  const [d, setD] = useState<Data | null>(null);
  const refresh = useCallback(() => setD(read()), []);
  useEffect(() => { const t = setTimeout(refresh, 50); return () => clearTimeout(t); }, [pathname, refresh]);
  if (!d) return null;
  return (
    <div className="share-float" onPointerDownCapture={refresh}>
      <ShareButton variant="fab" label="Compartir esta página" {...d} />
    </div>
  );
}
