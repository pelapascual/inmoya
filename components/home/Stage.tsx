'use client';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { ZoneShapes } from '../ZoneArt';
import { Seg } from '../Seg';
import { AhoraStrip } from './AhoraStrip';
import { Saludo } from './Saludo';
import { ZONES, avgM2, countByZone } from '@/lib/data';
import { ZONE_ART } from '@/lib/zone-art';
import type { Op, ZoneId } from '@/lib/types';
import { track } from '@/lib/track';
import type { HomeContent } from '@/lib/home-content';

const counts = countByZone('venta');
const countsA = countByZone('alquiler');

// En la portada separamos las zonas para que el dibujo respire.
const C0 = { x: 320, y: 230 };
const HZ = ZONES.map((z) => ({ ...z, x: Math.round(C0.x + (z.x - C0.x) * 1.2), y: Math.round(C0.y + (z.y - C0.y) * 1.16) }));
const hz = (id: string) => HZ.find((z) => z.id === id)!;
const ROADS = [['ciudad', 'gc'], ['gc', 'lujan'], ['ciudad', 'guay'], ['gc', 'maipu'], ['ciudad', 'lasheras'], ['gc', 'chacras'], ['guay', 'maipu']]
  .map(([a, b]) => `M${hz(a).x} ${hz(a).y} L${hz(b).x} ${hz(b).y}`)
  .join(' ');
const VB = { x: 30, y: -30, w: 580, h: 530 };

type Mode = Op | 'vender' | 'poner';
const MODES: [Mode, string][] = [['venta', 'Comprar'], ['alquiler', 'Alquilar'], ['vender', 'Vender'], ['poner', 'Poner en alquiler']];

const _HINTS = ['Casa con pileta en Chacras', 'Depto 2 dorm en Ciudad hasta 900 mil pesos', 'PH con patio en Maipú', 'Casa 3 dorm en Godoy Cruz'];

