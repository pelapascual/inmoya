import type { MetadataRoute } from 'next';
import { landingSitemap } from '@/components/seo/LandingPage';
import { ZONES, propSlug } from '@/lib/data';
import { abs, guiaPath } from '@/lib/seo';
import { preciosListos, preciosPorZona } from '@/lib/mercado';
import { publicProps } from '@/lib/server/listings';
import { db } from '@/lib/server/db';
import { geoNow } from '@/lib/server/geo-state';

// Lista de todas las páginas que queremos en Google, con los avisos reales.
// Las propiedades de ejemplo no van: Google solo tiene que ver avisos reales.
// Se arma en el momento (es liviano) para que siempre tenga los avisos de hoy.
export const dynamic = 'force-dynamic';

export default function sitemap(): MetadataRoute.Sitemap {
  const now = new Date();
  const off = geoNow().offZones;
  const out: MetadataRoute.Sitemap = [
    { url: abs('/'), changeFrequency: 'daily', priority: 1 },
    { url: abs('/buscar'), changeFrequency: 'daily', priority: 0.8 },
    { url: abs('/busca-tu-casa'), changeFrequency: 'monthly', priority: 0.6 },
    { url: abs('/publica-tu-casa'), changeFrequency: 'monthly', priority: 0.6 },
    { url: abs('/servicios'), changeFrequency: 'monthly', priority: 0.4 },
    { url: abs('/para-inmobiliarias'), changeFrequency: 'monthly', priority: 0.4 },
    { url: abs('/mudarse-a-mendoza'), changeFrequency: 'weekly', priority: 0.7 },
    { url: abs('/quienes-somos'), changeFrequency: 'yearly', priority: 0.3 },
    { url: abs('/ayuda'), changeFrequency: 'monthly', priority: 0.3 },
    { url: abs('/app'), changeFrequency: 'monthly', priority: 0.4 },
    { url: abs('/barrios'), changeFrequency: 'weekly', priority: 0.7 },
    { url: abs('/negocios'), changeFrequency: 'weekly', priority: 0.6 },
    ...['/tasacion', '/calculadoras', '/calculadoras/alquiler', '/calculadoras/escritura', '/seguridad'].map((p) => ({ url: abs(p), changeFrequency: 'monthly' as const, priority: 0.5 })),
    ...['/terminos', '/anunciantes', '/privacidad', '/cookies'].map((p) => ({ url: abs(p), changeFrequency: 'yearly' as const, priority: 0.1 })),
    ...ZONES.filter((z) => !off.includes(z.id)).map((z) => ({ url: abs(guiaPath(z.id)), changeFrequency: 'weekly' as const, priority: 0.7 })),
    { url: abs('/semana'), changeFrequency: 'weekly', priority: 0.6 },
    { url: abs('/franquicias'), changeFrequency: 'monthly', priority: 0.3 },
    { url: abs('/opiniones'), changeFrequency: 'weekly', priority: 0.4 },
  ];
  try {
    if (preciosListos(preciosPorZona(publicProps(), ZONES.map((z) => z.id)))) out.push({ url: abs('/precios'), changeFrequency: 'weekly', priority: 0.8 });
  } catch (e) {
    console.error('[sitemap] precios', e);
  }
  try {
    for (const l of landingSitemap()) out.push({ url: abs(l.path), ...(l.days === null ? {} : { lastModified: new Date(now.getTime() - l.days * 864e5) }), changeFrequency: 'daily', priority: l.path.split('/').length <= 3 ? 0.9 : 0.7 });
  } catch (e) {
    console.error('[sitemap] búsquedas', e);
  }
  try {
    for (const p of publicProps()) out.push({ url: abs(`/propiedad/${propSlug(p)}`), lastModified: new Date(Date.now() - p.days * 864e5), changeFrequency: 'weekly', priority: 0.6 });
  } catch (e) {
    console.error('[sitemap] propiedades', e);
  }
  try {
    const biz = db().prepare(`SELECT b.slug FROM businesses b WHERE b.status = 'activo' AND EXISTS (SELECT 1 FROM listings l WHERE l.business_id = b.id AND l.status IN ('activa','reservada'))`).all() as { slug: string }[];
    for (const b of biz) out.push({ url: abs(`/inmobiliaria/${b.slug}`), changeFrequency: 'weekly', priority: 0.5 });
  } catch (e) {
    console.error('[sitemap] negocios', e);
  }
  return out;
}
