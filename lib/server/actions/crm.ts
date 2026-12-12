'use server';
import { revalidatePath } from 'next/cache';
import { db, now } from '../db';
import { requireAdmin } from '../auth';
import { ROLES, STAGES, phoneDigits, touchContact } from '../crm';
import { redirect } from 'next/navigation';

export async function updateContact(fd: FormData) {
  const u = await requireAdmin();
  const id = Number(fd.get('id'));
  const stage = String(fd.get('stage') || '');
  if (STAGES.some(([k]) => k === stage)) db().prepare('UPDATE contacts SET stage = ? WHERE id = ?').run(stage, id);
  if (fd.has('tags')) {
    const tags = String(fd.get('tags')).split(',').map((t) => t.trim().toLowerCase()).filter(Boolean).slice(0, 12);
    db().prepare('UPDATE contacts SET tags = ? WHERE id = ?').run(JSON.stringify([...new Set(tags)]), id);
  }
  if (fd.has('name')) db().prepare('UPDATE contacts SET name = ? WHERE id = ?').run(String(fd.get('name')).trim().slice(0, 80) || null, id);
  if (fd.has('whatsapp')) db().prepare('UPDATE contacts SET whatsapp = ?, email = ?, city = ? WHERE id = ?').run(clean(fd, 'whatsapp', 40), cleanMail(fd), clean(fd, 'city', 60), id);
  if (fd.has('x_direccion')) {
    const extra: Record<string, string> = {};
    for (const k of EXTRA) { const v = clean(fd, 'x_' + k, 200); if (v) extra[k] = v; }
    db().prepare('UPDATE contacts SET extra = ? WHERE id = ?').run(JSON.stringify(extra), id);
  }
  const note = String(fd.get('note') || '').trim().slice(0, 1000);
  if (note) {
    db().prepare('INSERT INTO contact_notes (contact_id, text, author, ts) VALUES (?,?,?,?)').run(id, note, u.email.split('@')[0], now());
    db().prepare('UPDATE contacts SET last_at = ? WHERE id = ?').run(now(), id);
  }
  revalidatePath(`/admin/crm/${id}`);
  revalidatePath('/admin/crm');
}

/** Derecho de supresión (Ley 25.326): borra la ficha, sus notas y sus alertas, y anonimiza sus consultas. */
export async function forgetContact(fd: FormData) {
  await requireAdmin();
  if (fd.get('confirm') !== 'BORRAR') return;
  const id = Number(fd.get('id'));
  const c = db().prepare('SELECT * FROM contacts WHERE id = ?').get(id) as { email: string | null; whatsapp: string | null; kind: string } | undefined;
  if (!c || c.kind === 'negocio') return;
  const pd = phoneDigits(c.whatsapp);
  for (const a of db().prepare('SELECT id, email, whatsapp FROM alerts').all() as { id: number; email: string | null; whatsapp: string | null }[])
    if ((c.email && a.email === c.email) || (pd && phoneDigits(a.whatsapp) === pd)) db().prepare('DELETE FROM alerts WHERE id = ?').run(a.id);
  for (const l of db().prepare('SELECT id, contact FROM leads').all() as { id: number; contact: string }[])
    if ((c.email && l.contact.trim().toLowerCase() === c.email) || (pd && phoneDigits(l.contact) === pd)) db().prepare("UPDATE leads SET name = 'Datos borrados', contact = '-', message = NULL WHERE id = ?").run(l.id);
  db().prepare('DELETE FROM contacts WHERE id = ?').run(id);
  redirect('/admin/crm');
}

const EXTRA = ['direccion', 'cuit', 'web', 'instagram', 'rubro'] as const;
const clean = (fd: FormData, k: string, max: number) => String(fd.get(k) ?? '').trim().slice(0, max) || null;
const cleanMail = (fd: FormData, k = 'email') => {
  const v = clean(fd, k, 120)?.toLowerCase() ?? null;
  return v && /^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(v) ? v : null;
};
/** Fecha de nacimiento: día y mes obligatorios juntos, año opcional. Se guarda "AAAA-MM-DD" o "--MM-DD". */
function birthOf(fd: FormData) {
  const d = Number(fd.get('b_d')), m = Number(fd.get('b_m')), y = Number(fd.get('b_y'));
  if (!(d >= 1 && d <= 31 && m >= 1 && m <= 12)) return null;
  const mmdd = `${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
  return y >= 1900 && y <= new Date().getFullYear() ? `${y}-${mmdd}` : `--${mmdd}`;
}

/** Suma o edita una persona de la ficha (dueño, administrador…). */
export async function savePerson(fd: FormData) {
  await requireAdmin();
  const cid = Number(fd.get('contact_id'));
  const pid = Number(fd.get('pid')) || 0;
  const name = clean(fd, 'name', 80);
  if (!cid || !name) return;
  const role = ROLES.some(([k]) => k === fd.get('role')) ? String(fd.get('role')) : 'otro';
  const birth = birthOf(fd);
  const greet = birth && fd.get('greet') === '1' ? 1 : 0;
  const vals = [role, name, clean(fd, 'whatsapp', 40), cleanMail(fd), birth, greet, clean(fd, 'notes', 300)];
  if (pid) db().prepare('UPDATE contact_people SET role = ?, name = ?, whatsapp = ?, email = ?, birth = ?, greet = ?, notes = ? WHERE id = ? AND contact_id = ?').run(...vals, pid, cid);
  else db().prepare('INSERT INTO contact_people (role, name, whatsapp, email, birth, greet, notes, contact_id, created_at) VALUES (?,?,?,?,?,?,?,?,?)').run(...vals, cid, now());
  db().prepare('UPDATE contacts SET last_at = MAX(last_at, ?) WHERE id = ?').run(now(), cid);
  revalidatePath(`/admin/crm/${cid}`);
  redirect(`/admin/crm/${cid}?ok=persona`);
}

export async function deletePerson(fd: FormData) {
  await requireAdmin();
  const cid = Number(fd.get('contact_id'));
  db().prepare('DELETE FROM contact_people WHERE id = ? AND contact_id = ?').run(Number(fd.get('pid')), cid);
  revalidatePath(`/admin/crm/${cid}`);
  redirect(`/admin/crm/${cid}?ok=borrada`);
}

/** Alta a mano de una ficha (un negocio o una persona que no pasó por el sitio). */
export async function createContact(fd: FormData) {
  await requireAdmin();
  const name = clean(fd, 'name', 80);
  if (!name) redirect('/admin/crm?nuevo=1&e=nombre');
  const kind = fd.get('kind') === 'negocio' ? 'negocio' : 'cliente';
  const wa = clean(fd, 'whatsapp', 40), email = cleanMail(fd);
  let id = touchContact({ kind, name, whatsapp: wa, email, city: clean(fd, 'city', 60), source: 'manual' });
  if (!id) {
    const t = now();
    id = Number(db().prepare("INSERT INTO contacts (key, kind, name, city, sources, first_at, last_at, stage) VALUES (?,?,?,?,'[\"manual\"]',?,?,?)")
      .run('man:' + t.toString(36) + Math.random().toString(36).slice(2, 6), kind, name, clean(fd, 'city', 60), t, t, kind === 'negocio' ? 'cliente' : 'nuevo').lastInsertRowid);
  }
  revalidatePath('/admin/crm');
  redirect(`/admin/crm/${id}`);
}
