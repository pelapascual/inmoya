// Planes (precios tentativos, ARS por mes + IVA). El super admin los puede cambiar desde su panel.
export interface Plan {
  id: 'inicial' | 'basico' | 'pro' | 'full' | 'inmo' | 'servicios' | 'particular';
  name: string;
  price: number;
  limit: number | null; // propiedades activas; null = ilimitadas
  featured: number; // destacados incluidos por mes
  refresh?: number; // "subir al principio" incluidos por mes (si falta, se usa el default del plan)
  users: number | null;
  blurb: string;
  features: string[];
}

// Precios aprobados por Pela (12 dic 2026), ARS por mes + IVA. Se editan desde Super admin → Planes y precios.
export const DEFAULT_PLANS: Plan[] = [
  { id: 'inicial', name: 'Sin plan', price: 0, limit: 0, featured: 0, refresh: 0, users: 1, blurb: 'Pagás solo por aviso, $3.000 por 30 días', features: ['Aviso por 30 días', 'Ficha del negocio', 'Consultas por WhatsApp'] },
  { id: 'basico', name: 'Básico', price: 25000, limit: 10, featured: 0, refresh: 10, users: 1, blurb: 'Corredores y inmobiliarias chicas', features: ['Hasta 10 avisos activos', 'Ficha del negocio', 'Consultas por WhatsApp', 'Estadísticas básicas'] },
  { id: 'pro', name: 'Pro', price: 60000, limit: 30, featured: 3, refresh: 30, users: 3, blurb: 'Inmobiliaria mediana', features: ['Hasta 30 avisos activos', '3 destacados por mes', 'Importación automática', 'Estadísticas por aviso'] },
  { id: 'full', name: 'Full', price: 90000, limit: 100, featured: 10, refresh: 60, users: 5, blurb: 'Inmobiliarias grandes', features: ['Hasta 100 avisos activos', '10 destacados por mes', 'Estadísticas completas', 'Importación automática'] },
  { id: 'inmo', name: 'Inmo', price: 120000, limit: null, featured: 10, refresh: 120, users: null, blurb: 'Sin límites, con sucursales y CRM', features: ['Avisos ilimitados', 'Sucursales y usuarios ilimitados', 'CRM de clientes', 'Estadísticas completas'] },
  { id: 'particular', name: 'Particular', price: 0, limit: 0, featured: 0, refresh: 0, users: 1, blurb: 'Dueños directos: pagás solo por aviso', features: ['Aviso por 30 días', 'Fotos, video y contacto directo', 'Renovás cuando quieras'] },
  { id: 'servicios', name: 'Servicios', price: 29000, limit: 0, featured: 1, refresh: 0, users: 2, blurb: 'Mudanzas, escribanías, arquitectos, mantenimiento', features: ['Ficha con catálogo de servicios', 'Aparece junto a propiedades de tus zonas', '1 destacado por mes'] },
];

/** Refresh incluidos por mes en un plan (los planes guardados antes de existir el refresh no lo traen). */
export const planRefresh = (p: Plan) => p.refresh ?? DEFAULT_PLANS.find((d) => d.id === p.id)?.refresh ?? 0;

export const PLAN_IDS = DEFAULT_PLANS.map((p) => p.id);

export const KINDS = [
  { id: 'inmobiliaria', label: 'Inmobiliaria o corredor', hint: 'Vendo o alquilo propiedades' },
  { id: 'comercio', label: 'Comercio', hint: 'Muebles, materiales, deco, electro' },
  { id: 'servicios', label: 'Prestador de servicios', hint: 'Mudanzas, escribanía, arquitectura, mantenimiento' },
  { id: 'particular', label: 'Dueño directo', hint: 'Vendo o alquilo lo mío, pago solo por aviso' },
] as const;

export const kindLabel = (k: string) => KINDS.find((x) => x.id === k)?.label ?? (k === 'gestion' ? 'Administración de alquileres (inmoya Gestión)' : k);

export const STATUS_LABEL: Record<string, string> = {
  borrador: 'Borrador',
  revision: 'En revisión',
  activa: 'Activa',
  pausada: 'Pausada',
  reservada: 'Reservada',
  vendida: 'Vendida o alquilada',
  rechazada: 'Rechazada',
  vencida: 'Vencida',
};

/** Tipos de negocio que publican propiedades. */
export const publishesProps = (kind: string) => kind === 'inmobiliaria' || kind === 'particular';
