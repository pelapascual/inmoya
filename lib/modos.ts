// Una sola app con tres modos. Quien no tiene negocio ve solo Buscar; los negocios pasan de uno a otro cuando quieren.
// - Buscar: el sitio de siempre (propiedades, alquileres, temporarios, servicios).
// - Publicar: el panel del negocio (avisos, consultas, estadísticas).
// - Gestión: la administración de alquileres.
import { publishesProps } from './plans';

export type Modo = 'buscar' | 'publicar' | 'gestion';

export const MODO_COOKIE = 'iy_modo';

export const MODOS: Record<Modo, { label: string; sub: string; href: string }> = {
  buscar: { label: 'Buscar', sub: 'Propiedades, alquileres y servicios', href: '/' },
  publicar: { label: 'Publicar', sub: 'Tus avisos, consultas y estadísticas', href: '/panel' },
  gestion: { label: 'Gestión', sub: 'Inquilinos, contratos y cobros', href: '/gestion' },
};

/** Los modos que ve cada cuenta según el tipo de negocio (null = no tiene negocio). */
export function modosFor(kind: string | null | undefined): Modo[] {
  if (!kind) return ['buscar'];
  if (kind === 'gestion') return ['buscar', 'gestion'];
  if (publishesProps(kind)) return ['buscar', 'publicar', 'gestion'];
  return ['buscar', 'publicar'];
}

export const isModo = (s: unknown): s is Modo => s === 'buscar' || s === 'publicar' || s === 'gestion';
