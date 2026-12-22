'use client';
import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { IconClose, IconGrid, IconQr } from './Icons';
import { groupBySpace, portada, type GalleryPhoto } from '@/lib/gallery';
import { track } from '@/lib/track';

const img = (src: string, w: 800 | 1600) => `${src}-${w}.webp`;
const srcSet = (src: string) => `${img(src, 800)} 800w, ${img(src, 1600)} 1600w`;

export type GalOpen = null | { at: number | null };

/**
 * Portada de la ficha: solo las fotos que quien publica marcó como portada (si no marcó ninguna, la primera).
 * Con una sola es una foto grande; con varias, un carrusel que se desliza. Tocando una se abre la galería.
 */
export function Portada({
  photos, title, propId, fallback, overlay,
}: {
  photos: GalleryPhoto[];
  title: string;
  propId?: number;
  /** Lo que se muestra si no hay fotos. */
  fallback?: ReactNode;
  /** Botones encima de la foto (insignias, guardar, cerrar). */
  overlay?: ReactNode;
}) {
  const [open, setOpen] = useState<GalOpen>(null);
  const [i, setI] = useState(0);
  const trackRef = useRef<HTMLDivElement>(null);
  const top = portada(photos);
  const go = (n: number) => {
    const el = trackRef.current;
    if (el) el.scrollTo({ left: Math.max(0, Math.min(top.length - 1, n)) * el.clientWidth, behavior: 'smooth' });
  };
  useEffect(() => {
    const el = trackRef.current;
    if (!el || top.length < 2) return;
    let t = 0;
    const on = () => {
      cancelAnimationFrame(t);
      t = requestAnimationFrame(() => setI(Math.round(el.scrollLeft / el.clientWidth)));
    };
    el.addEventListener('scroll', on, { passive: true });
    return () => el.removeEventListener('scroll', on);
  }, [top.length]);

  return (
    <div className="pt-wrap">
      {top.length ? (
        <div className="pt-track" ref={trackRef} aria-roledescription={top.length > 1 ? 'carrusel' : undefined} aria-label="Fotos de portada">
          {top.map(({ photo, index }, k) => (
            <button key={photo.src} type="button" className="pt-slide" onClick={() => { setOpen({ at: index }); track('galeria_abrir', { from: 'portada', at: index }, propId); }} aria-label={`Ampliar foto ${k + 1} de ${top.length}`}>
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={img(photo.src, 1600)} srcSet={srcSet(photo.src)} sizes="(max-width: 900px) 100vw, 1200px" alt={photo.alt} loading={k === 0 ? 'eager' : 'lazy'} fetchPriority={k === 0 ? 'high' : undefined} decoding="async" />
            </button>
          ))}
        </div>
      ) : (
        <div className="pt-track">{fallback}</div>
      )}
      {overlay && <div className="gal-top">{overlay}</div>}
      {top.length > 1 && (
        <>
          {i > 0 && <button type="button" className="story-nav prev" onClick={() => go(i - 1)} aria-label="Foto anterior">‹</button>}
          {i < top.length - 1 && <button type="button" className="story-nav next" onClick={() => go(i + 1)} aria-label="Foto siguiente">›</button>}
          <div className="pt-dots" aria-hidden="true">{top.map((x, k) => <span key={x.photo.src} className={k === i ? 'on' : ''} />)}</div>
        </>
      )}
      {photos.length > 1 && (
        <a className="gal-chip pt-all" href="#fotos" onClick={() => track('galeria_ir', { n: photos.length }, propId)}>
          <IconGrid size={18} /> Ver las {photos.length} fotos
        </a>
      )}
      {open && <Lightbox photos={photos} title={title} propId={propId} start={open.at} onClose={() => setOpen(null)} />}
    </div>
  );
}

/** Cuántas fotos se ven en el cuerpo de la ficha antes de "Ver las N fotos". */
const EN_CUERPO = 9;

