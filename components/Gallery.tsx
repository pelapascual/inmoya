'use client';
import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { IconClose, IconGrid, IconQr } from './Icons';
import { groupBySpace, portada, type GalleryPhoto } from '@/lib/gallery';
import { track } from '@/lib/track';

const img = (src: string, w: 800 | 1600) => `${src}-${w}.webp`;
const srcSet = (src: string) => `${img(src, 800)} 800w, ${img(src, 1600)} 1600w`;

/**
 * Galería de fotos para fichas de propiedades, negocios y servicios.
 * Arriba: las fotos de portada (una grande y hasta cuatro chicas). Al tocar se abre la galería completa
 * con todas las fotos, una vista de a una (se desliza con el dedo o con flechas) y el QR de la página.
 */
export function Gallery({
  photos,
  title,
  path,
  kind = 'esta publicación',
  campaign = 'galeria',
  propId,
  fallback,
  overlay,
}: {
  photos: GalleryPhoto[];
  title: string;
  /** Ruta de la página (ej. /propiedad/123-casa): el QR lleva acá. */
  path: string;
  /** "esta propiedad", "este negocio", "este servicio". */
  kind?: string;
  campaign?: string;
  propId?: number;
  /** Lo que se muestra arriba si no hay fotos. */
  fallback?: ReactNode;
  /** Botones encima de la foto (insignias, guardar, cerrar). */
  overlay?: ReactNode;
}) {
  const [open, setOpen] = useState<null | { at: number | null; qr?: boolean }>(null);
  const top = portada(photos);
  const rest = photos.length - top.length;
  const show = (at: number | null, qr?: boolean) => {
    setOpen({ at, qr });
    track(qr ? 'galeria_qr' : 'galeria_abrir', { n: photos.length, at }, propId);
  };

  // En la compu van abajo a la derecha de toda la galería; en el celu, sobre la foto grande.
  const actions = (
    <div className="gal-actions">
      <button type="button" className="gal-chip" onClick={() => show(null, true)} aria-label={`Ver el QR de ${kind}`}>
        <IconQr size={18} /> <span>QR</span>
      </button>
      {photos.length > 0 && (
        <button type="button" className="gal-chip" onClick={() => show(null)}>
          <IconGrid size={18} /> {photos.length === 1 ? 'Ver la foto' : `Ver las ${photos.length} fotos`}
        </button>
      )}
    </div>
  );

  return (
    <div className="gal-wrap">
      {top.length ? (
        <div className={`gal gal-n${top.length}`} style={{ ['--k' as string]: Math.max(1, top.length - 1) }}>
          {top.map(({ photo, index }, k) => (
            <div key={photo.src} className={'gal-tile' + (k === 0 ? ' main' : '')}>
              <button type="button" className="gal-hit" onClick={() => show(index)} aria-label={`Ver foto ${index + 1} de ${photos.length}`}>
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={img(photo.src, k === 0 ? 1600 : 800)}
                  srcSet={k === 0 ? srcSet(photo.src) : undefined}
                  sizes={k === 0 ? '(max-width: 720px) 100vw, 640px' : undefined}
                  alt={photo.alt}
                  loading={k === 0 ? 'eager' : 'lazy'}
                  fetchPriority={k === 0 ? 'high' : undefined}
                  decoding="async"
                />
                {k === top.length - 1 && rest > 0 && k > 0 && <span className="gal-more">+{rest}</span>}
              </button>
              {k === 0 && actions}
            </div>
          ))}
        </div>
      ) : (
        <div className="gal gal-empty" style={{ ['--k' as string]: 1 }}><div className="gal-tile main">{fallback}{actions}</div></div>
      )}
      {overlay && <div className="gal-top">{overlay}</div>}
      {open && (
        <Lightbox
          photos={photos}
          title={title}
          path={path}
          kind={kind}
          campaign={campaign}
          propId={propId}
          start={open.at}
          toQr={!!open.qr}
          onClose={() => setOpen(null)}
        />
      )}
    </div>
  );
}

