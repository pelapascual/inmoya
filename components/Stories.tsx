'use client';
import { useEffect, useRef, useState } from 'react';
import { ZoneShapes } from './ZoneArt';
import { MediaCard } from './ExternalMedia';
import { Badges, FavButton } from './PropertyCard';
import { ZONE_ART } from '@/lib/zone-art';
import { ZONES, avgM2, avgM2Barrio, zoneById, zoneName } from '@/lib/data';
import { parseMedia } from '@/lib/media';
import { track } from '@/lib/track';
import type { Prop } from '@/lib/types';

// Portada de la ficha estilo historias: se desliza con el dedo en el celu y con flechas o teclado en la compu.
// Los videos y recorridos son links externos que recién se cargan al tocar play.
export function Stories({ p, onClose, priceLabel }: { p: Prop; onClose?: () => void; priceLabel: string }) {
  const track_ = useRef<HTMLDivElement>(null);
  const [i, setI] = useState(0);
  const bg = ZONE_ART[p.zona].bg;
  const z = zoneById(p.zona);
  const mine = p.price / p.m2;
  const bAvg = avgM2Barrio(p.op, p.barrio);
  const zAvg = avgM2(p.op, p.zona);
  const mx = Math.max(mine, bAvg, zAvg);

  const photos = p.photos ?? [];
  const slides: { key: string; label: string; node: React.ReactNode }[] = [
    ...photos.map((src, k) => ({
      key: 'f' + k,
      label: `Foto ${k + 1} de ${photos.length}`,
      node: (
        <div className="slide-photo" style={{ background: bg }}>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src={src + '-1600.webp'}
            srcSet={`${src}-800.webp 800w, ${src}-1600.webp 1600w`}
            sizes="(max-width: 900px) 100vw, 900px"
            alt={`Foto ${k + 1}`}
            loading={k === 0 ? 'eager' : 'lazy'}
            decoding="async"
          />
        </div>
      ),
    })),
    ...(photos.length ? [] : [{
      key: 'portada',
      label: 'Portada',
      node: (
        <div className="slide-art" style={{ background: bg }}>
          <svg viewBox="-80 -66 160 94" aria-hidden="true" className="art-big">
            <ZoneShapes id={p.zona} scale={1.25} />
          </svg>
          <span className="slide-note">Ilustración de la zona · acá van las fotos de la inmobiliaria</span>
        </div>
      ),
    }]),
    ...p.media.map((m, k) => ({
      key: 'm' + k,
      label: m.title ?? parseMedia(m.url).label,
      node: (
        <div className={'slide-media' + (parseMedia(m.url).vertical ? ' vertical' : '')} style={{ background: `linear-gradient(135deg, ${bg}, #17153B)` }}>
          <MediaCard link={m} zone={p.zona} propId={p.id} />
        </div>
      ),
    })),
    {
      key: 'barrio',
      label: 'El barrio',
      node: (
        <div className="slide-info" style={{ background: 'linear-gradient(160deg, #221F4F, #17153B)' }}>
          <div>
            <span className="eyebrow" style={{ color: 'var(--mint)' }}>El barrio</span>
            <h3 className="display">{p.barrio}</h3>
            <p>{z.name}: {z.blurb}</p>
            <p className="tiny" style={{ color: 'var(--soft)' }}>{p.calle}. La dirección exacta la pasa la inmobiliaria.</p>
          </div>
          <svg viewBox="80 0 460 440" aria-hidden="true" className="slide-map">
            {ZONES.filter((zz) => zz.region === z.region).map((zz) => (
              <circle key={zz.id} cx={zz.x} cy={zz.y} r={60} fill={ZONE_ART[zz.id].bg} fillOpacity={zz.id === p.zona ? 1 : 0.22} />
            ))}
            <circle cx={p.x} cy={p.y} r={22} fill="#FF5B36" fillOpacity={0.3}>
              <animate attributeName="r" values="12;30;12" dur="2.4s" repeatCount="indefinite" />
            </circle>
            <circle cx={p.x} cy={p.y} r={9} fill="#FF5B36" stroke="#fff" strokeWidth={3} />
          </svg>
        </div>
      ),
    },
    {
      key: 'numeros',
      label: 'Los números',
      node: (
        <div className="slide-info" style={{ background: 'linear-gradient(160deg, #8C1D4F, #17153B)' }}>
          <div style={{ width: '100%' }}>
            <span className="eyebrow" style={{ color: 'var(--gold)' }}>Los números</span>
            <h3 className="display">{priceLabel}</h3>
            <div className="slide-bars">
              {[
                ['Esta propiedad', mine],
                ['Promedio ' + p.barrio, bAvg],
                ['Promedio ' + zoneName(p.zona), zAvg],
              ].map(([k, v]) => (
                <div key={k as string}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 14 }}>
                    <span>{k}</span>
                    <strong>{p.op === 'venta' ? 'USD ' : '$ '}{Math.round(v as number).toLocaleString('es-AR')}/m²</strong>
                  </div>
                  <div className="sb"><b style={{ width: `${((v as number) / mx) * 100}%` }} /></div>
                </div>
              ))}
            </div>
          </div>
        </div>
      ),
    },
  ];

  const goTo = (n: number) => {
    const el = track_.current;
    if (!el) return;
    const k = Math.max(0, Math.min(slides.length - 1, n));
    el.scrollTo({ left: k * el.clientWidth, behavior: 'smooth' });
  };
  useEffect(() => {
    const el = track_.current;
    if (!el) return;
    let t = 0;
    const on = () => {
      cancelAnimationFrame(t);
      t = requestAnimationFrame(() => {
        const n = Math.round(el.scrollLeft / el.clientWidth);
        setI((prev) => {
          if (prev !== n) track('story_slide', { n, of: slides.length }, p.id);
          return n;
        });
      });
    };
    el.addEventListener('scroll', on, { passive: true });
    return () => el.removeEventListener('scroll', on);
  }, [p.id, slides.length]);

  return (
    <div
      className="stories"
      tabIndex={0}
      aria-roledescription="carrusel"
      aria-label="Fotos, videos y datos de la propiedad"
      onKeyDown={(e) => {
        if (e.key === 'ArrowRight') goTo(i + 1);
        if (e.key === 'ArrowLeft') goTo(i - 1);
      }}
    >
      <div className="stories-track" ref={track_}>
        {slides.map((s, k) => (
          <div className="story" key={s.key} aria-label={`${k + 1} de ${slides.length}: ${s.label}`} role="group">
            {s.node}
          </div>
        ))}
      </div>
      <div className="stories-bars" aria-hidden="true">
        {slides.map((s, k) => (
          <span key={s.key} className={k < i ? 'done' : k === i ? 'now' : ''} />
        ))}
      </div>
      <div className="stories-top">
        <div className="tl">
          <Badges p={p} />
        </div>
        <div style={{ display: 'flex', gap: 8 }}>
          <FavButton id={p.id} />
          {onClose && (
            <button className="close-x" style={{ position: 'static' }} onClick={onClose} aria-label="Cerrar ficha">×</button>
          )}
        </div>
      </div>
      <div className="stories-label">{i + 1}/{slides.length} · {slides[i]?.label}</div>
      {i > 0 && <button className="story-nav prev" onClick={() => goTo(i - 1)} aria-label="Anterior">‹</button>}
      {i < slides.length - 1 && <button className="story-nav next" onClick={() => goTo(i + 1)} aria-label="Siguiente">›</button>}
    </div>
  );
}
