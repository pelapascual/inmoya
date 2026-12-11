// Planes (precios tentativos, ARS por mes + IVA). El super admin los puede cambiar desde su panel.
export interface Plan {
  id: 'inicial' | 'pro' | 'red' | 'servicios' | 'particular';
  name: string;
  price: number;
  limit: number | null; // propiedades activas; null = ilimitadas
  featured: number; // destacados incluidos por mes
  users: number | null;
  blurb: string;
  features: string[];
}

export const DEFAULT_PLANS: Plan[] = [
  { id: 'inicial', name: 'Inicial', price: 0, limit: 30, featured: 0, users: 1, blurb: 'Para arrancar o corredores chicos', features: ['Hasta 30 propiedades activas', 'Ficha del negocio', 'Consultas por WhatsApp', 'Estadísticas básicas'] },
  { id: 'pro', name: 'Pro', price: 89000, limit: null, featured: 5, users: 5, blurb: 'Inmobiliaria mediana', features: ['Propiedades ilimitadas', '5 destacados por mes', 'Importación automática (feed XML o planilla)', 'Estadísticas por aviso'] },
  { id: 'red', name: 'Red', price: 219000, limit: null, featured: 20, users: null, blurb: 'Varias sucursales y desarrolladoras', features: ['Todo lo de Pro', '20 destacados por mes', 'Usuarios ilimitados', 'Reportes de mercado por barrio'] },
  { id: 'particular', name: 'Particular', price: 0, limit: 0, featured: 0, users: 1, blurb: 'Dueños directos: pagás solo por aviso', features: ['Aviso por 30 días', 'Fotos, video y contacto directo', 'Renovás cuando quieras'] },
  { id: 'servicios', name: 'Servicios', price: 29000, limit: 0, featured: 1, users: 2, blurb: 'Mudanzas, escribanías, arquitectos, mantenimiento', features: ['Ficha con catálogo de servicios', 'Aparece junto a propiedades de tus zonas', '1 destacado por mes'] },
];

export const KINDS = [
  { id: 'inmobiliaria', label: 'Inmobiliaria o corredor', hint: 'Vendo o alquilo propiedades' },
  { id: 'comercio', label: 'Comercio', hint: 'Muebles, materiales, deco, electro' },
  { id: 'servicios', label: 'Prestador de servicios', hint: 'Mudanzas, escribanía, arquitectura, mantenimiento' },
  { id: 'particular', label: 'Dueño directo', hint: 'Vendo o alquilo lo mío, pago solo por aviso' },
] as const;

export const kindLabel = (k: string) => KINDS.find((x) => x.id === k)?.label ?? k;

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
