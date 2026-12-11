import Link from 'next/link';
import { ZONES } from '@/lib/data';
import { ZONE_ART } from '@/lib/zone-art';
import { ZoneShapes } from '../ZoneArt';

export function AuthSide({ title, text }: { title: string; text: string }) {
  return (
    <aside className="art-side">
      <Link href="/" className="logo brand-logo" aria-label="inmoya, inicio">inmo<b>ya</b></Link>
      <svg viewBox="80 0 460 440" className="bgmap" aria-hidden="true">
        {ZONES.map((z, i) => (
          <g key={z.id} transform={`translate(${z.x} ${z.y})`}>
            <circle r={58} fill={ZONE_ART[z.id].bg} opacity={0.9} style={{ animation: `pop .7s ${i * 80}ms var(--spring) both` }} />
            <g transform="scale(0.55)"><ZoneShapes id={z.id} /></g>
          </g>
        ))}
      </svg>
      <div style={{ position: 'relative', display: 'flex', flexDirection: 'column', gap: 12 }}>
        <h2>{title}</h2>
        <p>{text}</p>
      </div>
    </aside>
  );
}
