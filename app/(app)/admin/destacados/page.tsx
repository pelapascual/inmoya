import { DestacadosView } from '@/components/admin/DestacadosView';

export default async function Destacados({ searchParams }: { searchParams: Promise<{ q?: string; ok?: string }> }) {
  const sp = await searchParams;
  return <DestacadosView q={sp.q} okKey={sp.ok} />;
}
