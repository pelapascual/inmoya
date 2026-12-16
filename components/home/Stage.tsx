'use client';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { ZoneShapes } from '../ZoneArt';
import { Seg } from '../Seg';
import { AhoraStrip } from './AhoraStrip';
import { Saludo } from './Saludo';
import { avgM2, countByZone, zonesOf } from '@/lib/data';
import { ZONE_ART } from '@/lib/zone-art';
import type { Op, ZoneId } from '@/lib/types';
import { track } from '@/lib/track';
import type { HomeContent } from '@/lib/home-content';
import { Mic } from '@/components/ya/Mic';

const counts = countByZone('venta');
const countsA = countByZone('alquiler');

// En la portada separamos las zonas para que el dibujo respire. Cada región dibuja solo sus zonas.
const C0 = { x: 320, y: 230 };
const ROADS_BY_REGION: Record<string, string[][]> = {
  'gran-mendoza': [['ciudad', 'gc'], ['gc', 'lujan'], ['ciudad', 'guay'], ['gc', 'maipu'], ['ciudad', 'lasheras'], ['gc', 'chacras'], ['guay', 'maipu']],
  'gran-cordoba': [['nvacba', 'cerro']],
  bariloche: [['brc', 'llao']],
};
const layout = (region: string, off: string[] = []) => {
  const HZ = zonesOf(region).filter((z) => !off.includes(z.id)).map((z) => ({ ...z, x: Math.round(C0.x + (z.x - C0.x) * 1.2), y: Math.round(C0.y + (z.y - C0.y) * 1.16) }));
  const hz = (id: string) => HZ.find((z) => z.id === id)!;
  const ROADS = (ROADS_BY_REGION[region] ?? []).filter(([a, b]) => HZ.some((z) => z.id === a) && HZ.some((z) => z.id === b)).map(([a, b]) => `M${hz(a).x} ${hz(a).y} L${hz(b).x} ${hz(b).y}`).join(' ');
  return { HZ, hz, ROADS };
};
const VB = { x: 30, y: -30, w: 580, h: 530 };

type Mode = Op | 'vender' | 'poner' | 'poner-temp';
// Alquilar (por mes, contrato) y Temporario (por noche) van separados, así no se mezclan.
const MODES: [Mode, string][] = [['venta', 'Comprar'], ['alquiler', 'Alquilar'], ['temporario', 'Temporario'], ['vender', 'Vender'], ['poner', 'Poner en alquiler'], ['poner-temp', 'Poner en temporario']];
const COPY: Record<Op, { hello?: string; ph: string; btn: string; word: string }> = {
  venta: { ph: 'Ej: casa 3 dorm con patio en Godoy Cruz', btn: 'Preguntarle a Moya', word: 'comprar' },
  alquiler: { hello: 'Alquiler por mes, con contrato. Contame qué buscás.', ph: 'Ej: depto 2 dorm en Ciudad', btn: 'Buscar alquiler', word: 'alquilar' },
  temporario: { hello: 'Por noche o por semana. ¿Cuántos son y cuándo venís?', ph: 'Ej: depto para 4, 5 noches', btn: 'Buscar temporario', word: 'temporario' },
};

export function Stage({ regionName, countryName, hero, region = 'gran-mendoza', offZones = [] }: { regionName: string; countryName: string; hero: HomeContent['hero']; region?: string; offZones?: string[] }) {
  const router = useRouter();
  const { HZ, hz, ROADS } = layout(region, offZones);
  const [hover, setHover] = useState<ZoneId | null>(null);
  // Comprar / Alquilar buscan; Vender / Poner en alquiler llevan al dueño a publicar.
  const [mode, setMode] = useState<Mode>('venta');
  const owner = mode === 'vender' || mode === 'poner' || mode === 'poner-temp';
  // Qué publica el dueño: venta, alquiler por mes o temporario.
  const ownerOp: Op = mode === 'vender' ? 'venta' : mode === 'poner-temp' ? 'temporario' : 'alquiler';
  const OWNER_TXT: Record<Op, { t: string; btn: string }> = {
    venta: { t: 'Vendé tu propiedad sin vueltas', btn: 'Publicar en venta' },
    alquiler: { t: 'Poné tu propiedad en alquiler', btn: 'Publicar en alquiler' },
    temporario: { t: 'Alquilala por noche o por semana', btn: 'Publicar temporario' },
  };
  const [lastOp, setLastOp] = useState<Op>('venta');
  const op: Op = owner ? lastOp : (mode as Op);
  const pick = (m: Mode) => {
    if (m === 'venta' || m === 'alquiler' || m === 'temporario') setLastOp(m);
    else track('stage_owner', { op: m === 'vender' ? 'venta' : m === 'poner-temp' ? 'temporario' : 'alquiler' });
    setMode(m);
  };
  const [q, setQ] = useState('');
  const [micMsg, setMicMsg] = useState('');
  const z = hover ? hz(hover) : null;
  const go = (id: ZoneId) => {
    track('stage_zone', { zone: id });
    router.push(`/buscar?${op !== 'venta' ? `op=${op}&` : ''}zonas=${id}`);
  };
  const ask = (text: string) => {
    const t = text.trim();
    track('stage_ask', { q: t });
    window.dispatchEvent(new CustomEvent('ya:ask', { detail: { text: t ? `${COPY[op].word} ${t}` : '' } }));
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
        {region === 'gran-mendoza' && <AhoraStrip />}
        <Saludo />
        <h1>
          {hero.title1}
          {hero.title2 && <><br /><em>{hero.title2}</em></>}
        </h1>

        <form
          className={'ya-composer' + ((owner ? ownerOp : op) === 'temporario' ? ' is-temp' : '')}
          onSubmit={(e) => {
            e.preventDefault();
            ask(q);
          }}
        >
          <div className="ya-composer-top">
            <span className="ya-av" aria-hidden="true">moya</span>
            <span className="ya-hello">{owner ? '¿Sos dueño? Publicá tu propiedad.' : COPY[op].hello ?? hero.hello}</span>
            <Seg dark label="Qué querés hacer" options={MODES} value={mode} onChange={pick} />
          </div>
          {owner ? (
            <div className="owner-cta">
              <div>
                <b>{OWNER_TXT[ownerOp].t}</b>
                <p>Cargala como dueño directo y las consultas te llegan a tu WhatsApp. Pagás solo por aviso.</p>
              </div>
              <Link
                className="btn btn-primary"
                href={`/sumate?tipo=particular&op=${ownerOp}`}
                data-track="stage_owner_go"
              >
                {OWNER_TXT[ownerOp].btn}
              </Link>
            </div>
          ) : (
            <>
            <div className="ya-composer-row">
              <label htmlFor="stage-q" className="sr-only">Qué buscás</label>
              <input id="stage-q" value={q} onChange={(e) => setQ(e.target.value)} placeholder={COPY[op].ph} autoComplete="off" />
              <Mic onText={(t, final) => (final ? (setQ(t), setMicMsg(''), ask(t)) : setQ(t))} onFail={setMicMsg} />
              <button className="btn btn-primary" type="submit">{COPY[op].btn}</button>
            </div>
            {micMsg && <p className="ya-mic-msg" role="status">{micMsg}</p>}
            </>
          )}
        </form>
      </div>
      <a href="#novedades" className="scroll-cue" aria-label="Ver más">
        <span />
      </a>
    </section>
  );
}
