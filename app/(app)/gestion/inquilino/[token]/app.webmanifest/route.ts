import { loadPortal } from '@/lib/server/portal';

// Manifiesto de la app del inquilino, con el nombre y el logo de la inmobiliaria.
export async function GET(_: Request, { params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  const P = loadPortal(token);
  if (!P) return new Response('No encontrado', { status: 404 });
  const base = `/gestion/inquilino/${token}`;
  const m = {
    id: base,
    name: `inmoya Gestión · ${P.biz.name}`,
    short_name: P.biz.name.slice(0, 12),
    description: `Tu alquiler de ${P.unit.name}: cuotas, recibos y pagos.`,
    start_url: `${base}?app=1`,
    scope: base,
    display: 'standalone',
    background_color: '#ffffff',
    theme_color: '#17153b',
    lang: 'es-AR',
    icons: [
      { src: `${base}/icono/192`, sizes: '192x192', type: 'image/png', purpose: 'any' },
      { src: `${base}/icono/512`, sizes: '512x512', type: 'image/png', purpose: 'any' },
      { src: `${base}/icono/512m`, sizes: '512x512', type: 'image/png', purpose: 'maskable' },
    ],
  };
  return new Response(JSON.stringify(m), { headers: { 'content-type': 'application/manifest+json', 'cache-control': 'private, max-age=3600' } });
}
