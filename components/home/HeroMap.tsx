'use client';
import { useRouter } from 'next/navigation';
import { useRef, useState } from 'react';
import { ZoneShapes } from '../ZoneArt';
import { ZONES, avgM2, countByZone } from '@/lib/data';
import { ZONE_ART } from '@/lib/zone-art';
import type { ZoneId } from '@/lib/types';

const counts = countByZone('venta');

// En la portada separamos un poco las zonas para que respire el dibujo.
const C0 = { x: 320, y: 230 };
const HZ = ZONES.map((z) => ({ ...z, x: Math.round(C0.x + (z.x - C0.x) * 1.16), y: Math.round(C0.y + (z.y - C0.y) * 1.13) }));
const hz = (id: string) => HZ.find((z) => z.id === id)!;
const ROADS = [['ciudad', 'gc'], ['gc', 'lujan'], ['ciudad', 'guay'], ['gc', 'maipu'], ['ciudad', 'lasheras'], ['gc', 'chacras']]
  .map(([a, b]) => `M${hz(a).x} ${hz(a).y} L${hz(b).x} ${hz(b).y}`)
  .join(' ');
const PEAKS: [number, number, number, number][] = [
  [92, 60, 30, 62], [128, 96, 26, 50], [84, 150, 32, 66], [120, 200, 24, 46], [80, 250, 30, 60], [112, 300, 26, 52], [76, 352, 32, 64], [110, 400, 24, 46], [72, 455, 30, 58],
];
const countsA = countByZone('alquiler');

export function HeroMap() {
  const router = useRouter();
  const [hover, setHover] = useState<ZoneId | null>(null);
  const box = useRef<HTMLDivElement>(null);
  const z = hover ? HZ.find((x) => x.id === hover)! : null;
  const go = (id: ZoneId) => router.push('/buscar?zonas=' + id);
  return (
    <div ref={box} style={{ position: 'relative' }}>
      <svg viewBox="40 -20 540 500" className="imap" role="group" aria-label="Mapa ilustrado de Gran Mendoza. Elegí una zona para ver sus propiedades.">
        <defs>
          <linearGradient id="mtn" x1="0" x2="0" y1="0" y2="1">
            <stop offset="0" stopColor="#3A4C59" />
            <stop offset="1" stopColor="#1E3040" />
          </linearGradient>
        </defs>
        {/* Cordillera al oeste: cerros dibujados, con nieve */}
        {PEAKS.map(([x, y, w, h], i) => (
          <g key={i} className="peak" style={{ animationDelay: `${i * 0.05}s` }}>
            <path d={`M${x - w} ${y} L${x} ${y - h} L${x + w} ${y} Z`} fill={i % 2 ? '#2A3A46' : '#34495A'} />
            <path d={`M${x - w * 0.32} ${y - h * 0.68} L${x} ${y - h} L${x + w * 0.32} ${y - h * 0.68} L${x + w * 0.12} ${y - h * 0.6} L${x} ${y - h * 0.7} L${x - w * 0.14} ${y - h * 0.6} Z`} fill="#E8EEF2" />
          </g>
        ))}
        {/* Río Mendoza */}
        <path className="river" d="M150 455 C 240 430 330 470 420 440 S 520 400 560 420" stroke="#4E9AC7" strokeWidth="4" fill="none" strokeLinecap="round" opacity="0.6" />
        {/* Rutas */}
        <path d={ROADS} stroke="#2A3A46" strokeWidth="3" strokeDasharray="2 8" strokeLinecap="round" fill="none" />
        {HZ.map((zz, i) => (
          <g
            key={zz.id}
            className={'zone' + (hover === zz.id ? ' on' : '')}
            style={{ animationDelay: `${0.15 + i * 0.08}s` }}
            tabIndex={0}
            role="link"
            aria-label={`${zz.name}: ${counts[zz.id]} propiedades en venta`}
            onMouseEnter={() => setHover(zz.id)}
            onMouseLeave={() => setHover(null)}
            onFocus={() => setHover(zz.id)}
            onBlur={() => setHover(null)}
            onClick={() => go(zz.id)}
            onKeyDown={(e) => (e.key === 'Enter' || e.key === ' ') && go(zz.id)}
            data-track="hero_map_zone"
            data-label={zz.name}
          >
            <g className="bob" style={{ animationDelay: `${i * -0.9}s` }}>
              <g className="disk">
                <circle cx={zz.x} cy={zz.y} r={60} fill={ZONE_ART[zz.id].bg} />
                <circle className="ring" cx={zz.x} cy={zz.y} r={66} />
                <ZoneShapes id={zz.id} x={zz.x} y={zz.y - 10} />
              </g>
              <g className="label">
                <rect x={zz.x - 50} y={zz.y + 26} width={100} height={24} rx={12} fill="#13212C" />
                <text x={zz.x} y={zz.y + 42} textAnchor="middle" fill="#fff" fontSize="12" fontWeight={600}>
                  {zz.name}
                </text>
              </g>
            </g>
          </g>
        ))}
      </svg>
      {z && (
        <div className="map-tip" style={{ left: `${((z.x - 40) / 540) * 100}%`, top: `${((z.y - 60 + 20) / 500) * 100}%` }}>
          <strong>{z.name}</strong>
          <span className="small">{z.blurb}</span>
          <div style={{ display: 'flex', gap: 12, marginTop: 6, fontSize: 12 }}>
            <span><b>{counts[z.id]}</b> en venta</span>
            <span><b>{countsA[z.id]}</b> en alquiler</span>
          </div>
          <div style={{ fontSize: 12, color: '#0B6B53', fontWeight: 600, marginTop: 4 }}>
            USD {Math.round(avgM2('venta', z.id)).toLocaleString('es-AR')}/m² promedio
          </div>
        </div>
      )}
    </div>
  );
}
