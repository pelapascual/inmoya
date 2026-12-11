import Link from 'next/link';
import { HeroMap } from '@/components/home/HeroMap';
import { HeroSearch } from '@/components/home/HeroSearch';
import { NewsTabs } from '@/components/home/NewsTabs';
import { CreditSim } from '@/components/home/CreditSim';
import { ZoneArt } from '@/components/ZoneArt';
import { PROPS, ZONES, avgM2, countByZone } from '@/lib/data';
import { ZONE_ART } from '@/lib/zone-art';
import type { ZoneId } from '@/lib/types';

const FEATURED: { kind: string; zone: ZoneId; where: string; title: string; price: string; detail: string; by: string }[] = [
  { kind: 'Desarrollo · entrega 2027', zone: 'maipu', where: 'Russell, Maipú', title: 'Barrio cerrado de 24 casas', price: 'Desde USD 118.000', detail: '2 y 3 dormitorios · lotes de 300 m² · financiación en pesos', by: 'Desarrolladora de ejemplo' },
  { kind: 'Casa destacada', zone: 'chacras', where: 'Chacras de Coria', title: 'Casa quinta con pileta', price: 'USD 265.000', detail: '4 dormitorios · 280 m² cubiertos · 1.200 m² de terreno', by: 'Inmobiliaria de ejemplo' },
  { kind: 'Edificio nuevo', zone: 'ciudad', where: '5ª Sección, Ciudad', title: 'Departamentos a 2 cuadras del Parque', price: 'Desde USD 92.000', detail: 'Monoambientes y 2 ambientes · amenities · apto crédito', by: 'Desarrolladora de ejemplo' },
];

const SERVICES = [
  { title: 'Crédito hipotecario', text: 'Compará tasas y requisitos de los bancos en un solo lugar.', cta: 'Comparar bancos', bg: '#E7F5EF', fg: '#0B6B53', icon: 'M3 21h18M5 21V10l7-5 7 5v11M9 21v-6h6v6' },
  { title: 'Garantía de alquiler', text: 'Seguro de caución para alquilar sin garante propietario.', cta: 'Cotizar garantía', bg: '#E3E8F7', fg: '#34508A', icon: 'M12 3l8 3v6c0 5-3.5 8-8 9-4.5-1-8-4-8-9V6z' },
  { title: 'Tasación online', text: 'Un valor de referencia con datos reales de tu barrio en minutos.', cta: 'Tasar mi propiedad', bg: '#F5E6DA', fg: '#9A3412', icon: 'M4 20h16M7 16V9M12 16V5M17 16v-4' },
  { title: 'Mudanzas y fletes', text: 'Presupuestos de empresas con reseñas de otros usuarios.', cta: 'Pedir presupuestos', bg: '#E9E4F2', fg: '#5B3F8C', icon: 'M2 7h11v10H2zM13 10h5l3 3v4h-8M6 19a2 2 0 1 0 .01 0M17 19a2 2 0 1 0 .01 0' },
  { title: 'Escribanía', text: 'Escribanos matriculados para la firma, con honorarios claros.', cta: 'Ver escribanías', bg: '#F2EBD9', fg: '#7A5A14', icon: 'M6 3h9l3 3v15H6zM9 10h6M9 14h6M9 18h3' },
  { title: 'Reformas y arquitectos', text: 'Profesionales para refaccionar antes de mudarte.', cta: 'Buscar profesionales', bg: '#E0EEF2', fg: '#1F6378', icon: 'M14 4l6 6-10 10H4v-6zM12 6l6 6' },
];

const counts = countByZone('venta');
const inmoCount = new Set(PROPS.flatMap((p) => p.inmos)).size;

