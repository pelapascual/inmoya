import { AnaliticaView } from '@/components/admin/AnaliticaView';

export default async function Analitica({ searchParams }: { searchParams: Promise<{ d?: string }> }) {
  return <AnaliticaView d={(await searchParams).d} />;
}
