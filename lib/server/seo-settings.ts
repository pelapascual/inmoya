import 'server-only';
import { getSetting } from './db';

// Redes de inmoya que se cargan en Super admin > SEO. Van en los datos para Google ("sameAs")
// así sabe que esa cuenta de Instagram, Facebook, etc. es de inmoya.
export const REDES = [
  { id: 'instagram', label: 'Instagram', ph: 'https://www.instagram.com/...' },
  { id: 'facebook', label: 'Facebook', ph: 'https://www.facebook.com/...' },
  { id: 'tiktok', label: 'TikTok', ph: 'https://www.tiktok.com/@...' },
  { id: 'youtube', label: 'YouTube', ph: 'https://www.youtube.com/@...' },
  { id: 'linkedin', label: 'LinkedIn', ph: 'https://www.linkedin.com/company/...' },
  { id: 'maps', label: 'Ficha de Google Maps', ph: 'https://maps.app.goo.gl/...' },
] as const;

export function seoRedes(): string[] {
  try {
    const r = getSetting<Record<string, string>>('seo_redes', {});
    return REDES.map((x) => (r[x.id] || '').trim()).filter((u) => /^https:\/\//.test(u));
  } catch {
    return [];
  }
}
