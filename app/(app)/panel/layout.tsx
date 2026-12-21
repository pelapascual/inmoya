import type { Metadata } from 'next';
import { SideNav } from '@/components/app/SideNav';
import { TopBar } from '@/components/app/TopBar';
import { requireBusiness } from '@/lib/server/auth';
import { db } from '@/lib/server/db';
import { kindLabel, publishesProps } from '@/lib/plans';
import { stopImpersonating } from '@/lib/server/actions/panel';
import { InstallApp } from '@/components/pwa/InstallApp';
import { redirect } from 'next/navigation';
import { modosFor } from '@/lib/modos';

export const metadata: Metadata = { title: 'Panel', robots: { index: false } };

export default async function PanelLayout({ children }: { children: React.ReactNode }) {
  const { user, biz, impersonating } = await requireBusiness();
  // Las cuentas que solo usan inmoya Gestión no tienen panel de Negocios.
  if (biz.kind === 'gestion') redirect('/gestion');
  const c = db().prepare(
    `SELECT (SELECT COUNT(*) FROM listings WHERE business_id = ?) props,
            (SELECT COUNT(*) FROM leads WHERE business_id = ? AND status = 'nueva') leads,
            (SELECT COUNT(*) FROM charges WHERE business_id = ? AND status IN ('pendiente','rechazado')) debt`,
  ).get(biz.id, biz.id, biz.id) as { props: number; leads: number; debt: number };
  const isInmo = publishesProps(biz.kind);
  const items = [
    { href: '/panel', label: isInmo ? 'Propiedades' : 'Inicio', count: isInmo ? c.props : 0 },
    { href: '/panel/consultas', label: 'Consultas', count: c.leads },
    { href: '/panel/tasaciones', label: 'Pedidos de tasación' },
    { href: '/panel/estadisticas', label: 'Estadísticas' },
    ...(isInmo ? [{ href: '/panel/resenas', label: 'Opiniones' }] : []),
    ...(biz.kind === 'inmobiliaria' && !biz.import_off ? [{ href: '/panel/importar', label: 'Importar propiedades' }] : []),
    { href: '/panel/redes', label: 'Instagram y videos' },
    { href: '/panel/negocio', label: 'Mi negocio' },
    { href: '/panel/administradores', label: 'Administradores' },
    { href: '/panel/publicitar', label: 'Publicitar' },
    { href: '/panel/pagos', label: 'Pagos', count: c.debt },
    { href: '/panel/plan', label: 'Plan' },
  ];
  const initials = biz.name.split(/\s+/).map((w) => w[0]).join('').slice(0, 2).toUpperCase();
  return (
    <>
      <TopBar email={user.email} name={user.name} admin={user.role === 'admin'} modos={modosFor(biz.kind)} modo="publicar">
        {impersonating && (
          <form action={stopImpersonating} className="row" style={{ background: 'var(--gold)', color: 'var(--ink)', borderRadius: 10, padding: '4px 10px', fontSize: 13 }}>
            Viendo como <b>{biz.name}</b> <button className="btn sm btn-dark" style={{ minHeight: 28 }}>Volver al admin</button>
          </form>
        )}
      </TopBar>
      <div className="ap-shell">
        <SideNav
          label="Panel del negocio"
          items={items}
          head={
            <div className="biz">
              <div className="av">{initials}</div>
              <div><b>{biz.name}</b><span>{kindLabel(biz.kind)} · plan {biz.plan}{biz.verified ? ' · ✓' : ''}</span></div>
            </div>
          }
        />
        <div className="ap-main">{children}</div>
      </div>
      <InstallApp kind="negocio" />
    </>
  );
}