/** Galería del cuerpo de la ficha: todas las fotos en grilla (por espacio cuando lo carguen). */
export function FotosGaleria({ photos, title, propId }: { photos: GalleryPhoto[]; title: string; propId?: number }) {
  const [open, setOpen] = useState<GalOpen>(null);
  if (!photos.length) return null;
  const groups = groupBySpace(photos.slice(0, EN_CUERPO));
  const show = (at: number | null) => { setOpen({ at }); track('galeria_abrir', { from: 'cuerpo', at }, propId); };
  return (
    <section id="fotos" className="fg" aria-label="Fotos">
      <h3 style={{ margin: '0 0 10px', fontSize: 17 }}>Fotos <span className="fg-n">{photos.length}</span></h3>
      {groups.map((g) => (
        <div key={g.key}>
          {g.name && <h4 className="fg-h">{g.name}</h4>}
          <div className="fg-grid">
            {g.items.map(({ photo, index }) => (
              <button key={photo.src} type="button" className="fg-item" onClick={() => show(index)} aria-label={`Ampliar foto ${index + 1} de ${photos.length}`}>
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={img(photo.src, 800)} alt={photo.alt} loading="lazy" decoding="async" />
                {photo.cover && <span className="fg-tag">Portada</span>}
                {index === EN_CUERPO - 1 && photos.length > EN_CUERPO && <span className="gal-more">+{photos.length - EN_CUERPO}</span>}
              </button>
            ))}
          </div>
        </div>
      ))}
      {photos.length > 1 && (
        <button type="button" className="btn btn-line" style={{ marginTop: 10 }} onClick={() => show(null)}>
          <IconGrid size={18} /> Ver las {photos.length} fotos en grande
        </button>
      )}
      {open && <Lightbox photos={photos} title={title} propId={propId} start={open.at} onClose={() => setOpen(null)} />}
    </section>
  );
}

function Lightbox({
  photos, title, propId, start, onClose,
}: {
  photos: GalleryPhoto[]; title: string; propId?: number; start: number | null; onClose: () => void;
}) {
  const [at, setAt] = useState<number | null>(start);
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
          <span style={{ width: 40 }} />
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
                <section key={g.key} aria-label={g.name || 'Todas las fotos'}>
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
  return (
    <div className="galx-view">
      <div className="galx-track" ref={track_}>
        {photos.map((ph, k) => (
          <div className="galx-slide" key={ph.src}>
            {Math.abs(k - at) <= 2 && (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={img(ph.src, 1600)} srcSet={srcSet(ph.src)} sizes="(max-width: 1600px) 100vw, 1600px" alt={ph.alt} decoding="async" />
            )}
            {ph.caption && <div className="galx-vcap">{ph.caption}</div>}
          </div>
        ))}
      </div>
      {at > 0 && <button type="button" className="story-nav prev" onClick={() => go(at - 1)} aria-label="Foto anterior">‹</button>}
      {at < photos.length - 1 && <button type="button" className="story-nav next" onClick={() => go(at + 1)} aria-label="Foto siguiente">›</button>}
    </div>
  );
}

/** QR al link de la página (propiedad, negocio o servicio): va abajo de quién la publica. */
export function QrBox({ path, kind, campaign = 'ficha', propId }: { path: string; kind: string; campaign?: string; propId?: number }) {
  const [copied, setCopied] = useState(false);
  const qs = `p=${encodeURIComponent(path)}&c=${encodeURIComponent(campaign)}`;
  return (
    <div className="box qr-box">
      <div className="qr-row">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={`/qr?${qs}`} alt={`Código QR que lleva a ${kind}`} width={112} height={112} loading="lazy" />
        <div>
          <strong>Abrí {kind} en el celu</strong>
          <p className="tiny" style={{ margin: '4px 0 0' }}>Escaneá el código con la cámara. También sirve para imprimirlo y pegarlo en la vidriera o en el cartel.</p>
        </div>
      </div>
      <div style={{ display: 'flex', gap: 8 }}>
        <button
          type="button"
          className="btn btn-line"
          style={{ flex: 1, minHeight: 38, fontSize: 13 }}
          onClick={() => {
            const u = new URL(path, location.origin);
            u.searchParams.set('utm_source', 'qr');
            u.searchParams.set('utm_medium', 'ficha');
            u.searchParams.set('utm_campaign', campaign);
            navigator.clipboard?.writeText(u.toString()).then(() => { setCopied(true); setTimeout(() => setCopied(false), 1800); }, () => null);
            track('qr_copiar', undefined, propId);
          }}
        >
          {copied ? '¡Copiado!' : 'Copiar link'}
        </button>
        <a className="btn btn-line" style={{ flex: 1, minHeight: 38, fontSize: 13 }} href={`/qr?${qs}&dl=1`} download onClick={() => track('qr_bajar', undefined, propId)}>
          <IconQr size={16} /> Bajar QR
        </a>
      </div>
    </div>
  );
}