function Lightbox({
  photos, title, path, kind, campaign, propId, start, toQr, onClose,
}: {
  photos: GalleryPhoto[]; title: string; path: string; kind: string; campaign: string; propId?: number; start: number | null; toQr: boolean; onClose: () => void;
}) {
  const [at, setAt] = useState<number | null>(start);
  const qrRef = useRef<HTMLDivElement>(null);
  const boxRef = useRef<HTMLDivElement>(null);
  const groups = groupBySpace(photos);

  useEffect(() => {
    const prev = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const back = document.activeElement as HTMLElement | null;
    boxRef.current?.focus();
    return () => {
      document.body.style.overflow = prev;
      back?.focus?.();
    };
  }, []);
  useEffect(() => {
    if (toQr) qrRef.current?.scrollIntoView({ block: 'center' });
  }, [toQr]);

  // Esc: de la foto vuelve a la grilla; de la grilla cierra. Se toma antes que la ventana de la ficha del buscador.
  useEffect(() => {
    const k = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.stopPropagation();
        e.preventDefault();
        if (at != null) setAt(null);
        else onClose();
      }
    };
    window.addEventListener('keydown', k, true);
    return () => window.removeEventListener('keydown', k, true);
  }, [at, onClose]);

  return createPortal(
    <div className={'galx' + (at != null ? ' dark' : '')} role="dialog" aria-modal="true" aria-label={`Galería de fotos: ${title}`} ref={boxRef} tabIndex={-1}>
      <div className="galx-bar">
        {at != null ? (
          <button type="button" className="galx-btn" onClick={() => setAt(null)} aria-label="Ver todas las fotos">
            <IconGrid size={18} /> <span>Todas</span>
          </button>
        ) : (
          <button type="button" className="galx-btn" onClick={onClose} aria-label="Cerrar galería">
            <IconClose size={18} /> <span>Cerrar</span>
          </button>
        )}
        <span className="galx-title">{at != null ? `${at + 1} / ${photos.length}` : title}</span>
        {at != null ? (
          <button type="button" className="galx-btn" onClick={onClose} aria-label="Cerrar galería"><IconClose size={18} /></button>
        ) : (
          <button type="button" className="galx-btn" onClick={() => qrRef.current?.scrollIntoView({ behavior: 'smooth', block: 'center' })}>
            <IconQr size={18} /> <span>QR</span>
          </button>
        )}
      </div>
      {at != null ? (
        <Viewer photos={photos} at={at} setAt={setAt} propId={propId} />
      ) : (
        <div className="galx-scroll">
          <div className="galx-body">
            <div className="galx-photos">
              {photos.length === 0 && <p className="small" style={{ margin: 0 }}>Esta publicación todavía no tiene fotos.</p>}
              {groups.map((g) => (
                <section key={g.space ?? 'todas'} aria-label={g.name || 'Todas las fotos'}>
                  {g.name && <h3 className="galx-h">{g.name} <span>{g.items.length}</span></h3>}
                  <div className="galx-grid">
                    {g.items.map(({ photo, index }, k) => (
                      <button key={photo.src} type="button" className={'galx-item' + (k % 3 === 0 ? ' wide' : '')} onClick={() => setAt(index)} aria-label={`Ampliar foto ${index + 1}`}>
                        {/* eslint-disable-next-line @next/next/no-img-element */}
                        <img src={img(photo.src, k % 3 === 0 ? 1600 : 800)} alt={photo.alt} loading={index < 3 ? 'eager' : 'lazy'} decoding="async" />
                        {photo.caption && <span className="galx-cap">{photo.caption}</span>}
                      </button>
                    ))}
                  </div>
                </section>
              ))}
            </div>
            <aside className="galx-side">
              <QrCard ref={qrRef} path={path} kind={kind} campaign={campaign} propId={propId} />
            </aside>
          </div>
        </div>
      )}
    </div>,
    document.body,
  );
}

