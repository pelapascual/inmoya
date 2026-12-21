import Link from 'next/link';
import { DEFAULT_PLANS } from '@/lib/plans';
import { ivaLabel } from '@/lib/server/payconf';
import { founderSlots, launch } from '@/lib/server/launch';
import { CreditSim } from './CreditSim';
import type { HomeContent } from '@/lib/home-content';

// Secciones que antes estaban en la portada y ahora viven en sus propias páginas
// (/servicios y /para-inmobiliarias). Los textos se siguen editando desde Super admin > Portada y textos.

// Íconos y colores de cada servicio (los textos se editan desde el super admin).
const SERVICE_LOOK = [
  { bg: '#E7F5EF', fg: '#0B6B53', icon: 'M3 21h18M5 21V10l7-5 7 5v11M9 21v-6h6v6' },
  { bg: '#E3E8F7', fg: '#34508A', icon: 'M12 3l8 3v6c0 5-3.5 8-8 9-4.5-1-8-4-8-9V6z' },
  { bg: '#F5E6DA', fg: '#9A3412', icon: 'M4 20h16M7 16V9M12 16V5M17 16v-4' },
  { bg: '#E9E4F2', fg: '#5B3F8C', icon: 'M2 7h11v10H2zM13 10h5l3 3v4h-8M6 19a2 2 0 1 0 .01 0M17 19a2 2 0 1 0 .01 0' },
  { bg: '#F2EBD9', fg: '#7A5A14', icon: 'M6 3h9l3 3v15H6zM9 10h6M9 14h6M9 18h3' },
  { bg: '#E0EEF2', fg: '#1F6378', icon: 'M14 4l6 6-10 10H4v-6zM12 6l6 6' },
];

/** Destino de cada servicio cuando no tiene link cargado: solo los que ya existen en el sitio. */
function serviceLink(title: string): string | null {
  const t = title.toLowerCase();
  if (t.includes('tasaci')) return '/tasacion';
  if (t.includes('crédito') || t.includes('credito') || t.includes('hipotec')) return '#simulador';
  return null;
}

export function ServiciosSection({ s }: { s: HomeContent['servicios'] }) {
  const h = { servicios: s };
  // Es el contenido principal de /servicios: el título va como h1.
  return (
    <section id="servicios" className="section" aria-label="Servicios">
          <div className="section-head">
            <div>
              <p className="eyebrow">{h.servicios.eyebrow}</p>
              <h1 className="h2">{h.servicios.title}</h1>
              {h.servicios.sub && <p className="muted" style={{ margin: '6px 0 0' }}>{h.servicios.sub}</p>}
            </div>
          </div>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 420px), 1fr))', gap: 20, alignItems: 'start' }}>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(210px, 1fr))', gap: 14 }}>
               {h.servicios.items.map((it, n) => ({ ...SERVICE_LOOK[n % SERVICE_LOOK.length], ...it })).map((v) => (
                <a key={v.title} href={v.link || serviceLink(v.title) || undefined} aria-disabled={!(v.link || serviceLink(v.title))} className={'pcard' + (v.link || serviceLink(v.title) ? '' : ' svc-soon')} style={{ padding: 16, gap: 8 }} data-track="service" data-label={v.title}>
                  <span style={{ width: 48, height: 48, borderRadius: 14, background: v.bg, display: 'grid', placeItems: 'center' }}>
                    <svg width="26" height="26" viewBox="0 0 24 24" fill="none" stroke={v.fg} strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                      <path d={v.icon} />
                    </svg>
                  </span>
                  <strong style={{ fontSize: 16 }}>{v.title}</strong>
                  <span className="small">{v.text}</span>
                  <span style={{ fontSize: 13, fontWeight: 600, color: 'var(--green-d)', marginTop: 'auto' }}>{v.link || serviceLink(v.title) ? `${v.cta} →` : 'Próximamente'}</span>
                </a>
              ))}
            </div>
            <CreditSim />
          </div>
        </section>
  );
}

export function InmosSection({ i }: { i: HomeContent['inmos'] }) {
  const h = { inmos: i };
  return (
    <section id="inmobiliarias" className="section" aria-label="Para inmobiliarias" style={{ background: 'var(--malbec-bg)', borderRadius: 24, padding: 32, display: 'flex', flexWrap: 'wrap', gap: 24, alignItems: 'center' }}>
          <div style={{ flex: '1 1 420px', display: 'flex', flexDirection: 'column', gap: 10 }}>
            <p className="eyebrow">{h.inmos.eyebrow}</p>
            <h1 className="h2" style={{ fontSize: 32, color: 'var(--malbec)' }}>{h.inmos.title}</h1>
            <p style={{ margin: 0, color: '#4A2238' }}>{h.inmos.text}</p>
          </div>
          {(() => { const s = founderSlots(); const lz = launch(); return (<>
            {s.open && (
              <div className="founder-banner" style={{ flex: '1 1 100%' }}>
                <b>⭐ Socio fundador: quedan {s.left} de {s.cap} lugares</b>
                <span>Plan completo gratis hasta el {s.until.split('-').reverse().join('/')} y después {s.pct}% off con precio congelado {s.months} meses.</span>
                <Link className="btn btn-primary sm" href="/sumate?tipo=inmobiliaria">Quiero mi lugar</Link>
              </div>
            )}
            {lz.free_on && <p className="small" style={{ flex: '1 1 100%', margin: 0 }}>Y si no querés plan: hasta {lz.free_limit} avisos publicados gratis.</p>}
          </>); })()}
          <div style={{ flex: '1 1 420px', display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(130px, 1fr))', gap: 10 }}>
            <div className="panel" style={{ padding: 14, border: 'none' }}>
              <strong style={{ display: 'block' }}>Aviso suelto</strong>
              <span className="small">$ 3.000 por 30 días · sin plan</span>
            </div>
            {DEFAULT_PLANS.filter((p) => ['basico', 'pro', 'full', 'inmo'].includes(p.id)).map((p) => (
              <div key={p.id} className="panel" style={{ padding: 14, border: p.id === 'pro' ? '2px solid var(--malbec)' : 'none' }}>
                <strong style={{ display: 'block' }}>{p.name}</strong>
                <span className="small">$ {p.price.toLocaleString('es-AR')}/mes{ivaLabel()} · {p.limit == null ? 'avisos ilimitados' : `hasta ${p.limit} avisos`}{p.featured && launch().biz_feature ? ` · ${p.featured} destacados` : ''}</span>
              </div>
            ))}
          </div>
          <Link href="/sumate" className="btn btn-primary" data-track="registrar_inmo">
            {h.inmos.cta}
          </Link>
        </section>
  );
}
