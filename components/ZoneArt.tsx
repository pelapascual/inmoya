import { ZONE_ART } from '@/lib/zone-art';
import type { ZoneId } from '@/lib/types';

/** Dibujo de la zona como grupo SVG, centrado en (x, y). */
export function ZoneShapes({ id, x = 0, y = 0, scale = 1 }: { id: ZoneId; x?: number; y?: number; scale?: number }) {
  return (
    <g transform={`translate(${x} ${y}) scale(${scale})`}>
      {ZONE_ART[id].shapes.map((sh, i) => (
        <path
          key={i}
          d={sh.d}
          fill={sh.f}
          stroke={sh.s ?? 'none'}
          strokeWidth={sh.s ? 2.2 : 0}
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      ))}
    </g>
  );
}

/** Ilustración suelta (para tarjetas y portadas). */
export function ZoneArt({ id, className }: { id: ZoneId; className?: string }) {
  return (
    <svg viewBox="-50 -48 100 72" aria-hidden="true" className={className}>
      <ZoneShapes id={id} />
    </svg>
  );
}
