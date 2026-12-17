'use client';
import { capacity, capLabel } from '@/lib/capacity';
import Link from 'next/link';
import { onFavAdded, onFavRemoved } from '@/lib/watch-client';
import { useEffect, useRef } from 'react';
import { ZoneArt } from './ZoneArt';
import { ShareButton } from './ShareButton';
import { Icon360, IconHeart, IconHeartFill, IconInstagram, IconVideo } from './Icons';
import { ZONE_ART } from '@/lib/zone-art';
import { attrsLine, tipoDef } from '@/lib/tipos';
import { DOLAR, conv, freshLabel, fmtC, m2Compare, native, propSlug, propTitle, zoneName } from '@/lib/data';
import { toggleFav, useFavs } from '@/lib/favs';
import { observeSeen, track } from '@/lib/track';
import type { Currency, Prop } from '@/lib/types';
import { OP_TXT } from '@/lib/temporario';

export function priceLines(p: Prop, cur: Currency, rate = DOLAR) {
  const nat = native(p);
  const per = OP_TXT[p.op].per;
  const main = fmtC(conv(p.price, nat, cur, rate), cur) + per;
  const other: Currency = cur === 'USD' ? 'ARS' : 'USD';
  const alt = '≈ ' + fmtC(conv(p.price, nat, other, rate), other) + per;
  return { main, alt };
}

export function Badges({ p }: { p: Prop }) {
  return (
    <>
      {p.days <= 5 && <span className="badge dark">Nueva</span>}
      {p.drop > 0 && <span className="badge warn">Bajó de precio</span>}
      {p.priv && <span className="badge blue">Barrio privado</span>}
      {p.credito && p.op === 'venta' && <span className="badge">Apto crédito</span>}
    </>
  );
}

export function FavButton({ id }: { id: number }) {
  const favs = useFavs();
  const on = favs.includes(id);
  return (
    <button
      type="button"
      className="fav"
      aria-pressed={on}
      aria-label={on ? 'Quitar de guardadas' : 'Guardar'}
      onClick={(e) => {
        e.preventDefault();
        e.stopPropagation();
        toggleFav(id);
        track(on ? 'unfav' : 'fav', undefined, id);
        if (on) onFavRemoved(id);
        else void onFavAdded(id);
      }}
    >
      {on ? <IconHeartFill size={18} /> : <IconHeart size={18} />}
    </button>
  );
}

