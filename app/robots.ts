import type { MetadataRoute } from 'next';
import { abs } from '@/lib/seo';

// Qué puede recorrer Google (y los buscadores con IA). Los paneles, la API y las páginas personales quedan afuera.
export default function robots(): MetadataRoute.Robots {
  return {
    rules: [
      {
        userAgent: '*',
        allow: '/',
        disallow: ['/admin', '/panel', '/api/', '/entrar', '/elegir-clave', '/olvide-clave', '/mis-alertas', '/alerta/', '/lista', '/b/'],
      },
    ],
    sitemap: abs('/sitemap.xml'),
    host: abs('/'),
  };
}
