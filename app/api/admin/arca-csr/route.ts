import { currentUser } from '@/lib/server/auth';
import { arcaConf } from '@/lib/server/payconf';

// Pedido de certificado (CSR) para subir a ARCA. Solo el super admin. La clave privada nunca sale del servidor.
export async function GET() {
  const u = await currentUser();
  if (!u || u.role !== 'admin') return new Response('Solo el equipo de inmoya', { status: 403 });
  const c = arcaConf();
  if (!c.csr) return new Response('Todavía no generaste el pedido', { status: 404 });
  return new Response(c.csr, { headers: { 'content-type': 'application/pkcs10', 'content-disposition': 'attachment; filename="inmoya-arca.csr"', 'cache-control': 'no-store' } });
}