export function Stage({ regionName, countryName, hero }: { regionName: string; countryName: string; hero: HomeContent['hero'] }) {
  const HINTS = hero.hints.length ? hero.hints : _HINTS;
  const router = useRouter();
  const [hover, setHover] = useState<ZoneId | null>(null);
  // Comprar / Alquilar buscan; Vender / Poner en alquiler llevan al dueño a publicar.
  const [mode, setMode] = useState<Mode>('venta');
  const owner = mode === 'vender' || mode === 'poner';
  const [lastOp, setLastOp] = useState<Op>('venta');
  const op: Op = owner ? lastOp : (mode as Op);
  const pick = (m: Mode) => {
    if (m === 'venta' || m === 'alquiler') setLastOp(m);
    else track('stage_owner', { op: m === 'vender' ? 'venta' : 'alquiler' });
    setMode(m);
  };
  const [q, setQ] = useState('');
  const z = hover ? hz(hover) : null;
  const go = (id: ZoneId) => {
    track('stage_zone', { zone: id });
    router.push(`/buscar?${op === 'alquiler' ? 'op=alquiler&' : ''}zonas=${id}`);
  };
  const ask = (text: string) => {
    const t = text.trim();
    track('stage_ask', { q: t });
    window.dispatchEvent(new CustomEvent('ya:ask', { detail: { text: t ? `${op === 'alquiler' ? 'alquilar' : 'comprar'} ${t}` : '' } }));
    setQ('');
  };

  return (
    <section className="stage" aria-label="Portada">
      <div className="stars" aria-hidden="true" />
      <svg className="ridge" viewBox="0 0 1440 220" preserveAspectRatio="none" aria-hidden="true">
        <path d="M0 220 L0 120 L80 70 L140 110 L230 40 L300 95 L380 55 L470 120 L560 80 L640 130 L760 90 L860 140 L980 100 L1080 150 L1200 110 L1320 150 L1440 120 L1440 220 Z" className="ridge-a" />
        <path d="M0 220 L0 170 L120 130 L220 165 L340 120 L460 170 L600 140 L760 180 L920 150 L1100 185 L1260 160 L1440 180 L1440 220 Z" className="ridge-b" />
      </svg>

      <div className="stage-map">
        <svg viewBox={`${VB.x} ${VB.y} ${VB.w} ${VB.h}`} className="imap" role="group" aria-label={`Mapa ilustrado de ${regionName}. Elegí una zona para ver sus propiedades.`}>
          <path className="river" d="M120 470 C 230 440 330 480 430 445 S 560 405 610 430" stroke="#6FB7E0" strokeWidth="4" fill="none" strokeLinecap="round" opacity="0.55" />
          <path className="roads" d={ROADS} stroke="#3B3778" strokeWidth="3" strokeDasharray="2 9" strokeLinecap="round" fill="none" />
          {HZ.map((zz, i) => (
            <g
              key={zz.id}
              className={'zone' + (hover === zz.id ? ' on' : '')}
              style={{ animationDelay: `${0.2 + i * 0.09}s` }}
              tabIndex={0}
              role="link"
              aria-label={`${zz.name}: ${counts[zz.id]} en venta y ${countsA[zz.id]} en alquiler`}
              onMouseEnter={() => setHover(zz.id)}
              onMouseLeave={() => setHover(null)}
              onFocus={() => setHover(zz.id)}
              onBlur={() => setHover(null)}
              onClick={() => go(zz.id)}
              onKeyDown={(e) => (e.key === 'Enter' || e.key === ' ') && go(zz.id)}
            >
              <g className="bob" style={{ animationDelay: `${i * -0.9}s` }}>
                <g className="disk">
                  <circle cx={zz.x} cy={zz.y} r={62} fill={ZONE_ART[zz.id].bg} />
                  <circle className="ring" cx={zz.x} cy={zz.y} r={69} />
                  <ZoneShapes id={zz.id} x={zz.x} y={zz.y - 10} />
                </g>
                <g className="label">
                  <rect x={zz.x - 52} y={zz.y + 28} width={104} height={26} rx={13} fill="#FFFFFF" />
                  <text x={zz.x} y={zz.y + 45} textAnchor="middle" fill="#17153B" fontSize="12.5" fontWeight={700}>
                    {zz.name}
                  </text>
                </g>
              </g>
            </g>
          ))}
        </svg>
        {z && (
          <div className="map-tip" style={{ left: `${((z.x - VB.x) / VB.w) * 100}%`, top: `${((z.y - 66 - VB.y) / VB.h) * 100}%` }}>
            <strong>{z.name}</strong>
            <span className="small">{z.blurb}</span>
            <div style={{ display: 'flex', gap: 12, marginTop: 6, fontSize: 12 }}>
              <span><b>{counts[z.id]}</b> en venta</span>
              <span><b>{countsA[z.id]}</b> en alquiler</span>
            </div>
            <div style={{ fontSize: 12, color: 'var(--malbec)', fontWeight: 700, marginTop: 4 }}>
              USD {Math.round(avgM2('venta', z.id)).toLocaleString('es-AR')}/m² promedio · tocá para ver
            </div>
          </div>
        )}
      </div>

      <div className="wrap stage-copy">
        <Link href="#regiones" className="region-pill" data-track="region_pill">
          <span className="pin" aria-hidden="true" /> {regionName} · {countryName} <span style={{ opacity: 0.7 }}>cambiar</span>
        </Link>
        <AhoraStrip />
        <Saludo />
        <h1>
          {hero.title1}
          {hero.title2 && <><br /><em>{hero.title2}</em></>}
        </h1>
        {hero.lead && <p className="lead">{hero.lead}</p>}

        <form
          className="ya-composer"
          onSubmit={(e) => {
            e.preventDefault();
            ask(q);
          }}
        >
          <div className="ya-composer-top">
            <span className="ya-av" aria-hidden="true">moya</span>
            <span className="ya-hello">{owner ? '¿Sos dueño? Publicá tu propiedad.' : hero.hello}</span>
            <Seg dark label="Qué querés hacer" options={MODES} value={mode} onChange={pick} />
          </div>
          {owner ? (
            <div className="owner-cta">
              <div>
                <b>{mode === 'vender' ? 'Vendé tu propiedad sin vueltas' : 'Poné tu propiedad en alquiler'}</b>
                <p>Cargala como dueño directo y las consultas te llegan a tu WhatsApp. Pagás solo por aviso.</p>
              </div>
              <Link
                className="btn btn-primary"
                href={`/sumate?tipo=particular&op=${mode === 'vender' ? 'venta' : 'alquiler'}`}
                data-track="stage_owner_go"
              >
                {mode === 'vender' ? 'Publicar en venta' : 'Publicar en alquiler'}
              </Link>
            </div>
          ) : (
            <>
            <div className="ya-composer-row">
              <label htmlFor="stage-q" className="sr-only">Qué buscás</label>
              <input id="stage-q" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Ej: casa 3 dorm con patio en Godoy Cruz" autoComplete="off" />
              <button className="btn btn-primary" type="submit">Preguntarle a Moya</button>
            </div>
            <div className="ya-hints">
              {HINTS.map((h) => (
                <button key={h} type="button" onClick={() => ask(h)}>{h}</button>
              ))}
            </div>
            </>
          )}
        </form>
        <div className="stage-alt">
          <span>¿Preferís otra forma?</span>
          <Link href={op === 'alquiler' ? '/buscar?op=alquiler' : '/buscar'} data-track="stage_filtros">Buscar con filtros</Link>
          <span aria-hidden="true">·</span>
          <Link href="/busca-tu-casa" data-track="stage_btc">Buscá tu casa según tu semana</Link>
          <span aria-hidden="true">·</span>
          <span>o tocá una zona del mapa</span>
        </div>
      </div>
      <a href="#explorar" className="scroll-cue" aria-label="Ver más">
        <span />
      </a>
    </section>
  );
}
