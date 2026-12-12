'use server';
import { redirect } from 'next/navigation';
import { requireAdmin } from '../auth';
import { setSetting } from '../db';
import { seasonConfig } from '../seasons';
import { DECOS, SEASONS, type DecoKey } from '@/lib/seasons';

export async function saveSeasons(fd: FormData) {
  await requireAdmin();
  const cfg = seasonConfig();
  const mode = String(fd.get('mode'));
  cfg.mode = mode === 'off' ? 'off' : mode === 'auto' ? 'auto' : 'manual';
  cfg.active = cfg.mode === 'manual' ? (SEASONS.some((s) => s.id === mode) ? mode : null) : null;
  if (cfg.mode === 'manual' && !cfg.active) cfg.mode = 'auto';
  for (const s of SEASONS) {
    const t = (k: string, n: number) => String(fd.get(`${s.id}_${k}`) ?? '').trim().slice(0, n);
    cfg.edits[s.id] = {
      bar: t('bar', 140) || s.bar, cta: t('cta', 30), link: t('link', 300) || '/',
      decos: fd.getAll(`${s.id}_decos`).map(String).filter((d): d is DecoKey => DECOS.some(([k]) => k === d)),
    };
  }
  setSetting('temporada', cfg);
  redirect('/admin/temporadas?ok=1');
}
