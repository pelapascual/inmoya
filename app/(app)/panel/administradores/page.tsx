import { AdminsPage } from '@/components/app/AdminsPage';

export const metadata = { title: 'Administradores' };

export default async function Administradores({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  return <AdminsPage base="/panel/administradores" sp={await searchParams} />;
}