export function PropertyCard({
  p,
  cur,
  onOpen,
  selected,
  index = 0,
  dist,
  rate,
}: {
  p: Prop;
  /** Dólar para convertir el precio (el del día en el buscador). */
  rate?: number;
  /** "Más cerca mío": texto de la distancia ("a 1,2 km de vos"). */
  dist?: string;
  cur?: Currency;
  onOpen?: (id: number) => void;
  selected?: boolean;
  index?: number;
}) {
  const c = cur ?? native(p);
  const { main, alt } = priceLines(p, c, rate);
  const cmp = m2Compare(p);
  const hasVideo = p.media.some((m) => !/matterport|360/.test(m.url));
  const has360 = p.media.some((m) => /matterport|360/.test(m.url));
  const ref = useRef<HTMLAnchorElement>(null);
  useEffect(() => observeSeen(ref.current, p.id), [p.id]);
  const photo = p.photos?.[0];
  return (
    <Link
      ref={ref}
      href={`/propiedad/${propSlug(p)}`}
      className={'pcard' + (selected ? ' sel' : '')}
      style={{ animationDelay: `${Math.min(index, 12) * 40}ms` }}
      onClick={(e) => {
        if (onOpen && !e.metaKey && !e.ctrlKey) {
          e.preventDefault();
          onOpen(p.id);
        }
      }}
      data-track="card_open"
      data-prop={p.id}
      prefetch={false}
    >
      <div className="cover" style={{ background: ZONE_ART[p.zona].bg }}>
        {photo ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={photo + '-800.webp'} alt="" className="cover-photo" loading={index < 3 ? 'eager' : 'lazy'} decoding="async" />
        ) : (
          <ZoneArt id={p.zona} className="art" />
        )}
        <div className="tl" style={{ right: 104 }}>
          {p.featured && <span className="badge gold">Destacada</span>}
          <Badges p={p} />
        </div>
        <ShareButton variant="icon" path={`/propiedad/${propSlug(p)}`} title={propTitle(p)} text={`Mirá esta propiedad en inmoya: ${propTitle(p)}, ${main}`} campaign="propiedad" prop={p.id} />
        <FavButton id={p.id} />
        <div className="br">
          {hasVideo && <span className="badge media-dot"><IconVideo size={14} /> Video</span>}
          {has360 && <span className="badge media-dot"><Icon360 size={14} /> 360°</span>}
          {p.instagram && <span className="badge media-dot"><IconInstagram size={14} /></span>}
          <span className="badge">{freshLabel(p)}</span>
        </div>
      </div>
      {!p.business && <div className="demo-band" title="Propiedad de ejemplo cargada por inmoya para mostrar cómo funciona el sitio">DEMO · propiedad de ejemplo</div>}
      <div className="pbody">
        <div className="price-row">
          <span className="price">{main}</span>
          <span className="alt">{alt}</span>
        </div>
        <span className="tiny">{p.exp ? `+ $ ${p.exp.toLocaleString('es-AR')} expensas` : 'Sin expensas'}</span>
        <strong style={{ fontSize: 15 }}>{p.title || propTitle(p)}</strong>
        {(() => { const c = capacity(p); return c ? <span className="small card-cap" title="Calculado por dormitorios, metros y baños"><IconPeople /> {capLabel(c)}</span> : null; })()}
        {p.rating && <span className="small card-rating"><span aria-hidden="true">★</span> {p.rating.avg.toFixed(1)} <span className="muted">({p.rating.n} {p.rating.n === 1 ? 'opinión' : 'opiniones'})</span></span>}
        <span className="small">
          {p.calle} · {p.barrio}, {zoneName(p.zona)}
        </span>
        {dist && <span className="small card-dist"><IconPin /> {dist}</span>}
        {tipoDef(p.tipo).rooms ? (
          <span className="small">
            {p.m2} m² cub. · {p.amb} amb. · {p.baths} {p.baths > 1 ? 'baños' : 'baño'}
            {p.cochera ? ' · cochera' : ''}
            {p.pileta ? ' · pileta' : ''}
            {p.patio ? ' · patio' : ''}
          </span>
        ) : (
          <span className="small">
            {[tipoDef(p.tipo).short, tipoDef(p.tipo).group === 'campo' ? '' : `${(tipoDef(p.tipo).group === 'terreno' ? p.m2t : p.m2).toLocaleString('es-AR')} m²`, ...attrsLine(p.tipo, p.attrs).slice(0, 3)].filter(Boolean).join(' · ')}
          </span>
        )}
        {cmp && (
          <span className={'m2tag ' + cmp.tone}>
            {fmtC(conv(p.price, native(p), c, rate) / p.m2, c)}/m² · {cmp.text}
          </span>
        )}
        <span className="tiny">{p.business ? `Publica ${p.business.name}${p.business.verified ? ' · verificada' : ''}` : p.src > 1 ? `La publican ${p.src} inmobiliarias · compará contactos` : 'Publicada por 1 inmobiliaria'}</span>
      </div>
    </Link>
  );
}

const IconPin = () => (
  <svg viewBox="0 0 24 24" width="14" height="14" aria-hidden="true" style={{ verticalAlign: '-2px' }}><path fill="currentColor" d="M12 2a7 7 0 0 0-7 7c0 5 7 13 7 13s7-8 7-13a7 7 0 0 0-7-7Zm0 9.5A2.5 2.5 0 1 1 12 6.5a2.5 2.5 0 0 1 0 5Z" /></svg>
);

const IconPeople = () => (
  <svg viewBox="0 0 24 24" width="14" height="14" aria-hidden="true" style={{ verticalAlign: '-2px' }}><path fill="currentColor" d="M9 11a3.5 3.5 0 1 0 0-7 3.5 3.5 0 0 0 0 7Zm7 0a3 3 0 1 0 0-6 3 3 0 0 0 0 6ZM2 19c0-3.3 3.1-6 7-6s7 2.7 7 6v1H2v-1Zm15.5 1v-1c0-1.9-.8-3.6-2.1-4.9.5-.1 1-.1 1.6-.1 3.3 0 6 2.2 6 5v1h-5.5Z" /></svg>
);
