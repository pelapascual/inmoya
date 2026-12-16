import { permanentRedirect } from 'next/navigation';

// La calculadora vive en /calculadoras/alquiler: este link corto sigue andando.
export default async function Page({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const sp = await searchParams;
  const q = new URLSearchParams(Object.entries(sp).filter(([, v]) => v != null) as [string, string][]).toString();
  permanentRedirect(`/calculadoras/alquiler${q ? `?${q}` : ''}`);
}
