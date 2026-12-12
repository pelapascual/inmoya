'use server';
import { revalidatePath } from 'next/cache';
import { redirect } from 'next/navigation';
import { requireAdmin } from '../auth';
import { importElements, importOSM } from '../places';

export async function runOSM() {
  await requireAdmin();
  const r = await importOSM();
  revalidatePath('/admin/lugares');
  redirect(`/admin/lugares?${r.ok ? 'ok=1' : 'err=1'}`);
}

/** Por si el servidor no llega a OpenStreetMap: se baja el archivo desde el navegador y se sube acá. */
export async function uploadOSM(fd: FormData) {
  await requireAdmin();
  const f = fd.get('file');
  let ok = false;
  if (f instanceof File && f.size && f.size < 60e6) {
    try {
      const j = JSON.parse(await f.text()) as { elements?: unknown[] };
      if (Array.isArray(j.elements)) {
        importElements(j.elements as Parameters<typeof importElements>[0]);
        ok = true;
      }
    } catch {}
  }
  revalidatePath('/admin/lugares');
  redirect(`/admin/lugares?${ok ? 'ok=1' : 'err=2'}`);
}
