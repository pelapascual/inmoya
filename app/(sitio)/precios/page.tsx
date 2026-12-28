// Precios por zona de Gran Mendoza, calculados con los avisos reales de inmoya. Se completa sola a medida que se publican avisos:
// mientras falten datos queda fuera de Google (noindex y fuera del sitemap).
import type { Metadata } from 'next';
import Link from 'next/link';
import { connection } from 'next/server';
import { fmtC, zonesOf } from '@/lib/data';
import { MIN_AVISOS, preciosListos, preciosPorZona } from '@/lib/mercado';
import { OG_LOGO, breadcrumbLd, guiaPath, landingPath, ldJson, zoneSeoName } from '@/lib/seo';
import { geoNow } from '@/lib/server/geo-state';
import { publicProps } from '@/lib/server/listings';

const filas = () => {
  geoNow();
  return preciosPorZona(publicProps(), zonesOf().map((z) => z.id));
};

export async function generateMetadata(): Promise<Metadata> {
  await connection();
  const title = 'Cuánto cuesta comprar o alquilar en Mendoza: precios por zona';
  const description = 'Precio de las propiedades y del m² en cada zona de Gran Mendoza, y cuánto sale alquilar por mes. Calculado con los avisos publicados en inmoya.';
  return {
    title,
    description,
    alternates: { canonical: '/precios' },
    robots: preciosListos(filas()) ? undefined : { index: false, follow: true },
    openGraph: { title, description, url: '/precios', type: 'article', siteName: 'inmoya', locale: 'es_AR', images: [OG_LOGO] },
  };
}

export default async function Precios() {
  await connection();
  const fs = filas();
  const con = fs.filter((f) => f.venta || f.alquiler);
  const sin = fs.filter((f) => !f.venta && !f.alquiler);
  const cel = (x: { valor: number; avisos: number } | null, cur: 'USD' | 'ARS') => (x ? <><b>{fmtC(x.valor, cur)}</b> <span className="small muted">{x.avisos} avisos</span></> : <span className="muted">Faltan avisos</span>);
  return (
    <main className="wrap guia">
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: ldJson(breadcrumbLd([{ name: 'Inicio', path: '/' }, { name: 'Precios por zona', path: '/precios' }])) }} />
      <nav className="small" aria-label="Migas"><Link href="/">Inicio</Link> › Precios por zona</nav>
      <h1 className="display" style={{ margin: '8px 0 4px' }}>Cuánto cuesta comprar o alquilar en Mendoza</h1>
      <p className="lead" style={{ marginTop: 0 }}>Precios de hoy por zona, según los avisos publicados en inmoya.</p>
      {con.length > 0 ? (
        <div className="card" style={{ overflowX: 'auto' }}>
          <table className="precios">
            <thead><tr><th scope="col">Zona</th><th scope="col">Comprar</th><th scope="col">m² en venta</th><th scope="col">Alquilar por mes</th></tr></thead>
            <tbody>
              {con.map((f) => (
                <tr key={f.zona}>
                  <th scope="row"><Link href={guiaPath(f.zona)}>{zoneSeoName(f.zona)}</Link></th>
                  <td>{cel(f.venta, 'USD')}</td>
                  <td>{cel(f.ventaM2, 'USD')}</td>
                  <td>{cel(f.alquiler, 'ARS')}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        <p className="card" style={{ padding: 22 }}>Todavía no hay avisos suficientes para dar un precio serio por zona. Apenas haya {MIN_AVISOS} por zona, aparecen acá.</p>
      )}
      {con.length > 0 && sin.length > 0 && <p className="small muted">Todavía faltan avisos en {sin.map((f) => zoneSeoName(f.zona)).join(', ')}.</p>}
      <section className="section">
        <h2 className="h2">Cómo lo calculamos</h2>
        <p style={{ maxWidth: 760 }}>Tomamos las casas, departamentos y demás viviendas publicadas hoy y mostramos el valor del medio: la mitad sale más y la mitad sale menos. Así una propiedad muy cara no cambia el número. Son precios pedidos en los avisos, no precios de cierre, y solo aparecen con {MIN_AVISOS} avisos o más. No reemplaza una <Link href="/tasacion">tasación</Link>.</p>
      </section>
      <section className="section guia-cta">
        <Link className="btn btn-primary" href={landingPath({ op: 'venta' })}>Ver propiedades en venta</Link>
        <Link className="btn btn-line" href={landingPath({ op: 'alquiler' })}>Ver alquileres</Link>
      </section>
    </main>
  );
}
