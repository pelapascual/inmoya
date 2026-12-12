import type { Metadata } from 'next';
import { tipoDef } from '@/lib/tipos';
import Link from 'next/link';
import { notFound, permanentRedirect } from 'next/navigation';
import { Ficha } from '@/components/Ficha';
import { PropertyCard } from '@/components/PropertyCard';
import { BannerSlot } from '@/components/ads/Banner';
import { NearPlaces } from '@/components/NearPlaces';
import { PROPS, fmtC, native, propById, propSlug, propTitle, zoneName } from '@/lib/data';
import { publicPropById, publicProps } from '@/lib/server/listings';

export const dynamicParams = true;
// Las propiedades reales se generan al pedirlas y se refrescan cada minuto.
export const revalidate = 60;

export function generateStaticParams() {
  return PROPS.map((p) => ({ slug: propSlug(p) }));
}

const get = (slug: string) => {
  const id = parseInt(slug, 10);
  return propById(id) ?? publicPropById(id) ?? undefined;
};

export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }): Promise<Metadata> {
  const p = get((await params).slug);
  if (!p) return {};
  const title = `${p.title || propTitle(p)} ${p.op === 'venta' ? 'en venta' : 'en alquiler'} en ${p.barrio}, ${zoneName(p.zona)}`;
  return {
    title,
    description: `${fmtC(p.price, native(p))}${p.op === 'alquiler' ? '/mes' : ''} · ${propTitle(p)}. ${p.calle}, ${p.barrio}.`,
    alternates: { canonical: `/propiedad/${propSlug(p)}` },
    openGraph: { siteName: 'inmoya', locale: 'es_AR', type: 'website', title, description: `${fmtC(p.price, native(p))}${p.op === 'alquiler' ? '/mes' : ''} · ${p.barrio}, ${zoneName(p.zona)}`, images: [{ url: `/og/propiedad/${p.id}`, width: 1200, height: 630, alt: title }] },
    twitter: { card: 'summary_large_image' },
  };
}

export default async function PropPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const p = get(slug);
  if (!p) notFound();
  if (slug !== propSlug(p)) permanentRedirect(`/propiedad/${propSlug(p)}`);
  const pool = p.business ? [...publicProps(), ...PROPS] : PROPS;
  const similar = pool.filter((x) => x.id !== p.id && x.op === p.op && x.zona === p.zona && tipoDef(x.tipo).group === tipoDef(p.tipo).group).slice(0, 4);
  return (
    <main className="wrap" style={{ paddingTop: 20 }}>
      <nav aria-label="Migas" className="small" style={{ marginBottom: 12, display: 'flex', gap: 6, flexWrap: 'wrap' }}>
        <Link href="/">Inicio</Link> ›
        <Link href={p.op === 'venta' ? '/buscar' : '/buscar?op=alquiler'}>{p.op === 'venta' ? 'Comprar' : 'Alquilar'}</Link> ›
        <Link href={`/buscar?${p.op === 'alquiler' ? 'op=alquiler&' : ''}zonas=${p.zona}`}>{zoneName(p.zona)}</Link> ›
        <span>{p.barrio}</span>
      </nav>
      <div className="panel" style={{ overflow: 'hidden', borderRadius: 24 }}>
        <Ficha p={p} />
      </div>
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
        </section>
      )}
    </main>
  );
}
