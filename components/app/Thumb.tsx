import { ZONE_ART } from '@/lib/zone-art';
import { ZoneShapes } from '../ZoneArt';
import type { ZoneId } from '@/lib/types';

export function Thumb({ photo, zona }: { photo?: string; zona: string }) {
  if (photo)
    // eslint-disable-next-line @next/next/no-img-element
    return <img className="thumb" src={photo + '-800.webp'} alt="" loading="lazy" />;
  const art = ZONE_ART[zona as ZoneId];
  return (
    <div className="thumb" style={{ background: art?.bg ?? 'var(--line-2)' }} aria-hidden="true">
      {art && <svg viewBox="-80 -66 160 94"><ZoneShapes id={zona as ZoneId} /></svg>}
    </div>
  );
}
