import type { NextConfig } from 'next';

const nextConfig: NextConfig = {
  reactStrictMode: true,
  // Genera un servidor Node autónomo (.next/standalone) para correr en servidor propio o Docker.
  output: 'standalone',
  poweredByHeader: false,
  // Los banners suben dos imágenes por formulario (se achican en el servidor).
  experimental: { serverActions: { bodySizeLimit: '26mb' } },
  images: {
    // Las fotos de las inmobiliarias se sirven en AVIF (o WebP si el navegador no lo soporta),
    // recortadas al tamaño exacto de cada pantalla y cacheadas en el CDN.
    formats: ['image/avif', 'image/webp'],
    deviceSizes: [360, 480, 640, 828, 1080, 1280, 1600],
    imageSizes: [64, 128, 256, 384],
    minimumCacheTTL: 60 * 60 * 24 * 30,
    remotePatterns: [
      // Acá se suma el dominio donde se guarden las fotos (por ejemplo el propio server o un bucket S3/R2).
      { protocol: 'https', hostname: '*.supabase.co' },
      { protocol: 'https', hostname: '*.r2.dev' },
    ],
  },
  async headers() {
    return [
      {
        source: '/:all*(svg|jpg|jpeg|png|webp|avif|woff2)',
        headers: [{ key: 'Cache-Control', value: 'public, max-age=31536000, immutable' }],
      },
    ];
  },
};

export default nextConfig;
