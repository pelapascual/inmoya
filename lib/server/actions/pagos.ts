'use server';
import { revalidatePath } from 'next/cache';
import { redirect } from 'next/navigation';
import { db, setSetting } from '../db';
import { requireAdmin, requireBusiness } from '../auth';
import { approveCharge, createCharge, monthlyPlanCharges, prices, refreshPacks, type Charge, type ChargeKind, type PayInfo, type Prices } from '../billing';
import { mpCheckoutUrl, mpEnabled } from '../mp';
import { launch, ownerFreeAvailable } from '../launch';
import { mailRejected } from '../notify';
import { onPaid } from '../afterpay';

const LABEL: Record<string, string> = { aviso: 'Aviso 30 días', aviso_dest: 'Aviso destacado 30 días', renov: 'Renovación 30 días', destacado: 'Destacar 30 días' };

/** El negocio compra un aviso suelto, una renovación o un destacado para una propiedad. */
export async function buyForListing(fd: FormData) {
  const { biz } = await requireBusiness();
  const id = Number(fd.get('id'));
  const kind = String(fd.get('kind')) as ChargeKind;
  if (!['aviso', 'aviso_dest', 'renov', 'destacado'].includes(kind)) return;
  if ((kind === 'aviso_dest' || kind === 'destacado') && !launch().biz_feature) return; // destacar lo hace solo el super admin
  const l = db().prepare('SELECT id, title, tipo, barrio, zona, price, photos FROM listings WHERE id = ? AND business_id = ?').get(id, biz.id) as { id: number; title: string | null; tipo: string; barrio: string | null; zona: string; price: number; photos: string } | undefined;
  if (!l) return;
  if (kind !== 'destacado' && (!l.price || l.photos === '[]')) redirect(`/panel/propiedades/${id}?ok=faltan-datos`);
  const open = db().prepare("SELECT id FROM charges WHERE business_id = ? AND listing_id = ? AND kind = ? AND status IN ('pendiente','rechazado','informado')").get(biz.id, id, kind) as { id: number } | undefined;
  const p = prices() as Prices;
  const amount = p[kind as keyof Prices];
  const name = l.title || `${l.tipo}${l.barrio ? ' en ' + l.barrio : ''}`;
  // Lanzamiento: el primer aviso de cada dueño es gratis (sale publicado al instante, sin pasar por Pagos).
  if (kind === 'aviso' && !open && ownerFreeAvailable(biz.id, biz.kind)) {
    const days = launch().owner_free_days;
    const cid = createCharge({ bizId: biz.id, kind: 'aviso', concept: `Primer aviso gratis ${days} días · ${name}`, amount: 0, listingId: id, meta: { days }, dueDays: 0 });
    if (cid) approveCharge(cid, 'gratis');
    redirect(`/panel/propiedades/${id}?ok=gratis`);
  }
  const cid = open?.id ?? createCharge({ bizId: biz.id, kind, concept: `${LABEL[kind]} · ${name}`, amount, listingId: id, dueDays: 3 });
  redirect(`/panel/pagos?c=${cid}`);
}

/** Compra un pack de refresh (chico o grande). Se acreditan cuando el pago queda aprobado. */
export async function buyRefresh(fd: FormData) {
  const { biz } = await requireBusiness();
  const size = fd.get('pack') === 'l' ? 'l' : 's';
  const n = refreshPacks()[size];
  const amount = prices()[size === 'l' ? 'refresh_l' : 'refresh_s'];
  if (!n || !amount) redirect('/panel/pagos');
  const open = db().prepare("SELECT id FROM charges WHERE business_id = ? AND kind = 'refresh' AND status IN ('pendiente','rechazado') AND meta = ?").get(biz.id, JSON.stringify({ n })) as { id: number } | undefined;
  const cid = open?.id ?? createCharge({ bizId: biz.id, kind: 'refresh', concept: `Pack de ${n} refresh`, amount, meta: { n }, dueDays: 3 });
  redirect(`/panel/pagos?c=${cid}`);
}

