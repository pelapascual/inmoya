import { NextRequest } from 'next/server';
import { mailReceipt } from '@/lib/server/notify';
import { cookies } from 'next/headers';
import { revalidatePath } from 'next/cache';
import { currentUser, businessOf } from '@/lib/server/auth';
import { db, now } from '@/lib/server/db';
import { readReceipt, saveReceipt, type Charge } from '@/lib/server/billing';

async function who() {
  const u = await currentUser();
  if (!u) return null;
  let bizId = businessOf(u.id)?.id ?? 0;
  if (u.role === 'admin') {
    const as = Number((await cookies()).get('iy_as')?.value);
    if (as) bizId = as;
  }
  return { admin: u.role === 'admin', bizId };
}

// Ver un comprobante: solo el negocio dueño o el super admin.
export async function GET(req: NextRequest) {
  const w = await who();
  const c = db().prepare('SELECT business_id, receipt FROM charges WHERE id = ?').get(Number(req.nextUrl.searchParams.get('id'))) as Pick<Charge, 'business_id' | 'receipt'> | undefined;
  if (!w || !c || !c.receipt || (!w.admin && c.business_id !== w.bizId)) return new Response('No encontrado', { status: 404 });
  const f = readReceipt(c.receipt);
  if (!f) return new Response('No encontrado', { status: 404 });
  return new Response(new Uint8Array(f.buf), { headers: { 'content-type': f.type, 'cache-control': 'private, no-store', 'x-content-type-options': 'nosniff', 'content-disposition': 'inline' } });
}

// Subir el comprobante de una transferencia.
export async function POST(req: NextRequest) {
  const origin = req.headers.get('origin');
  const host = req.headers.get('x-forwarded-host') ?? req.headers.get('host');
  if (origin && host && new URL(origin).host !== host) return new Response('Origen no permitido', { status: 403 });
  const w = await who();
  if (!w?.bizId) return new Response('Sin sesión', { status: 401 });
  const fd = await req.formData().catch(() => null);
  const id = Number(fd?.get('id'));
  const file = fd?.get('file');
  const note = String(fd?.get('note') ?? '').trim().slice(0, 300) || null;
  const c = db().prepare('SELECT * FROM charges WHERE id = ? AND business_id = ?').get(id, w.bizId) as Charge | undefined;
  if (!c || !['pendiente', 'rechazado', 'informado'].includes(c.status)) return new Response('Ese cobro ya no se puede pagar', { status: 400 });
  if (!(file instanceof File) || !file.size) return new Response('Falta el comprobante', { status: 400 });
  if (file.size > 15e6) return new Response('El archivo pesa más de 15 MB', { status: 413 });
  try {
    const rel = await saveReceipt(w.bizId, id, Buffer.from(await file.arrayBuffer()));
    db().prepare("UPDATE charges SET status = 'informado', receipt = ?, note = ?, method = 'transferencia', informed_at = ?, reject_reason = NULL WHERE id = ?").run(rel, note, now(), id);
  } catch {
    return new Response('No pudimos leer el archivo. Mandá una foto o captura (JPG, PNG) o un PDF.', { status: 415 });
  }
  mailReceipt(id);
  revalidatePath('/panel/pagos');
  revalidatePath('/gestion/pagos');
  revalidatePath('/admin/cobros');
  return Response.json({ ok: true });
}
