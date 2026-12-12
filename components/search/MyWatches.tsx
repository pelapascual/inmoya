'use client';
import Link from 'next/link';
import { useEffect, useState } from 'react';
import { PropertyCard } from '../PropertyCard';
import { useFavs } from '@/lib/favs';
import { propById, fmtC, native } from '@/lib/data';
import { useLive } from '@/lib/live';
import { askWatch, watchToken } from '@/lib/watch-client';
import { ShareButton } from '../ShareButton';

type W = { listing: number; price: number | null; status: string | null; since: number; events: { kind: string; label: string; old_price: number | null; new_price: number | null; ts: number }[] };

/** Favoritos guardados en este celu o compu, con lo que pasó con cada uno. */
export function MyWatches() {
  const favs = useFavs();
  useLive();
  const [ws, setWs] = useState<W[]>([]);
  const [tk, setTk] = useState('');
  useEffect(() => {
    const t = watchToken();
    setTk(t);
    if (t) fetch('/api/favoritos', { method: 'PUT', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ tokens: [t] }) }).then((r) => r.json()).then(setWs).catch(() => {});
  }, [favs.length]);
  const props = favs.map((id) => propById(id)).filter(Boolean) as NonNullable<ReturnType<typeof propById>>[];
  return (
    <section style={{ display: 'grid', gap: 14, marginBottom: 28 }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', gap: 10, flexWrap: 'wrap' }}>
        <h2 className="display" style={{ fontSize: 24, margin: 0 }}>Favoritos ♥</h2>
        <span className="small">{tk ? 'Te avisamos si bajan de precio, se reservan o vuelven a estar' : 'Guardadas en este dispositivo'}</span>
        {props.length > 0 && <ShareButton path={'/lista?ids=' + props.map((p) => p.id).join(',')} title="Mis favoritas en inmoya" text={`Te paso ${props.length === 1 ? 'una propiedad que me gustó' : `${props.length} propiedades que me gustaron`} en inmoya`} campaign="favoritos" label="Compartir mis favoritas" />}
      </div>
      {!props.length ? (
        <div className="al-empty"><p>Tocá el corazón de cualquier propiedad y aparece acá. Si querés, te avisamos cuando baje de precio.</p><div className="row"><Link href="/buscar" className="btn btn-primary">Ir al buscador</Link></div></div>
      ) : (
        <div className="grid-cards">
          {props.map((p, i) => {
            const w = ws.find((x) => x.listing === p.id);
            const e = w?.events[0];
            return (
              <div key={p.id} className="wt-card">
                {e ? <div className={`wt-ev wt-${e.kind}`}>{e.label}{e.kind === 'baja' && e.old_price && e.new_price ? `: de ${fmtC(e.old_price, native(p))} a ${fmtC(e.new_price, native(p))}` : ''}</div>
                  : w ? <div className="wt-ev">Te avisamos si cambia</div>
                  : <button className="wt-ev wt-off" onClick={() => askWatch(p.id)}>Avisame si baja</button>}
                <PropertyCard p={p} index={i} />
              </div>
            );
          })}
        </div>
      )}
    </section>
  );
}
