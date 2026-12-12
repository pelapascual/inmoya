'use server';
import { redirect } from 'next/navigation';
import { requireAdmin } from '../auth';
import { SITE, sendMail, verifyMail } from '../mail';

export async function testMail(fd: FormData) {
  const u = await requireAdmin();
  const to = String(fd.get('to') || u.email).trim();
  const err = await verifyMail();
  if (err) redirect('/admin/mails?err=' + encodeURIComponent(err.slice(0, 200)));
  const ok = await sendMail(to, 'Prueba de mail de inmoya', {
    title: '¡Los mails de inmoya funcionan! 🎉',
    intro: 'Este es un mail de prueba. Así se van a ver la bienvenida, los avisos de pago, los vencimientos, las alertas y los "bajó de precio".',
    button: { label: 'Ir a inmoya', url: SITE() },
  }, 'prueba');
  redirect('/admin/mails?' + (ok ? 'ok=1' : 'err=' + encodeURIComponent('No se pudo mandar. Mirá el registro de abajo.')));
}
