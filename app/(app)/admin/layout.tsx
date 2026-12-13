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
  const items = [
    { href: '/admin', label: 'Métricas' },
    { href: '/admin/analitica', label: 'Analítica del sitio' },
    { href: '/admin/google', label: 'Google' },
    { href: '/admin/publicado', label: 'Todo lo publicado' },
    { href: '/admin/moderacion', label: 'Moderación', count: c.mod + c.ver },
    { href: '/admin/resenas', label: 'Reseñas', count: c.rv },
    { href: '/admin/crm', label: 'CRM' },
    { href: '/admin/negocios', label: 'Negocios' },
    { href: '/admin/cobros', label: 'Cobros', count: c.pay },
    { href: '/admin/cobro-automatico', label: 'Mercado Pago y factura' },
    { href: '/admin/alertas', label: 'Alertas y favoritos', count: c.al + c.we },
    { href: '/admin/destacados', label: 'Destacados', count: c.dv },
    { href: '/admin/portada', label: 'Portada y textos' },
    { href: '/admin/contenido', label: 'Contenido (placas y guías)' },
    { href: '/admin/moya', label: 'Entrenar a Moya' },
    { href: '/admin/semanal', label: 'Resumen semanal' },
    { href: '/admin/banners', label: 'Banners y publicidad' },
    { href: '/admin/temporadas', label: 'Temporadas' },
    { href: '/admin/push', label: 'Notificaciones push' },
    { href: '/admin/seo', label: 'SEO' },
    { href: '/admin/regiones', label: 'Países y zonas' },
    { href: '/admin/lugares', label: 'Lugares del mapa' },
    { href: '/admin/planes', label: 'Planes y precios' },
    { href: '/admin/indices', label: 'Índices de alquiler' },
    { href: '/admin/mails', label: 'Mails' },
    { href: '/admin/actualizar', label: 'Actualizar sitio' },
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
