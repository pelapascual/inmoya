import Link from 'next/link';
import { COUNTRIES, regionPath } from '@/lib/geo';
import { regionState } from '@/lib/geo-state';
import { geoMap } from '@/lib/server/geo-state';

export function RegionsGrid({ page = false }: { page?: boolean }) {
  const H = page ? 'h1' : 'h2';
  const gm = geoMap();
  const vis = (slug: string) => regionState(gm, slug);
  return (
    <section id="regiones" className={page ? 'section' : 'section reveal'} aria-label="Regiones">
      <div className="section-head">
        <div>
          <p className="eyebrow">Multizona</p>
          <H className="h2">Arrancamos por Gran Mendoza. Vamos por más.</H>
          <p className="muted" style={{ margin: '6px 0 0' }}>Cada región con sus zonas, sus barrios y su moneda. Elegí dónde buscar o anotate para enterarte cuando llegamos.</p>
        </div>
      </div>
      <div className="regions">
        {COUNTRIES.filter((c) => c.provinces.some((p) => p.regions.some((r) => vis(r.slug) !== 'apagada'))).map((c) => (
          <div key={c.code} className="panel region-country">
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline' }}>
              <strong className="display" style={{ fontSize: 22 }}>{c.name}</strong>
              <span className="tiny">{c.currency}{c.usdCommon ? ' y USD' : ''}</span>
            </div>
            {c.provinces.filter((p) => p.regions.some((r) => vis(r.slug) !== 'apagada')).map((p) => (
              <div key={p.slug} className="region-prov">
                <span className="tiny" style={{ textTransform: 'uppercase', letterSpacing: '.08em', fontWeight: 700 }}>{p.name}</span>
                <div className="chips">
                  {p.regions.filter((r) => vis(r.slug) !== 'apagada').map((r) => ({ ...r, live: vis(r.slug) === 'activa' })).map((r) => (
                    <Link key={r.slug} href={regionPath(c.code, p.slug, r.slug)} className={'region-chip' + (r.live ? ' live' : '')} data-track="region" data-label={r.name}>
                      {r.live && <span className="dotlive" aria-hidden="true" />}
                      {r.name}
                      {!r.live && <span className="soon">pronto</span>}
                    </Link>
                  ))}
                </div>
              </div>
            ))}
          </div>
        ))}
      </div>
    </section>
  );
}
