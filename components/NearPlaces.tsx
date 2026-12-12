import { nearby } from '@/lib/server/places';
import { fromMap } from '@/lib/geo-map';
import { PLACE_CATS } from '@/lib/places-cats';
import type { Prop } from '@/lib/types';

// "Qué hay cerca" en la ficha: lo más cercano de cada rubro, con distancia y minutos a pie.
const SHOW = ['super', 'farmacia', 'escuela', 'jardin', 'facultad', 'hospital', 'plaza', 'gimnasio', 'restaurante', 'cafe', 'veggie', 'sintacc', 'banco', 'nafta'] as const;

export function NearPlaces({ p }: { p: Prop }) {
  const exact = p.lat != null && p.lon != null;
  const pt = exact ? { lat: p.lat!, lon: p.lon! } : fromMap(p.x, p.y);
  const res = nearby(pt, [...SHOW], 2000).filter((r) => r.n > 0);
  if (!res.length) return null;
  const fm = (m: number) => (m < 1000 ? `${Math.round(m / 10) * 10} m` : `${(m / 1000).toFixed(1).replace('.', ',')} km`);
  return (
    <section className="section near-sec" aria-label="Qué hay cerca">
      <div className="section-head">
        <h2 className="h2">Qué hay cerca</h2>
        <span className="small">{exact ? 'A menos de 2 km de la propiedad' : 'Aproximado, según la zona'} · Datos © OpenStreetMap</span>
      </div>
      <div className="near-grid">
        {res.map((r) => {
          const c = PLACE_CATS.find((x) => x.id === r.cat)!;
          const t = r.top[0];
          return (
            <div key={r.cat} className="near-card">
              <span className="near-ic" style={{ background: c.color }} aria-hidden="true">{c.icon}</span>
              <div>
                <b>{c.plural}</b>
                <span className="near-top">{t.name} · {fm(t.m)}{t.m <= 2000 ? ` · ${Math.max(1, Math.round(t.m / 80))} min a pie` : ''}</span>
                <span className="small muted">{r.n} {r.n === 1 ? 'en 2 km' : 'en 2 km'}{r.top[1] ? ` · también ${r.top[1].name}` : ''}</span>
              </div>
            </div>
          );
        })}
      </div>
    </section>
  );
}
