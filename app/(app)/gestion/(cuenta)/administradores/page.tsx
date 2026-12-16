import { AdminsPage } from '@/components/app/AdminsPage';

export const metadata = { title: 'Administradores' };

export default async function Administradores({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  return <AdminsPage base="/gestion/administradores" sp={await searchParams} />;
}
