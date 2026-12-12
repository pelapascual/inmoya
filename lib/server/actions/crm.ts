'use server';
import { revalidatePath } from 'next/cache';
import { db, now } from '../db';
import { requireAdmin } from '../auth';
import { STAGES, phoneDigits } from '../crm';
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