export async function payWithMP(fd: FormData) {
  const { biz } = await requireBusiness();
  const home = fd.get('from') === 'gestion' ? '/gestion/pagos' : '/panel/pagos';
  if (!mpEnabled()) redirect(home);
  const c = db().prepare("SELECT * FROM charges WHERE id = ? AND business_id = ? AND status IN ('pendiente','rechazado')").get(Number(fd.get('id')), biz.id) as Charge | undefined;
  if (!c) redirect(home);
  let url = '';
  try {
    url = await mpCheckoutUrl(c);
  } catch {
    redirect(home + '?ok=mp-error');
  }
  redirect(url);
}

// ——— Super admin ———
export async function reviewCharge(fd: FormData) {
  await requireAdmin();
  const id = Number(fd.get('id'));
  const op = String(fd.get('op'));
  if (op === 'ok' && approveCharge(id, String(fd.get('method') || 'transferencia'))) onPaid(id);
  if (op === 'no' && db().prepare("UPDATE charges SET status = 'rechazado', reject_reason = ? WHERE id = ? AND status = 'informado'").run(String(fd.get('reason') || 'No encontramos la transferencia.').slice(0, 200), id).changes) mailRejected(id);
  if (op === 'anular') db().prepare("UPDATE charges SET status = 'anulado' WHERE id = ? AND status != 'pagado'").run(id);
  revalidatePath('/admin/cobros');
}

export async function addCharge(fd: FormData) {
  await requireAdmin();
  const bizId = Number(fd.get('biz'));
  const amount = Number(String(fd.get('amount')).replace(/\D/g, ''));
  const concept = String(fd.get('concept') || '').trim();
  const kind = (['publicidad', 'otro', 'plan'].includes(String(fd.get('kind'))) ? String(fd.get('kind')) : 'otro') as ChargeKind;
  if (!bizId || !amount || !concept) redirect('/admin/cobros?ok=faltan');
  createCharge({ bizId, kind, concept, amount });
  revalidatePath('/admin/cobros');
  redirect('/admin/cobros?ok=creado');
}

export async function genMonthly() {
  await requireAdmin();
  const n = monthlyPlanCharges();
  redirect(`/admin/cobros?ok=cuotas-${n}`);
}

export async function savePayment(fd: FormData) {
  await requireAdmin();
  const t = (k: string, max = 80) => String(fd.get(k) || '').trim().slice(0, max);
  const pay: PayInfo = {
    alias: t('alias', 40), holder: t('holder'), bank: t('bank', 40) || 'Lemon', cvu: t('cvu', 22).replace(/\D/g, ''), cuit: t('cuit', 13),
    mp_on: fd.get('mp_on') === 'on', due_days: Math.max(1, Math.min(60, Number(fd.get('due_days')) || 10)),
  };
  setSetting('pay', pay);
  const n = (k: string, d: number) => Math.max(0, Number(String(fd.get(k) ?? '').replace(/\D/g, '')) || d);
  const p = prices();
  setSetting('prices', {
    aviso: n('p_aviso', p.aviso), aviso_dest: n('p_aviso_dest', p.aviso_dest), renov: n('p_renov', p.renov), destacado: n('p_destacado', p.destacado),
    refresh_s: n('p_refresh_s', p.refresh_s), refresh_l: n('p_refresh_l', p.refresh_l),
    gestion: n('p_gestion', p.gestion), gestion_off: Math.min(100, Math.max(0, Number(String(fd.get('p_gestion_off') ?? '').replace(/\D/g, '')) || 0)), gestion_trial: Math.min(90, n('p_gestion_trial', p.gestion_trial)),
  });
  const rp = refreshPacks();
  setSetting('refresh_packs', { s: n('rp_s', rp.s), l: n('rp_l', rp.l), cooldown_h: Math.min(24 * 30, n('rp_cooldown', rp.cooldown_h)) });
  setSetting('free_plans', fd.getAll('free_plans').map(String));
  revalidatePath('/admin/cobros');
  redirect('/admin/cobros?ok=guardado');
}
