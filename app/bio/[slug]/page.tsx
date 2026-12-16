import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { IconInstagram, IconWhatsapp } from '@/components/Icons';
import { db } from '@/lib/server/db';
import { businessProps, parseJSON } from '@/lib/server/listings';
import type { Business } from '@/lib/server/auth';
import { kindLabel } from '@/lib/plans';
import { fmtC, native, propSlug, propTitle, zoneName } from '@/lib/data';
import { ZONE_ART } from '@/lib/zone-art';
import { abs } from '@/lib/seo';
import { POST_COLORS, inkOn, isHex, placeLine } from '@/lib/posteo';
import { IgPosts } from '@/components/IgPosts';
import './bio.css';

// "Link en la bio": la página que cada inmobiliaria pone en su perfil de Instagram.
// Pensada para el celu: su marca, WhatsApp a un toque y todas sus propiedades en una lista liviana.

export const revalidate = 60;

const getBiz = (slug: string) => db().prepare("SELECT * FROM businesses WHERE slug = ? AND status = 'activo' AND kind != 'gestion'").get(slug) as Business | undefined;

export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }): Promise<Metadata> {
  const b = getBiz((await params).slug);
  if (!b) return {};
  return {
    title: `${b.name}: propiedades`,
    description: `Todas las propiedades de ${b.name}. Escribinos por WhatsApp.`,
    alternates: { canonical: `/inmobiliaria/${b.slug}` },
    robots: { index: false },
    openGraph: { title: b.name, images: [`/og/negocio/${b.slug}`] },
  };
}

const UTM = 'utm_source=instagram&utm_medium=bio';

export default async function Bio({ params }: { params: Promise<{ slug: string }> }) {
  const b = getBiz((await params).slug);
  if (!b) notFound();
  const props = businessProps(b.id);
  const wa = (b.whatsapp || '').replace(/\D/g, '');
  const s = parseJSON<{ igColor?: string; igPosts?: string[] }>(b.settings, {});
  const color = isHex(s.igColor) ? s.igColor : POST_COLORS[0];
  const ink = inkOn(color);
  const initials = b.name.split(/\s+/).map((w) => w[0]).join('').slice(0, 2).toUpperCase();
  const nV = props.filter((p) => p.op === 'venta').length;
  const nA = props.length - nV;
  const waLink = (text: string) => `https://wa.me/${wa}?text=${encodeURIComponent(text)}`;

  return (
    <main className="bio" style={{ ['--b' as string]: color, ['--bi' as string]: ink }}>
      <header className="bio-head">
        <div className="bio-av">
          {b.logo ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={b.logo + '-800.webp'} alt="" />
          ) : (
            initials
          )}
        </div>
        <h1>{b.name}</h1>
        <p className="bio-kind">{kindLabel(b.kind)}{b.verified ? ' · ✓ Verificada' : ''}</p>
        {b.about && <p className="bio-about">{b.about.length > 180 ? b.about.slice(0, 177).trimEnd() + '…' : b.about}</p>}
        <div className="bio-actions">
          {wa && (
            <a className="bio-btn wa" href={waLink(`¡Hola! Vengo de su Instagram.\n${abs(`/bio/${b.slug}`)}`)} target="_blank" rel="noopener noreferrer" data-track="whatsapp" data-label={b.name}>
              <IconWhatsapp size={20} /> Escribinos por WhatsApp
            </a>
          )}
          <div className="bio-row">
            {b.instagram && (
              <a className="bio-btn" href={`https://www.instagram.com/${b.instagram}/`} target="_blank" rel="noopener noreferrer" data-track="instagram">
                <IconInstagram size={18} /> @{b.instagram}
              </a>
            )}
            {b.website && <a className="bio-btn" href={b.website} target="_blank" rel="noopener noreferrer nofollow" data-track="website">Sitio web</a>}
          </div>
        </div>
      </header>

      <section className="bio-list" aria-label="Propiedades">
        {props.length > 0 && nV > 0 && nA > 0 && (
          <div className="bio-tabs" role="group" aria-label="Filtrar">
            <input type="radio" name="op" id="op-t" defaultChecked /><label htmlFor="op-t">Todas ({props.length})</label>
            <input type="radio" name="op" id="op-v" /><label htmlFor="op-v">Venta ({nV})</label>
            <input type="radio" name="op" id="op-a" /><label htmlFor="op-a">Alquiler ({nA})</label>
          </div>
        )}
        {!props.length && <p className="bio-empty">Pronto vas a ver acá nuestras propiedades. Mientras tanto, escribinos.</p>}
        <ul>
          {props.map((p) => {
            const title = p.title || propTitle(p);
            const price = fmtC(p.price, native(p)) + (p.op === 'alquiler' ? '/mes' : p.op === 'temporario' ? '/noche' : '');
            const art = ZONE_ART[p.zona];
            const facts = [p.m2 > 1 ? `${p.m2} m²` : '', p.dorms ? `${p.dorms} dorm.` : '', p.baths ? `${p.baths} baño${p.baths > 1 ? 's' : ''}` : ''].filter(Boolean).join(' · ');
            return (
              <li key={p.id} className={`bio-item op-${p.op}`}>
                <a className="bio-card" href={`/propiedad/${propSlug(p)}?${UTM}`} data-track="bio-prop" data-prop={p.id}>
                  <span className="bio-ph" style={{ background: art?.bg }}>
                    {p.photos?.[0] && (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img src={p.photos[0] + '-800.webp'} alt="" loading="lazy" />
                    )}
                    <span className="bio-op">{p.op === 'venta' ? 'Venta' : 'Alquiler'}</span>
                  </span>
                  <span className="bio-tx">
                    <b className="bio-price">{price}</b>
                    <span className="bio-t">{title}</span>
                    <span className="bio-w">{placeLine(p.barrio, zoneName(p.zona))}</span>
                    {facts && <span className="bio-f">{facts}</span>}
                  </span>
                </a>
                {wa && (
                  <a className="bio-ask" href={waLink(`¡Hola! Vi en Instagram: ${title} en ${p.barrio}, ${price}. ¿Sigue disponible?\n${abs(`/propiedad/${propSlug(p)}`)}`)} target="_blank" rel="noopener noreferrer" aria-label={`Consultar por WhatsApp: ${title}`} data-track="whatsapp" data-prop={p.id}>
                    <IconWhatsapp size={18} /> Consultar
                  </a>
                )}
              </li>
            );
          })}
        </ul>
        <IgPosts posts={s.igPosts ?? []} handle={b.instagram} />
      </section>

      <footer className="bio-foot">
        <Link href={`/inmobiliaria/${b.slug}?${UTM}`}>Ver todo en su página</Link>
        <span>·</span>
        <Link href={`/?${UTM}`}>Hecho con <b>inmo<i>ya</i></b></Link>
      </footer>
    </main>
  );
}
