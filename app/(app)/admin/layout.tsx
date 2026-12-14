import type { Metadata } from 'next';
import { SideNav } from '@/components/app/SideNav';
import { TopBar } from '@/components/app/TopBar';
import { requireAdmin, businessOf } from '@/lib/server/auth';
import { db } from '@/lib/server/db';

export const metadata: Metadata = { title: 'Super admin', robots: { index: false } };

export default async function AdminLayout({ children }: { children: React.ReactNode }) {
  const u = await requireAdmin();
  const c = db().prepare(
    `SELECT (SELECT COUNT(*) FROM listings WHERE status = 'revision') mod,
            (SELECT COUNT(*) FROM businesses WHERE verified = 0 AND cuit IS NOT NULL) ver,
            (SELECT COUNT(*) FROM charges WHERE status = 'informado') pay,
            (SELECT COUNT(*) FROM alert_hits h JOIN alerts a ON a.id = h.alert_id WHERE h.sent_at IS NULL AND a.status = 'activa') al,
            (SELECT COUNT(*) FROM watch_events e JOIN watches w ON w.id = e.watch_id WHERE e.sent_at IS NULL AND w.active = 1) we,
            (SELECT COUNT(*) FROM listings WHERE featured_until > ?1 AND featured_until < ?1 + 3 * 86400000) dv,
            (SELECT COUNT(*) FROM reviews WHERE status = 'pendiente') rv`,
  ).get(Date.now()) as { mod: number; ver: number; pay: number; al: number; we: number; dv: number; rv: number };
  // Para sumar un botón: agregalo con el `group` (sección) que le toque; si el grupo no existe, se crea solo.
  const C = 'Contenido', N = 'Negocios y cobros', A = 'Avisos a usuarios', S = 'SEO y estadísticas', J = 'Ajustes';
  const items = [
    { href: '/admin', label: 'Inicio · tablero' },
    { href: '/admin/publicado', label: 'Todo lo publicado', group: C },
    { href: '/admin/moderacion', label: 'Moderación', count: c.mod + c.ver, group: C },
    { href: '/admin/resenas', label: 'Reseñas', count: c.rv, group: C },
    { href: '/admin/destacados', label: 'Destacados', count: c.dv, group: C },
    { href: '/admin/portada', label: 'Portada y textos', group: C },
    { href: '/admin/contenido', label: 'Contenido (placas y guías)', group: C },
    { href: '/admin/banners', label: 'Banners y publicidad', group: C },
    { href: '/admin/temporadas', label: 'Temporadas', group: C },
    { href: '/admin/moya', label: 'Entrenar a Moya', group: C },
    { href: '/admin/crm', label: 'CRM', group: N },
    { href: '/admin/negocios', label: 'Negocios', group: N },
    { href: '/admin/cobros', label: 'Cobros', count: c.pay, group: N },
    { href: '/admin/cobro-automatico', label: 'Mercado Pago y factura', group: N },
    { href: '/admin/planes', label: 'Planes y precios', group: N },
    { href: '/admin/bonificaciones', label: 'Bonificaciones y canjes', group: N },
    { href: '/admin/indices', label: 'Índices de alquiler', group: N },
    { href: '/admin/alertas', label: 'Alertas y favoritos', count: c.al + c.we, group: A },
    { href: '/admin/push', label: 'Notificaciones push', group: A },
    { href: '/admin/mails', label: 'Mails', group: A },
    { href: '/admin/semanal', label: 'Resumen semanal', group: A },
    { href: '/admin/analitica', label: 'Analítica del sitio', group: S },
    { href: '/admin/google', label: 'Google', group: S },
    { href: '/admin/seo', label: 'SEO', group: S },
    { href: '/admin/regiones', label: 'Países y zonas', group: J },
    { href: '/admin/lugares', label: 'Lugares del mapa', group: J },
    { href: '/admin/actualizar', label: 'Actualizar sitio', group: J },
  ];
  return (
    <>
      <TopBar email={u.email}>{businessOf(u.id) && <a href="/panel">Mi panel de negocio</a>}</TopBar>
      <div className="ap-shell">
        <SideNav label="Super admin" items={items} head={<div className="biz"><div className="av" style={{ background: 'var(--card)' }}>iy</div><div><b>Super admin</b><span>Equipo inmoya</span></div></div>} />
        <div className="ap-main">{children}</div>
      </div>
    </>
  );
}
