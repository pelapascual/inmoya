'use client';
import { useEffect, useRef, useState } from 'react';
import type { PublicBanner, SlotId } from '@/lib/ad-slots';

// Banners de publicidad: se piden al servidor según el espacio y lo que mira la persona,
// se marcan siempre como "Publicidad" y nunca cambian el orden de los resultados.

export type AdCtx = { zonas?: string[]; op?: string; tipo?: string; prop?: number };

const CAP_KEY = 'iy_bcap';
const today = () => new Date().toISOString().slice(0, 10);
function capRead(): Record<string, number> {
  try {
    const v = JSON.parse(localStorage.getItem(CAP_KEY) || '{}');
    return v.d === today() ? v.c || {} : {};
  } catch { return {}; }
}
function capBump(id: number) {
  try {
    const c = capRead();
    c[id] = (c[id] || 0) + 1;
    localStorage.setItem(CAP_KEY, JSON.stringify({ d: today(), c }));
  } catch {}
}

export function useBanners(slot: SlotId, ctx: AdCtx, n = 1) {
  return useBannerState(slot, ctx, n).list;
}

function useBannerState(slot: SlotId, ctx: AdCtx, n = 1) {
  const [list, setList] = useState<PublicBanner[]>([]);
  const [libre, setLibre] = useState(false);
  const key = JSON.stringify([slot, ctx, n]);
  useEffect(() => {
    let off = false;
    const q = new URLSearchParams({ slot, n: String(n + 2), dev: matchMedia('(max-width: 700px)').matches ? 'celu' : 'compu' });
    if (ctx.zonas?.length) q.set('z', ctx.zonas.join(','));
    if (ctx.op) q.set('op', ctx.op);
    if (ctx.tipo) q.set('tipo', ctx.tipo);
    if (ctx.prop) q.set('prop', String(ctx.prop));
    fetch('/api/banners?' + q)
      .then((r) => (r.ok ? r.json() : { banners: [] }))
      .then((d: { banners: PublicBanner[]; libre?: boolean }) => {
        if (off) return;
        const cap = capRead();
        setLibre(!!d.libre);
        setList(d.banners.filter((b) => !b.cap || (cap[b.id] || 0) < b.cap).slice(0, n));
      })
      .catch(() => {});
    return () => { off = true; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);
  return { list, libre };
}

/** Cuenta la impresión cuando al menos la mitad del banner estuvo en pantalla. */
function useSeen(b: PublicBanner, slot: SlotId) {
  const ref = useRef<HTMLElement>(null);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const io = new IntersectionObserver((es) => {
      if (!es.some((e) => e.isIntersecting)) return;
      io.disconnect();
      capBump(b.id);
      const body = JSON.stringify({ ids: [b.id], slot });
      if (!navigator.sendBeacon?.('/api/banners/visto', new Blob([body], { type: 'application/json' })))
        fetch('/api/banners/visto', { method: 'POST', body, headers: { 'content-type': 'application/json' }, keepalive: true }).catch(() => {});
    }, { threshold: 0.5 });
    io.observe(el);
    return () => io.disconnect();
  }, [b.id, slot]);
  return ref;
}

export function BannerView({ b, slot, shape }: { b: PublicBanner; slot: SlotId; shape: 'wide' | 'card' }) {
  const ref = useSeen(b, slot);
  const href = `/b/${b.id}?s=${slot}`;
  const ext = b.ext ? { target: '_blank', rel: 'sponsored noopener' } : { rel: 'sponsored' };
  const img = shape === 'card' ? b.image_m || b.image : b.image;
  return (
    <a ref={ref as React.Ref<HTMLAnchorElement>} href={href} {...ext} className={`adb adb-${shape} adb-${b.kind}`} data-track="banner_click" data-label={`${b.id}:${slot}`}
       style={b.kind === 'texto' ? { ['--adc' as string]: b.color || '#13212C' } : undefined} aria-label={`Publicidad de ${b.advertiser}${b.title ? ': ' + b.title : ''}`}>
      {b.kind === 'imagen' && img ? (
        <picture>
          {shape === 'wide' && b.image_m && <source media="(max-width: 700px)" srcSet={b.image_m} />}
          <img src={img} alt={b.title || b.advertiser} loading="lazy" decoding="async" />
        </picture>
      ) : (
        <span className="adb-txt">
          <span className="adb-adv">{b.advertiser}</span>
          {b.title && <strong>{b.title}</strong>}
          {b.text && <span className="adb-p">{b.text}</span>}
          {b.cta && <span className="adb-cta">{b.cta} →</span>}
        </span>
      )}
      <span className="adb-tag">Publicidad{b.kind === 'imagen' ? ` · ${b.advertiser}` : ''}</span>
    </a>
  );
}

/** Espacio vacío: invita a contratarlo. Lleva al panel del negocio (o a entrar / sumarse). */
export function SlotLibre({ slot, shape }: { slot: SlotId; shape: 'wide' | 'card' }) {
  return (
    <a href={`/entrar?next=${encodeURIComponent('/panel/publicitar?espacio=' + slot)}`} className={`adb adb-${shape} adb-libre`} data-track="espacio_libre" data-label={slot}>
      <span className="adb-txt">
        <span className="adb-adv">inmoya · publicidad</span>
        <strong>ESPACIO DISPONIBLE</strong>
        <span className="adb-p">Tu marca acá, frente a quienes buscan casa en tu zona.</span>
        <span className="adb-cta">Quiero este espacio →</span>
      </span>
    </a>
  );
}

/** Un espacio de publicidad. Si no hay nada contratado muestra "Espacio disponible" (o nada, si se apagó en el admin o se pasa hideLibre). */
export function BannerSlot({ slot, ctx = {}, shape = 'wide', className, style, hideLibre }: { slot: SlotId; ctx?: AdCtx; shape?: 'wide' | 'card'; className?: string; style?: React.CSSProperties; hideLibre?: boolean }) {
  const { list: [b], libre } = useBannerState(slot, ctx, 1);
  // hideLibre: si nadie contrató el espacio no se muestra nada (la portada no muestra "Espacio disponible").
  if (!b) return libre && !hideLibre ? <div className={`adslot ${className || ''}`} style={style}><SlotLibre slot={slot} shape={shape} /></div> : null;
  return <div className={`adslot ${className || ''}`} style={style}><BannerView b={b} slot={slot} shape={shape} /></div>;
}

/** Barra de anuncio arriba del sitio (texto y link). Se puede cerrar y no vuelve en el día. */
export function AnnounceBar() {
  const [b] = useBanners('barra', {}, 1);
  const [closed, setClosed] = useState(true);
  useEffect(() => { setClosed(sessionStorage.getItem('iy_bar') === today()); }, []);
  if (!b || closed) return null;
  return <AnnounceInner b={b} onClose={() => { sessionStorage.setItem('iy_bar', today()); setClosed(true); }} />;
}
function AnnounceInner({ b, onClose }: { b: PublicBanner; onClose: () => void }) {
  const ref = useSeen(b, 'barra');
  return (
    <div className="adbar" ref={ref as React.Ref<HTMLDivElement>} style={{ ['--adc' as string]: b.color || '#13212C' }}>
      <a href={`/b/${b.id}?s=barra`} rel="sponsored noopener" target={b.ext ? '_blank' : undefined} data-track="banner_click" data-label={`${b.id}:barra`}>
        <span className="adbar-tag">Publicidad</span>
        <span>{b.title || b.text}</span>
        {b.cta && <b>{b.cta} →</b>}
      </a>
      <button onClick={onClose} aria-label="Cerrar anuncio">×</button>
    </div>
  );
}
