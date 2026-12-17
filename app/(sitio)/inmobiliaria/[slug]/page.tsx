import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { ColsPicker } from '@/components/ColsPicker';
import { PropertyCard } from '@/components/PropertyCard';
import { IconInstagram, IconWhatsapp } from '@/components/Icons';
import { db } from '@/lib/server/db';
import { businessProps } from '@/lib/server/listings';
import { kindLabel } from '@/lib/plans';
import { ShareButton } from '@/components/ShareButton';
import { IgPosts } from '@/components/IgPosts';
import { parseJSON } from '@/lib/server/listings';
import type { Business } from '@/lib/server/auth';
import { abs, ldJson } from '@/lib/seo';

export const revalidate = 60;

const getBiz = (slug: string) => db().prepare("SELECT * FROM businesses WHERE slug = ? AND status = 'activo' AND kind != 'gestion'").get(slug) as Business | undefined;

export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }): Promise<Metadata> {
  const b = getBiz((await params).slug);
  if (!b) return {};
  return { title: `${b.name}: propiedades en venta y alquiler`, description: b.about?.slice(0, 160) || `Todas las propiedades de ${b.name} en inmoya.`, alternates: { canonical: `/inmobiliaria/${b.slug}` }, openGraph: { title: `${b.name} en inmoya`, description: b.about?.slice(0, 160) || `Todas las propiedades de ${b.name}.`, images: [`/og/negocio/${b.slug}`] } };
}

export default async function BizPage({ params }: { params: Promise<{ slug: string }> }) {
  const b = getBiz((await params).slug);
  if (!b) notFound();
  const props = businessProps(b.id);
  const wa = (b.whatsapp || '').replace(/\D/g, '');
  const ld = {
    '@context': 'https://schema.org',
    '@type': 'RealEstateAgent',
    name: b.name,
    url: abs(`/inmobiliaria/${b.slug}`),
    ...(b.about ? { description: b.about.slice(0, 500) } : {}),
    ...(wa ? { telephone: '+' + wa } : {}),
    address: { '@type': 'PostalAddress', addressRegion: 'Mendoza', addressCountry: 'AR' },
    areaServed: 'Gran Mendoza',
    ...(b.website || b.instagram ? { sameAs: [b.website, b.instagram ? `https://www.instagram.com/${b.instagram}/` : null].filter(Boolean) } : {}),
  };
  return (
    <main className="wrap" style={{ paddingTop: 24, paddingBottom: 48 }}>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: ldJson(ld) }} />
      <section className="panel" style={{ padding: 24, borderRadius: 24, display: 'flex', flexWrap: 'wrap', gap: 20, alignItems: 'center', justifyContent: 'space-between' }}>
        <div style={{ display: 'flex', gap: 16, alignItems: 'center' }}>
          <div style={{ width: 72, height: 72, borderRadius: 20, background: 'var(--mint)', display: 'grid', placeItems: 'center', fontFamily: 'var(--display)', fontWeight: 700, fontSize: 26 }}>
            {b.name.split(/\s+/).map((w) => w[0]).join('').slice(0, 2).toUpperCase()}
          </div>
          <div>
            <h1 className="display" style={{ margin: 0, fontSize: 'clamp(26px, 3vw, 36px)' }}>{b.name}</h1>
            <div className="small">{kindLabel(b.kind)}{b.verified ? ' · ✓ Verificada' : ''} · {props.length} {props.length === 1 ? 'propiedad' : 'propiedades'}</div>
          </div>
        </div>
        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
          {wa && <a className="btn btn-dark" href={`https://wa.me/${wa}?text=${encodeURIComponent(`Hola! Los encontré en inmoya.\n${abs(`/inmobiliaria/${b.slug}`)}`)}`} target="_blank" rel="noopener noreferrer" data-track="whatsapp" data-label={b.name}><IconWhatsapp size={16} /> WhatsApp</a>}
          {b.instagram && <a className="btn btn-line" href={`https://www.instagram.com/${b.instagram}/`} target="_blank" rel="noopener noreferrer" data-track="instagram"><IconInstagram size={16} /> @{b.instagram}</a>}
          {b.website && <a className="btn btn-line" href={b.website} target="_blank" rel="noopener noreferrer nofollow">Sitio web</a>}
          <ShareButton path={`/inmobiliaria/${b.slug}`} title={`${b.name} en inmoya`} text={`Mirá ${b.name} en inmoya: ${props.length} ${props.length === 1 ? 'propiedad' : 'propiedades'}`} campaign={b.kind || 'negocio'} />
        </div>
        {b.about && <p style={{ flexBasis: '100%', margin: 0 }}>{b.about}</p>}
      </section>
      <section className="section">
        {props.length ? (
          <>
            <div style={{ display: 'flex', justifyContent: 'flex-end', marginBottom: 14 }}><ColsPicker /></div>
            <div className="grid-cards">{props.map((p, i) => <PropertyCard key={p.id} p={p} index={i} />)}</div>
          </>
        ) : (
          <p className="muted">Por ahora no tiene propiedades publicadas.</p>
        )}
        <IgPosts posts={parseJSON<{ igPosts?: string[] }>(b.settings, {}).igPosts ?? []} handle={b.instagram} />
      </section>
    </main>
  );
}
