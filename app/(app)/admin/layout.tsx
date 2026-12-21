import type { Metadata } from 'next';
import { SideNav } from '@/components/app/SideNav';
import { TopBar } from '@/components/app/TopBar';
import { requireAdmin, businessOf } from '@/lib/server/auth';
import { adminMenu } from '@/lib/server/admin-menu';

export const metadata: Metadata = { title: 'Super admin', robots: { index: false } };

export default async function AdminLayout({ children }: { children: React.ReactNode }) {
  const u = await requireAdmin();
  const items = adminMenu();
  return (
    <>
      <TopBar email={u.email} name={u.name}>{businessOf(u.id) && <a href="/panel">Mi panel de negocio</a>}</TopBar>
      <div className="ap-shell ap-wide">
        <SideNav label="Super admin" items={items} head={<div className="biz"><div className="av" style={{ background: 'var(--card)' }}>iy</div><div><b>Super admin</b><span>Equipo inmoya</span></div></div>} />
        <div className="ap-main">{children}</div>
      </div>
    </>
  );
}
