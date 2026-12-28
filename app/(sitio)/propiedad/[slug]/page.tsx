import type { Metadata } from 'next';
import { tipoDef } from '@/lib/tipos';
import Link from 'next/link';
import { notFound, permanentRedirect } from 'next/navigation';
import { Ficha } from '@/components/Ficha';
import { PropertyCard } from '@/components/PropertyCard';
import { OP_TXT } from '@/lib/temporario';
import { BannerSlot } from '@/components/ads/Banner';
import { NearPlaces } from '@/components/NearPlaces';
import { AdminEdit } from '@/components/AdminEdit';
import { PROPS, demosFor, fmtC, native, propById, propSlug, propTitle, zoneName } from '@/lib/data';
import { PUBLIC_OFFSET, publicPropById, publicProps } from '@/lib/server/listings';
import { geoShows } from '@/lib/geo-state';
import { geoNow } from '@/lib/server/geo-state';
import { breadcrumbLd, isRealProp, landingPath, ldJson, opDef, propLd, zoneSeoName } from '@/lib/seo';

export const dynamicParams = true;
// Las propiedades reales se generan al pedirlas y se refrescan cada minuto.
export const revalidate = 60;

export function generateStaticParams() {
  return PROPS.map((p) => ({ slug: propSlug(p) }));
}

const hashStr = (s: string) => {
  let h = 0;
  for (let i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) | 0;
  return (h >>> 0).toString(36);
};

const get = (slug: string) => {
  const id = parseInt(slug, 10);
  const p = propById(id) ?? publicPropById(id) ?? undefined;
  // Zona o barrio apagado desde el super admin: la ficha no se muestra (el aviso queda guardado).
  return p && geoShows(geoNow(), p) ? p : undefined;
};

export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }): Promise<Metadata> {
  const p = get((await params).slug);
  if (!p) return {};
  const title = `${p.title || propTitle(p)} ${p.op === 'venta' ? 'en venta' : 'en alquiler'} en ${p.barrio}, ${zoneSeoName(p.zona)}`;
  const desc = `${fmtC(p.price, native(p))}${p.op === 'alquiler' ? '/mes' : p.op === 'temporario' ? '/noche' : ''} · ${propTitle(p)}${p.m2 > 1 ? `, ${p.m2} m²` : ''}${p.baths ? `, ${p.baths} baño${p.baths > 1 ? 's' : ''}` : ''}${p.cochera ? ', cochera' : ''}${p.pileta ? ', pileta' : ''}. ${p.calle ? p.calle + ', ' : ''}${p.barrio}, ${zoneSeoName(p.zona)}, Mendoza.${p.description ? ' ' + p.description.slice(0, 80) : ''}`;
  // La foto principal (en JPG liviano, que WhatsApp sí muestra). El ?v= cambia si cambia la foto, así no queda vieja en caché.
  const foto = p.photos?.[0];
  const ogImg = `/og/propiedad/${p.id}${foto ? `?v=${hashStr(foto)}` : ''}`;
  return {
    title,
    // Las propiedades de ejemplo no se indexan: solo los avisos reales.
    robots: isRealProp(p) ? undefined : { index: false, follow: true },
    description: desc.slice(0, 300),
    alternates: { canonical: `/propiedad/${propSlug(p)}` },
    openGraph: { siteName: 'inmoya', locale: 'es_AR', type: 'website', title, description: `${fmtC(p.price, native(p))}${OP_TXT[p.op].per} · ${p.barrio}, ${zoneName(p.zona)}`, images: [{ url: ogImg, alt: title }] },
    twitter: { card: 'summary_large_image', images: [ogImg] },
  };
}

export default async function PropPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const p = get(slug);
  if (!p) notFound();
  if (slug !== propSlug(p)) permanentRedirect(`/propiedad/${propSlug(p)}`);
  const real = p.business ? publicProps() : [];
  const pool = p.business ? [...real, ...demosFor(real)] : PROPS;
  const similar = pool.filter((x) => x.id !== p.id && x.op === p.op && x.zona === p.zona && tipoDef(x.tipo).group === tipoDef(p.tipo).group).slice(0, 4);
  const op = opDef(p.op);
  const tipoPl = tipoDef(p.tipo).plural.replace(/^./, (c) => c.toUpperCase());
  const crumbs = [
    { name: 'Inicio', path: '/' },
    { name: op.verbo, path: landingPath({ op: p.op }) },
    { name: zoneSeoName(p.zona), path: landingPath({ op: p.op, zona: p.zona }) },
    { name: `${tipoPl} ${op.label} en ${zoneSeoName(p.zona)}`, path: landingPath({ op: p.op, tipo: p.tipo, zona: p.zona }) },
    { name: p.barrio, path: landingPath({ op: p.op, tipo: p.tipo, zona: p.zona, barrio: p.barrio }) },
    { name: propTitle(p), path: `/propiedad/${propSlug(p)}` },
  ];
  return (
    <main className="wrap" style={{ paddingTop: 20 }}>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: ldJson([propLd(p), breadcrumbLd(crumbs)]) }} />
      <nav aria-label="Migas" className="small" style={{ marginBottom: 12, display: 'flex', gap: 6, flexWrap: 'wrap' }}>
        {crumbs.map((c, i) => (
          <span key={c.path + i}>
            {i < crumbs.length - 1 ? <Link href={c.path}>{c.name}</Link> : <span aria-current="page">{c.name}</span>}
            {i < crumbs.length - 1 && ' ›'}
          </span>
        ))}
      </nav>
      <div className="panel" style={{ overflow: 'hidden', borderRadius: 24 }}>
        <Ficha p={p} />
      </div>
      {isRealProp(p) && <AdminEdit id={p.id - PUBLIC_OFFSET} />}
      <NearPlaces p={p} />
      <BannerSlot slot="ficha" ctx={{ zonas: [p.zona], op: p.op, tipo: p.tipo, prop: p.id }} style={{ marginTop: 20 }} />
      {similar.length > 0 && (
        <section className="section">
          <h2 className="h2" style={{ marginBottom: 14 }}>Parecidas en {zoneName(p.zona)}</h2>
          <div className="grid-cards">
            {similar.map((s, i) => (
              <PropertyCard key={s.id} p={s} index={i} />
            ))}
          </div>
          <p style={{ marginTop: 14 }}>
            <Link href={landingPath({ op: p.op, tipo: p.tipo, zona: p.zona })}>Ver todas las {tipoDef(p.tipo).plural} {opDef(p.op).label} en {zoneSeoName(p.zona)}</Link>
          </p>
        </section>
      )}
    </main>
  );
}