export default function Home() {
  return (
    <>
      <section className="hero">
        <div className="wrap hero-in">
          <div>
            <p className="eyebrow">Todas las inmobiliarias de Gran Mendoza, en un solo lugar</p>
            <h1>
              Encontrá tu lugar en Mendoza,{' '}
              <em>
                barrio por barrio.
                <svg viewBox="0 0 300 20" preserveAspectRatio="none" aria-hidden="true">
                  <path d="M4 14 C 80 4, 200 4, 296 12" stroke="#5EE0B5" strokeWidth="5" fill="none" strokeLinecap="round" />
                </svg>
              </em>
            </h1>
            <p className="lead">Cada propiedad una sola vez, con el precio del barrio al lado y sin avisos pagos colados en los resultados.</p>
            <HeroSearch />
            <div className="hero-stats">
              <div>
                <strong>{PROPS.length}</strong>
                <span>propiedades de ejemplo</span>
              </div>
              <div>
                <strong>{inmoCount}</strong>
                <span>inmobiliarias</span>
              </div>
              <div>
                <strong>0</strong>
                <span>avisos repetidos</span>
              </div>
            </div>
          </div>
          <HeroMap />
        </div>
      </section>

      <main className="wrap">
        <section aria-label="Explorá por zona" className="panel zone-strip">
          <div className="section-head" style={{ marginBottom: 14 }}>
            <h2 className="h2" style={{ fontSize: 22 }}>Explorá por zona</h2>
            <span className="small">Propiedades en venta y precio promedio del m². Datos de ejemplo.</span>
          </div>
          <div className="zone-grid">
            {ZONES.map((z) => (
              <Link key={z.id} href={`/buscar?zonas=${z.id}`} className="zcard" style={{ background: ZONE_ART[z.id].bg }} data-track="zone_card" data-label={z.name}>
                <ZoneArt id={z.id} />
                <strong>{z.name}</strong>
                <span>{counts[z.id]} en venta</span>
                <span>USD {Math.round(avgM2('venta', z.id)).toLocaleString('es-AR')}/m²</span>
              </Link>
            ))}
          </div>
        </section>

        <section className="section reveal" aria-label="Destacados">
          <div className="section-head">
            <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
              <h2 className="h2">Destacados</h2>
              <span className="ad-tag">Publicidad</span>
            </div>
            <span className="small">Espacio pago y marcado. No cambia el orden de las búsquedas.</span>
          </div>
          <div className="grid-cards" style={{ gridTemplateColumns: 'repeat(auto-fill, minmax(300px, 1fr))' }}>
            {FEATURED.map((f) => (
              <Link key={f.title} href={`/buscar?zonas=${f.zone}`} className="pcard" data-track="featured" data-label={f.title}>
                <div className="cover" style={{ background: ZONE_ART[f.zone].bg, height: 190 }}>
                  <ZoneArt id={f.zone} className="art" />
                  <div className="tl">
                    <span className="badge dark">{f.kind}</span>
                  </div>
                </div>
                <div className="pbody">
                  <span className="small">{f.where}</span>
                  <strong style={{ fontSize: 18 }}>{f.title}</strong>
                  <span className="price">{f.price}</span>
                  <span className="small">{f.detail}</span>
                  <span className="tiny" style={{ borderTop: '1px solid var(--line-2)', paddingTop: 8, marginTop: 4 }}>{f.by}</span>
                </div>
              </Link>
            ))}
          </div>
        </section>

        <NewsTabs />

        <section id="servicios" className="section reveal" aria-label="Servicios">
          <div className="section-head">
            <div>
              <p className="eyebrow">Después de encontrar casa</p>
              <h2 className="h2">Todo lo que viene después, en un lugar</h2>
              <p className="muted" style={{ margin: '6px 0 0' }}>Servicios de empresas aliadas, con precios claros y reseñas de otros usuarios.</p>
            </div>
          </div>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 420px), 1fr))', gap: 20, alignItems: 'start' }}>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(210px, 1fr))', gap: 14 }}>
              {SERVICES.map((v) => (
                <a key={v.title} href="#" className="pcard" style={{ padding: 16, gap: 8 }} data-track="service" data-label={v.title}>
                  <span style={{ width: 48, height: 48, borderRadius: 14, background: v.bg, display: 'grid', placeItems: 'center' }}>
                    <svg width="26" height="26" viewBox="0 0 24 24" fill="none" stroke={v.fg} strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                      <path d={v.icon} />
                    </svg>
                  </span>
                  <strong style={{ fontSize: 16 }}>{v.title}</strong>
                  <span className="small">{v.text}</span>
                  <span style={{ fontSize: 13, fontWeight: 600, color: 'var(--green-d)', marginTop: 'auto' }}>{v.cta} →</span>
                </a>
              ))}
            </div>
            <CreditSim />
          </div>
        </section>

        <section id="inmobiliarias" className="section reveal" aria-label="Para inmobiliarias" style={{ background: 'var(--green-bg)', borderRadius: 24, padding: 32, display: 'flex', flexWrap: 'wrap', gap: 24, alignItems: 'center' }}>
          <div style={{ flex: '1 1 420px', display: 'flex', flexDirection: 'column', gap: 10 }}>
            <p className="eyebrow">Para inmobiliarias</p>
            <h2 className="h2" style={{ fontSize: 32, color: 'var(--green-dd)' }}>Publicá todas tus propiedades. El plan Pro es gratis el primer año.</h2>
            <p style={{ margin: 0, color: '#23463B' }}>
              Conectás tu sistema o cargás a mano. Sumás tus videos, reels y recorridos 360 con un link. Recibís consultas con el perfil del interesado y ves
              estadísticas de cada aviso: visitas, desde dónde, cuánto tiempo y qué botones tocaron.
            </p>
          </div>
          <div style={{ flex: '1 1 360px', display: 'grid', gridTemplateColumns: 'repeat(3, minmax(0, 1fr))', gap: 10 }}>
            <div className="panel" style={{ padding: 14, border: 'none' }}>
              <strong style={{ display: 'block' }}>Inicial</strong>
              <span className="small">Gratis · hasta 30 propiedades</span>
            </div>
            <div className="panel" style={{ padding: 14, border: '2px solid var(--green)' }}>
              <strong style={{ display: 'block' }}>Pro</strong>
              <span className="small">$ 89.000/mes · gratis el 1er año · ilimitadas + estadísticas</span>
            </div>
            <div className="panel" style={{ padding: 14, border: 'none' }}>
              <strong style={{ display: 'block' }}>Red</strong>
              <span className="small">$ 219.000/mes · varias sucursales</span>
            </div>
          </div>
          <a href="https://claude.ai/artifact/K3rDocybfwvs8AU9vrn54D#registro" className="btn btn-primary" data-track="registrar_inmo">
            Registrar mi inmobiliaria
          </a>
        </section>
      </main>
    </>
  );
}
