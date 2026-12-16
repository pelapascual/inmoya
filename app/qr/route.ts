import QRCode from 'qrcode';
import { SITE_URL } from '@/lib/seo';

// QR de una página de inmoya (propiedad, negocio o servicio), que va en la ficha abajo de quién la publica.
// Solo acepta rutas del propio sitio (?p=/propiedad/...), así nadie lo usa para generar QR a otros lados.
// Lleva UTM para ver en estadísticas cuántas visitas llegan escaneando. Con &dl=1 se descarga para imprimir.
export async function GET(req: Request) {
  const q = new URL(req.url).searchParams;
  const p = q.get('p') || '';
  if (!/^\/(propiedad|inmobiliaria|servicios|negocio)(\/[\w%.-]*)*$/.test(p) || p.length > 300) return new Response(null, { status: 400 });
  const campaign = (q.get('c') || 'ficha').replace(/[^\w-]/g, '').slice(0, 30) || 'ficha';
  const url = new URL(SITE_URL + p);
  url.searchParams.set('utm_source', 'qr');
  url.searchParams.set('utm_medium', 'ficha');
  url.searchParams.set('utm_campaign', campaign);
  const svg = await QRCode.toString(url.toString(), { type: 'svg', margin: 1, errorCorrectionLevel: 'M', color: { dark: '#17153bff', light: '#ffffffff' } });
  const name = p.split('/').filter(Boolean).pop()?.replace(/[^\w-]/g, '').slice(0, 60) || 'inmoya';
  return new Response(svg, {
    headers: {
      'Content-Type': 'image/svg+xml',
      'Cache-Control': 'public, max-age=86400, s-maxage=604800',
      ...(q.get('dl') ? { 'Content-Disposition': `attachment; filename="qr-${name}.svg"` } : {}),
    },
  });
}
