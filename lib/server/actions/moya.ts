'use server';
import { redirect } from 'next/navigation';
import { requireAdmin } from '../auth';
import { setSetting } from '../db';
import type { MoyaCfg } from '@/lib/moya';

const s = (v: FormDataEntryValue | null, max: number) => String(v ?? '').trim().slice(0, max);

export async function saveMoya(fd: FormData) {
  await requireAdmin();
  const de = fd.getAll('sin_de'), a = fd.getAll('sin_a');
  const sin = de.map((x, i) => ({ de: s(x, 60), a: s(a[i], 120) })).filter((x) => x.de && x.a).slice(0, 300);
  const cl = fd.getAll('faq_claves'), re = fd.getAll('faq_resp'), li = fd.getAll('faq_link');
  const faq = cl.map((x, i) => {
    const link = s(li[i], 300);
    return { claves: s(x, 300), resp: s(re[i], 600), ...(/^(\/|https:\/\/)\S*$/.test(link) ? { link } : {}) };
  }).filter((x) => x.claves && x.resp).slice(0, 100);
  const cfg: MoyaCfg = { saludo: s(fd.get('saludo'), 400), sin, faq };
  setSetting('moya', cfg);
  redirect('/admin/moya?ok=1');
}
