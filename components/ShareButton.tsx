'use client';
import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { IconShare } from './Icons';
import { track } from '@/lib/track';

/** Arma el link con UTM para saber en estadísticas de dónde vino cada visita compartida. */
export function shareUrl(path: string, canal: string, campaign: string) {
  const u = new URL(path, location.origin);
  u.searchParams.set('utm_source', canal);
  u.searchParams.set('utm_medium', 'compartir');
  u.searchParams.set('utm_campaign', campaign);
  return u.toString();
}

const CANALES = [
  { id: 'whatsapp', label: 'WhatsApp', href: (url: string, txt: string) => `https://wa.me/?text=${encodeURIComponent(txt + ' ' + url)}` },
  { id: 'facebook', label: 'Facebook', href: (url: string) => `https://www.facebook.com/sharer/sharer.php?u=${encodeURIComponent(url)}` },
  { id: 'x', label: 'X', href: (url: string, txt: string) => `https://x.com/intent/post?text=${encodeURIComponent(txt)}&url=${encodeURIComponent(url)}` },
  { id: 'email', label: 'Mail', href: (url: string, txt: string) => `mailto:?subject=${encodeURIComponent(txt)}&body=${encodeURIComponent(txt + '\n\n' + url)}` },
];

/**
 * Botón Compartir: en el celu abre el menú nativo; en la compu (o con "Más opciones") muestra
 * WhatsApp, Facebook, X, mail y copiar link. Cada canal lleva su UTM.
 */
export function ShareButton({
  path,
  title,
  text,
  campaign,
  prop,
  variant = 'btn',
  label = 'Compartir',
  className,
}: {
  path: string;
  title: string;
  text?: string;
  campaign: string;
  prop?: number;
  variant?: 'btn' | 'icon' | 'link' | 'fab';
  label?: string;
  className?: string;
}) {
  const [open, setOpen] = useState(false);
  const [pos, setPos] = useState<{ top: number; left: number } | null>(null);
  const [copied, setCopied] = useState(false);
  const box = useRef<HTMLDivElement>(null);
  const popRef = useRef<HTMLDivElement>(null);
  const txt = text || title;

  useEffect(() => {
    if (!open) return;
    const off = (e: Event) => { const t = e.target as Node; if (!box.current?.contains(t) && !popRef.current?.contains(t)) setOpen(false); };
    const esc = (e: KeyboardEvent) => e.key === 'Escape' && setOpen(false);
    const y0 = window.scrollY;
    const close = () => setOpen(false);
    const onScroll = () => { if (Math.abs(window.scrollY - y0) > 60) setOpen(false); };
    document.addEventListener('pointerdown', off);
    document.addEventListener('keydown', esc);
    window.addEventListener('scroll', onScroll, { passive: true });
    window.addEventListener('resize', close);
    return () => {
      document.removeEventListener('pointerdown', off);
      document.removeEventListener('keydown', esc);
      window.removeEventListener('scroll', onScroll);
      window.removeEventListener('resize', close);
    };
  }, [open]);

  const go = (e: React.MouseEvent) => {
    e.preventDefault();
    e.stopPropagation();
    const touch = matchMedia('(pointer: coarse)').matches;
    if (touch && navigator.share) {
      track('compartir', { canal: 'nativo', que: campaign }, prop);
      navigator.share({ title, text: txt, url: shareUrl(path, 'nativo', campaign) }).catch(() => {});
      return;
    }
    // El menú se ubica fijo en pantalla para que no lo corte la tarjeta.
    const r = (e.currentTarget as HTMLElement).getBoundingClientRect();
    const w = 220, h = 300;
    const left = Math.max(8, Math.min(r.right - w, window.innerWidth - w - 8));
    const top = r.bottom + 8 + h > window.innerHeight ? Math.max(8, r.top - h - 8) : r.bottom + 8;
    setPos({ top, left });
    setOpen((o) => !o);
  };
  const copy = async () => {
    const url = shareUrl(path, 'copia', campaign);
    try { await navigator.clipboard.writeText(url); } catch { prompt('Copiá el link:', url); }
    track('compartir', { canal: 'copia', que: campaign }, prop);
    setCopied(true);
    setTimeout(() => { setCopied(false); setOpen(false); }, 1400);
  };

  return (
    <div className={'share' + (className ? ' ' + className : '')} ref={box} onClick={(e) => { e.preventDefault(); e.stopPropagation(); }}>
      <button
        type="button"
        className={variant === 'fab' ? 'share-fab' : variant === 'icon' ? 'share-ic' : variant === 'link' ? 'share-link' : 'btn btn-line share-btn'}
        aria-label={variant === 'icon' || variant === 'fab' ? label : undefined}
        title={variant === 'fab' ? label : undefined}
        aria-expanded={open}
        onClick={go}
      >
        <IconShare size={variant === 'icon' ? 17 : variant === 'fab' ? 21 : 18} />
        {variant !== 'icon' && variant !== 'fab' && <span>{label}</span>}
      </button>
      {open && createPortal(
        <div ref={popRef} onClick={(e) => e.stopPropagation()} className="share-pop" role="menu" style={pos ? { position: 'fixed', top: pos.top, left: pos.left, right: 'auto' } : undefined}>
          <b>Compartir</b>
          {CANALES.map((c) => (
            <button
              key={c.id}
              type="button"
              role="menuitem"
              className={'share-it s-' + c.id}
              onClick={() => {
                const href = c.href(shareUrl(path, c.id, campaign), txt);
                track('compartir', { canal: c.id, que: campaign }, prop);
                if (c.id === 'email') location.href = href;
                else window.open(href, '_blank', 'noopener,noreferrer');
                setOpen(false);
              }}
            >
              <span className="share-dot" aria-hidden="true" />{c.label}
            </button>
          ))}
          <button type="button" role="menuitem" className="share-it s-copia" onClick={copy}>
            <span className="share-dot" aria-hidden="true" />{copied ? '¡Link copiado!' : 'Copiar link'}
          </button>
          {typeof navigator !== 'undefined' && 'share' in navigator && (
            <button type="button" role="menuitem" className="share-it s-mas" onClick={() => { track('compartir', { canal: 'nativo', que: campaign }, prop); navigator.share({ title, text: txt, url: shareUrl(path, 'nativo', campaign) }).catch(() => {}); setOpen(false); }}>
              <span className="share-dot" aria-hidden="true" />Más opciones…
            </button>
          )}
        </div>,
        document.body,
      )}
    </div>
  );
}
