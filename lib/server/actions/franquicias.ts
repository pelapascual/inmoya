'use server';
import { redirect } from 'next/navigation';
import { db, now } from '../db';
import { touchContact } from '../crm';
import { adminInbox, sendLater, SITE } from '../mail';

const t = (fd: FormData, k: string, max = 200) => String(fd.get(k) ?? '').trim().slice(0, max);

/** "Quiero llevar InmoYa a mi zona": queda en el CRM con la etiqueta franquicia y avisa por mail al equipo. */
export async function franquiciaInteres(fd: FormData) {
  if (t(fd, 'web')) redirect('/franquicias?ok=1'); // campo trampa para robots
  const name = t(fd, 'nombre', 80);
  const zona = t(fd, 'zona', 120);
  const wa = t(fd, 'whatsapp', 40);
  const email = t(fd, 'email', 120);
  const msg = t(fd, 'mensaje', 800);
  if (!name || !zona || (!wa && !email) || fd.get('ok') !== '1') redirect('/franquicias?error=1#quiero');
  const id = touchContact({ name, whatsapp: wa || null, email: email || null, city: zona, source: 'franquicia', consent: true });
  if (id) {
    const c = db().prepare('SELECT tags FROM contacts WHERE id = ?').get(id) as { tags: string };
    const tags: string[] = JSON.parse(c.tags || '[]');
    if (!tags.includes('franquicia')) tags.push('franquicia');
    db().prepare("UPDATE contacts SET tags = ?, stage = CASE WHEN stage = 'perdido' THEN 'nuevo' ELSE stage END WHERE id = ?").run(JSON.stringify(tags), id);
    db().prepare('INSERT INTO contact_notes (contact_id, text, author, ts) VALUES (?,?,?,?)').run(id, `Quiere la franquicia de InmoYa en: ${zona}${msg ? `\n${msg}` : ''}`, 'Formulario de franquicias', now());
  }
  sendLater(adminInbox(), `Interesado en la franquicia: ${name} (${zona})`, {
    title: 'Alguien quiere llevar InmoYa a su zona',
    intro: `${name}\nZona: ${zona}${wa ? `\nWhatsApp: ${wa}` : ''}${email ? `\nMail: ${email}` : ''}${msg ? `\n\n${msg}` : ''}`,
    button: { label: 'Verlo en el CRM', url: `${SITE()}/admin/crm?t=franquicia` },
    audience: 'negocio',
  }, 'franquicia', String(id || ''));
  redirect('/franquicias?ok=1#quiero');
}
