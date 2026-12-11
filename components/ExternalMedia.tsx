'use client';
import { useState } from 'react';
import { parseMedia } from '@/lib/media';
import { Icon360, IconInstagram, IconPlay, IconVideo } from './Icons';
import { track } from '@/lib/track';
import type { MediaLink } from '@/lib/types';
import { ZONE_ART } from '@/lib/zone-art';
import type { ZoneId } from '@/lib/types';
import { ZoneArt } from './ZoneArt';

// "Fachada": mostramos una tarjeta liviana y el reproductor externo (YouTube, Instagram, etc.)
// se carga solo cuando la persona lo toca. Así la ficha abre al instante y no usamos almacenamiento propio.
export function MediaCard({ link, zone, propId }: { link: MediaLink; zone: ZoneId; propId: number }) {
  const m = parseMedia(link.url);
  const [on, setOn] = useState(false);
  const Icon = m.kind === 'instagram' ? IconInstagram : m.kind === 'tour360' ? Icon360 : IconVideo;
  return (
    <div className={'media-card' + (m.vertical ? ' vertical' : '')} style={{ background: m.thumb && !m.demo ? 'var(--ink)' : ZONE_ART[zone].bg }}>
      {!on && (
        <button
          type="button"
          className="media-hit"
          onClick={() => {
            track('media_play', { kind: m.kind }, propId);
            setOn(true);
          }}
          aria-label={`Reproducir: ${link.title ?? m.label}`}
        >
          {m.thumb && !m.demo ? (
            <img src={m.thumb} alt="" loading="lazy" decoding="async" />
          ) : (
            <ZoneArt id={zone} className="art" />
          )}
          <span className="play">{m.kind === 'tour360' ? <Icon360 size={26} /> : <IconPlay size={24} />}</span>
          <span className="meta" style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
            <Icon size={16} /> {link.title ?? m.label} · {m.label}
          </span>
        </button>
      )}
      {on && m.demo && (
        <span className="demo">
          Ejemplo: cuando la inmobiliaria pegue su link de {m.label}, el video se reproduce acá mismo, cargado directo desde {m.label}.
        </span>
      )}
      {on && !m.demo && m.embed && (
        <iframe src={m.embed} title={link.title ?? m.label} allow="autoplay; encrypted-media; fullscreen; picture-in-picture; xr-spatial-tracking" allowFullScreen loading="lazy" />
      )}
      {on && !m.demo && !m.embed && (
        <span className="demo">
          <a href={m.url} target="_blank" rel="noopener noreferrer" style={{ color: 'var(--mint)' }}>Abrir en {m.label}</a>
        </span>
      )}
    </div>
  );
}

export function ExternalMedia({ media, instagram, zone, propId }: { media: MediaLink[]; instagram?: string; zone: ZoneId; propId: number }) {
  if (!media.length && !instagram) return null;
  return (
    <div>
      <h3 style={{ margin: '0 0 10px', fontSize: 17 }}>Videos y recorridos</h3>
      <div className="media-grid">
        {media.map((l) => (
          <MediaCard key={l.url} link={l} zone={zone} propId={propId} />
        ))}
      </div>
      {instagram && (
        <a href={instagram} target="_blank" rel="noopener noreferrer" className="btn btn-line" style={{ marginTop: 12 }} data-track="instagram" data-prop={propId}>
          <IconInstagram size={18} /> Ver la publicación en Instagram
        </a>
      )}
      <p className="tiny" style={{ marginTop: 8 }}>Los videos se cargan desde la plataforma original recién cuando tocás play.</p>
    </div>
  );
}
