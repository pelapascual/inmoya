import 'server-only';
import { db } from './db';
import type { NavItem } from '@/components/app/SideNav';

/** Menú del super admin (columna izquierda). También alimenta los widgets de acceso del tablero. */
export function adminMenu() {
  const c = db().prepare(
    `SELECT (SELECT COUNT(*) FROM listings WHERE status = 'revision') mod,
            (SELECT COUNT(*) FROM businesses WHERE verified = 0 AND cuit IS NOT NULL) ver,
            (SELECT COUNT(*) FROM charges WHERE status = 'informado') pay,
            (SELECT COUNT(*) FROM alert_hits h JOIN alerts a ON a.id = h.alert_id WHERE h.sent_at IS NULL AND a.status = 'activa') al,
            (SELECT COUNT(*) FROM watch_events e JOIN watches w ON w.id = e.watch_id WHERE e.sent_at IS NULL AND w.active = 1) we,
            (SELECT COUNT(*) FROM listings WHERE featured_until > ?1 AND featured_until < ?1 + 3 * 86400000) dv,
            (SELECT COUNT(*) FROM reviews WHERE status = 'pendiente') rv,
            (SELECT COUNT(*) FROM site_reviews WHERE status = 'pendiente') op`,
  ).get(Date.now()) as { mod: number; ver: number; pay: number; al: number; we: number; dv: number; rv: number; op: number };
  // Para sumar un botón: agregalo con el `group` (sección) que le toque; si el grupo no existe, se crea solo.
  // `subs` son las pestañas de adentro de cada página y `keys` palabras con las que alguien lo buscaría:
  // las dos alimentan el buscador del menú, así se encuentra también lo que está "adentro" de cada sección.
  const P = 'Propiedades', N = 'Clientes y plata', W = 'El sitio', A = 'Avisos y mensajes', S = 'Números y Google';
  const sub = (href: string, ...l: [string, string][]) => l.map(([q, label]) => ({ label, href: href + q }));
  const items: NavItem[] = [
    { href: '/admin', label: 'Inicio', icon: '🏠', keys: 'tablero widgets resumen métricas' },
    { href: '/admin/actividad', label: 'Lo que va pasando', icon: '👀', keys: 'actividad novedades en vivo registros avisame consultas whatsapp toques app instalada notificaciones' },
    { href: '/admin/publicado', label: 'Todo lo publicado', icon: '📋', group: P, keys: 'avisos fichas buscar propiedad editar corregir fotos sello marca de agua',
      subs: sub('/admin/publicado?ver=', ['ultimo', 'Lo último cargado'], ['propiedades', 'Propiedades'], ['negocios', 'Negocios y servicios'], ['banners', 'Banners'], ['destacadas', 'Destacadas'], ['refresh', 'Refresh y vencimientos'], ['estadisticas', 'Estadísticas de propiedades'], ['importar', 'Importar a un negocio (link, texto o planilla)']) },
    { href: '/admin/moderacion', label: 'Moderación', icon: '🛡️', count: c.mod + c.ver, group: P, keys: 'revisar aprobar rechazar verificación cuit' },
    { href: '/admin/resenas', label: 'Reseñas', icon: '⭐', count: c.rv, group: P, keys: 'opiniones de propiedades comentarios',
      subs: sub('/admin/resenas?v=', ['pendiente', 'Reseñas para revisar'], ['publicada', 'Reseñas publicadas'], ['oculta', 'Reseñas ocultas']) },
    { href: '/admin/destacados', label: 'Destacados', icon: '🌟', count: c.dv, group: P, keys: 'destacar vencen' },
    { href: '/admin/crm', label: 'CRM', icon: '👥', group: N, keys: 'contactos clientes inquilinos propietarios garantes cumpleaños seguimiento gestión' },
    { href: '/admin/negocios', label: 'Negocios', icon: '🏢', group: N, keys: 'inmobiliarias cuentas entrar como' },
    { href: '/admin/cobros', label: 'Cobros', icon: '💵', count: c.pay, group: N, keys: 'pagos transferencias comprobantes deudas cuotas',
      subs: sub('/admin/cobros?tab=', ['revisar', 'Comprobantes por revisar'], ['deudas', 'Estado de cuenta'], ['todos', 'Todos los cobros'], ['ajustes', 'Alias y precios']) },
    { href: '/admin/cobro-automatico', label: 'Mercado Pago y factura', icon: '💳', group: N, keys: 'mp arca afip certificado suscripciones cobro automático',
      subs: sub('/admin/cobro-automatico?tab=', ['mp', 'Mercado Pago'], ['arca', 'Factura ARCA'], ['facturas', 'Facturas emitidas'], ['guia', 'Guía paso a paso']) },
    { href: '/admin/planes', label: 'Planes y precios', icon: '🏷️', group: N, keys: 'abono lanzamiento descuento' },
    { href: '/admin/bonificaciones', label: 'Bonificaciones y canjes', icon: '🎁', group: N, keys: 'regalo gratis canje' },
    { href: '/admin/indices', label: 'Índices de alquiler', icon: '📈', group: N, keys: 'ipc icl cer casa propia aumentos' },
    { href: '/admin/opiniones', label: 'Opiniones de inmoya', icon: '💬', count: c.op, group: W, keys: 'reseñas del sitio testimonios comentarios moderar',
      subs: sub('/admin/opiniones?v=', ['pendiente', 'Opiniones de inmoya para revisar'], ['publicada', 'Opiniones de inmoya publicadas'], ['oculta', 'Opiniones de inmoya ocultas']) },
    { href: '/admin/portada', label: 'Portada y textos', icon: '🖼️', group: W, keys: 'home inicio del sitio mapa textos filas' },
    { href: '/admin/banners', label: 'Banners y publicidad', icon: '📣', group: W, keys: 'anuncios campañas espacios',
      subs: sub('/admin/banners?tab=', ['campanas', 'Campañas'], ['nuevo', 'Nuevo banner'], ['espacios', 'Espacios y precios'], ['rendimiento', 'Rendimiento de banners']) },
    { href: '/admin/contenido', label: 'Placas y guías', icon: '📝', group: W, keys: 'contenido instagram barrios',
      subs: [{ label: 'Placas para Instagram', href: '/admin/contenido' }, { label: 'Guías de barrios', href: '/admin/contenido?ver=guias' }] },
    { href: '/admin/temporadas', label: 'Temporadas', icon: '🍂', group: W, keys: 'vendimia verano invierno estación' },
    { href: '/admin/regiones', label: 'Países y zonas', icon: '🌎', group: W, keys: 'provincias regiones responsables' },
    { href: '/admin/lugares', label: 'Lugares del mapa', icon: '📍', group: W, keys: 'rubros puntos' },
    { href: '/admin/actualizar', label: 'Actualizar sitio', icon: '🔄', group: W, keys: 'versión deploy subir zip' },
    { href: '/admin/alertas', label: 'Alertas y favoritos', icon: '🔔', count: c.al + c.we, group: A, keys: 'búsquedas guardadas demanda',
      subs: sub('/admin/alertas?tab=', ['avisar', 'Alertas para avisar'], ['demanda', 'Demanda sin cubrir'], ['todas', 'Todas las alertas']) },
    { href: '/admin/push', label: 'Notificaciones push', icon: '📲', group: A, keys: 'notificación celular' },
    { href: '/admin/envios', label: 'Mails a usuarios', icon: '📨', group: A, keys: 'mandar mail masivo newsletter campaña correo a todos inmobiliarias comercios bajas',
      subs: [{ label: 'Nuevo mail a usuarios', href: '/admin/envios?nuevo=1' }, { label: 'Bajas de mails', href: '/admin/envios?ver=bajas' }] },
    { href: '/admin/mails', label: 'Mails automáticos', icon: '✉️', group: A, keys: 'correo email smtp prueba registro' },
    { href: '/admin/semanal', label: 'Resumen semanal', icon: '🗓️', group: A, keys: 'whatsapp lunes' },
    { href: '/admin/moya', label: 'Entrenar a Moya', icon: '🤖', group: A, keys: 'asistente chat preguntas frecuentes ia' },
    { href: '/admin/analitica', label: 'Analítica del sitio', icon: '📊', group: S, keys: 'visitas estadísticas en vivo' },
    { href: '/admin/google', label: 'Google', icon: '🔍', group: S, keys: 'search console búsquedas mapa del sitio' },
    { href: '/admin/seo', label: 'SEO', icon: '🧭', group: S, keys: 'posicionamiento texto de zona' },
  ];
  return items;
}
