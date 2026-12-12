'use server';
import { redirect } from 'next/navigation';
import { requireAdmin } from '../auth';
import { sendCampaign, sendTest, type Audience } from '../push';

const t = (fd: FormData, k: string, n: number) => String(fd.get(k) ?? '').trim().slice(0, n);
const link = (v: string) => (!v ? '/' : /^(https?:\/\/|\/)/.test(v) ? v : '/' + v);

function read(fd: FormData) {
  const audience: Audience = {
    kind: (['cliente', 'negocio'].includes(String(fd.get('kind'))) ? fd.get('kind') : 'todos') as Audience['kind'],
    zonas: fd.getAll('zonas').map(String).slice(0, 10),
    device: (['celu', 'compu'].includes(String(fd.get('device'))) ? fd.get('device') : 'todos') as Audience['device'],
  };
  return { title: t(fd, 'title', 60), body: t(fd, 'body', 160), url: link(t(fd, 'url', 300)), image: t(fd, 'image', 300) || undefined, audience };
}

export async function pushSend(fd: FormData) {
  const u = await requireAdmin();
  const c = read(fd);
  if (!c.title) redirect('/admin/push?e=titulo');
  if (fd.get('test') === '1') {
    const r = await sendTest(u.id, { title: c.title, body: c.body, url: c.url, image: c.image });
    redirect(`/admin/push?prueba=${r.ok}-${r.targets}`);
  }
  if (fd.get('confirm') !== '1') redirect('/admin/push?e=confirmar');
  const r = await sendCampaign({ ...c, author: u.email.split('@')[0] });
  redirect(`/admin/push?enviada=${r.ok}-${r.targets}`);
}
