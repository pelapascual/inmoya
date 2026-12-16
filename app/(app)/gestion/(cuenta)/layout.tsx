import Link from 'next/link';
import { SideNav } from '@/components/app/SideNav';
import { TopBar } from '@/components/app/TopBar';
import { requireBusiness } from '@/lib/server/auth';
import { db } from '@/lib/server/db';
import { stopImpersonating } from '@/lib/server/actions/panel';
import { gestionState } from '@/lib/server/gestion';
import { InstallApp } from '@/components/pwa/InstallApp';
import { today } from '@/lib/gestion';

export default async function GestionLayout({ children }: { children: React.ReactNode }) {
  const { user, biz, impersonating } = await requireBusiness('/gestion/alta');
  const onlyGestion = biz.kind === 'gestion';
  const st = gestionState(biz);
  const on = st.active || user.role === 'admin';
  const d = today();
  const c = on
    ? (db().prepare(
        `SELECT (SELECT COUNT(*) FROM g_units WHERE business_id = ?) units,
                (SELECT COUNT(*) FROM g_contracts WHERE business_id = ? AND status = 'vigente') contracts,
                (SELECT COUNT(*) FROM g_rents r JOIN g_contracts c ON c.id = r.contract_id WHERE r.business_id = ? AND r.status != 'pagado' AND r.due < ? AND c.status = 'vigente') late,
                (SELECT COUNT(*) FROM g_bills WHERE business_id = ? AND ((status = 'pendiente' AND approval = 'aprobado' AND due IS NOT NULL AND due < ?) OR approval = 'pendiente')) bills,
                (SELECT COUNT(*) FROM charges WHERE business_id = ? AND kind = 'gestion' AND status IN ('pendiente','rechazado')) debt`,
      ).get(biz.id, biz.id, biz.id, d, biz.id, d, biz.id) as { units: number; contracts: number; late: number; bills: number; debt: number })
    : { units: 0, contracts: 0, late: 0, bills: 0, debt: (db().prepare("SELECT COUNT(*) n FROM charges WHERE business_id = ? AND kind = 'gestion' AND status IN ('pendiente','rechazado')").get(biz.id) as { n: number }).n };
  const items = on
    ? [
        { href: '/gestion', label: 'Tablero' },
        { href: '/gestion/propiedades', label: 'Propiedades', count: c.units },
        { href: '/gestion/personas', label: 'Inquilinos y dueños' },
        { href: '/gestion/contratos', label: 'Contratos', count: c.contracts },
        { href: '/gestion/cobros', label: 'Cobros del alquiler', count: c.late },
        { href: '/gestion/impuestos', label: 'Gastos e impuestos', count: c.bills },
        { href: '/gestion/temporarios', label: 'Temporarios' },
        { href: '/gestion/liquidaciones', label: 'Liquidaciones' },
        { href: '/gestion/reportes', label: 'Reportes del mes' },
        { href: '/gestion/plantillas', label: 'Modelos de contrato' },
        { href: '/gestion/calculadora', label: 'Calculadora' },
        { href: '/gestion/mensajes', label: 'Mensajes' },
        { href: '/gestion/pagos', label: 'Pagos', count: c.debt },
        { href: '/gestion/administradores', label: 'Administradores' },
        { href: '/gestion/activar', label: 'Mi cuenta' },
      ]
    : [{ href: '/gestion/activar', label: 'Mi cuenta' }, { href: '/gestion/pagos', label: 'Pagos', count: c.debt }];
  return (
    <>
      <TopBar email={user.email} admin={user.role === 'admin'}>
        <span className="ges-tag">Gestión</span>
        {!onlyGestion && <Link href="/panel" className="ges-back">← inmoya Negocios</Link>}
        {impersonating && (
          <form action={stopImpersonating} className="row" style={{ background: 'var(--gold)', color: 'var(--ink)', borderRadius: 10, padding: '4px 10px', fontSize: 13 }}>
            Viendo como <b>{biz.name}</b> <button className="btn sm btn-dark" style={{ minHeight: 28 }}>Volver al admin</button>
          </form>
        )}
      </TopBar>
      <div className="ap-shell ges">
        <SideNav
          label="inmoya Gestión"
          items={items}
          rootSub={null}
          head={
            <div className="biz">
              <img className="av ges-av" src="/icons/ges-192.png" alt="" width={40} height={40} />
              <div><b>{biz.name}</b><span>{st.trial && st.active ? `Prueba gratis · ${st.daysLeft} ${st.daysLeft === 1 ? 'día' : 'días'}` : st.status === 'cortesia' && st.active ? 'inmoya Gestión · de regalo' : st.active ? 'inmoya Gestión' : st.status ? 'Abono vencido' : 'Sin activar'}</span></div>
            </div>
          }
        />
        <div className="ap-main">{children}</div>
      </div>
      {on && <InstallApp kind="gestion" />}
    </>
  );
}