function Viewer({ photos, at, setAt, propId }: { photos: GalleryPhoto[]; at: number; setAt: (n: number) => void; propId?: number }) {
  const track_ = useRef<HTMLDivElement>(null);
  const first = useRef(true);
  const go = useCallback((n: number) => {
    const el = track_.current;
    if (!el) return;
    const k = Math.max(0, Math.min(photos.length - 1, n));
    el.scrollTo({ left: k * el.clientWidth, behavior: 'smooth' });
  }, [photos.length]);
  useEffect(() => {
    // Abre directo en la foto tocada, sin animación.
    const el = track_.current;
    if (el && first.current) el.scrollLeft = at * el.clientWidth;
    first.current = false;
  }, [at]);
  useEffect(() => {
    const el = track_.current;
    if (!el) return;
    let t = 0;
    const on = () => {
      cancelAnimationFrame(t);
      t = requestAnimationFrame(() => {
        const n = Math.round(el.scrollLeft / el.clientWidth);
        if (n !== at) {
          setAt(n);
          track('galeria_foto', { n, of: photos.length }, propId);
        }
      });
    };
    el.addEventListener('scroll', on, { passive: true });
    return () => el.removeEventListener('scroll', on);
  }, [at, setAt, photos.length, propId]);
  useEffect(() => {
    const k = (e: KeyboardEvent) => {
      if (e.key === 'ArrowRight') go(at + 1);
      if (e.key === 'ArrowLeft') go(at - 1);
    };
    window.addEventListener('keydown', k);
    return () => window.removeEventListener('keydown', k);
  }, [at, go]);
  const p = photos[at];
  return (
    <div className="galx-view">
      <div className="galx-track" ref={track_}>
        {photos.map((ph, k) => (
          <div className="galx-slide" key={ph.src}>
            {Math.abs(k - at) <= 2 && (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={img(ph.src, 1600)} srcSet={srcSet(ph.src)} sizes="100vw" alt={ph.alt} decoding="async" />
            )}
          </div>
        ))}
      </div>
      {p?.caption && <div className="galx-vcap">{p.caption}</div>}
      {at > 0 && <button type="button" className="story-nav prev" onClick={() => go(at - 1)} aria-label="Foto anterior">‹</button>}
      {at < photos.length - 1 && <button type="button" className="story-nav next" onClick={() => go(at + 1)} aria-label="Foto siguiente">›</button>}
    </div>
  );
}

function QrCard({ ref, path, kind, campaign, propId }: { ref: React.Ref<HTMLDivElement>; path: string; kind: string; campaign: string; propId?: number }) {
  const [copied, setCopied] = useState(false);
  const qs = `p=${encodeURIComponent(path)}&c=${encodeURIComponent(campaign)}`;
  const shown = typeof location !== 'undefined' ? location.host + path : path;
  return (
    <div className="galx-qr" ref={ref}>
      <strong>Abrí {kind} en el celu</strong>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src={`/qr?${qs}`} alt={`Código QR que lleva a ${kind}`} width={176} height={176} />
      <span className="tiny">Escaneá el código con la cámara. También sirve para imprimirlo y pegarlo en la vidriera o en el cartel.</span>
      <span className="galx-url">{shown}</span>
      <div style={{ display: 'flex', gap: 8, width: '100%' }}>
        <button
          type="button"
          className="btn btn-line"
          style={{ flex: 1, minHeight: 38, fontSize: 13 }}
          onClick={() => {
            const u = new URL(path, location.origin);
            u.searchParams.set('utm_source', 'qr');
            u.searchParams.set('utm_medium', 'galeria');
            u.searchParams.set('utm_campaign', campaign);
            navigator.clipboard?.writeText(u.toString()).then(() => { setCopied(true); setTimeout(() => setCopied(false), 1800); }, () => null);
            track('galeria_copiar', undefined, propId);
          }}
        >
          {copied ? '¡Copiado!' : 'Copiar link'}
        </button>
        <a className="btn btn-line" style={{ flex: 1, minHeight: 38, fontSize: 13 }} href={`/qr?${qs}&dl=1`} download onClick={() => track('galeria_qr_bajar', undefined, propId)}>
          Bajar QR
        </a>
      </div>
    </div>
  );
}
