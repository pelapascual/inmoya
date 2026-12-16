// Ejemplos fuera de Mendoza (Gran Córdoba y Bariloche) para mostrar el multi-región. Datos inventados, salen con guarda DEMO.
import type { RawProp, Tipo, ZoneId, Op } from './types';

const base = { exp: 0, amb: 3, dorms: 2, baths: 1, cochera: 0, patio: false, pileta: false, parrilla: false, pets: false, credito: false, amob: false, aire: false, calef: 'Gas natural', antig: 10, orient: 'Norte', piso: 0, priv: false, drop: 0 };
type X = { id: number; op: Op; tipo: Tipo; zona: ZoneId; barrio: string; calle: string; price: number; m2: number; m2t: number; inmos: string[]; days: number } & Partial<RawProp>;
const mk = (x: X): RawProp => ({ ...base, ...x });

export const OTRAS_PROPS: RawProp[] = [
  // Gran Córdoba
  mk({ id: 301, op: 'venta', tipo: 'Depto', zona: 'nvacba', barrio: 'Nueva Córdoba', calle: 'Bv. Illia 400', price: 89000, exp: 65000, m2: 58, m2t: 58, amb: 3, dorms: 2, piso: 7, inmos: ['Serrana Propiedades'], days: 2, credito: true, aire: true }),
  mk({ id: 302, op: 'alquiler', tipo: 'Depto', zona: 'nvacba', barrio: 'Güemes', calle: 'Belgrano 900', price: 520000, exp: 55000, m2: 42, m2t: 42, amb: 2, dorms: 1, piso: 3, inmos: ['Serrana Propiedades'], days: 1, pets: true }),
  mk({ id: 303, op: 'venta', tipo: 'Casa', zona: 'cerro', barrio: 'Cerro de las Rosas', calle: 'Av. Rafael Núñez 4600', price: 265000, m2: 210, m2t: 480, amb: 6, dorms: 4, baths: 3, cochera: 2, patio: true, pileta: true, parrilla: true, inmos: ['Cerro Inmobiliaria'], days: 4 }),
  mk({ id: 304, op: 'alquiler', tipo: 'Casa', zona: 'cerro', barrio: 'Villa Belgrano', calle: 'Gauss 5200', price: 1300000, m2: 160, m2t: 400, amb: 5, dorms: 3, baths: 2, cochera: 1, patio: true, parrilla: true, inmos: ['Cerro Inmobiliaria'], days: 6, pets: true }),
  // Bariloche
  mk({ id: 311, op: 'temporario', tipo: 'Casa', zona: 'llao', barrio: 'Llao Llao', calle: 'Av. Bustillo km 24', price: 210000, m2: 180, m2t: 1500, amb: 6, dorms: 4, baths: 3, cochera: 2, patio: true, parrilla: true, amob: true, calef: 'Hogar a leña', inmos: ['Patagonia Escapadas'], days: 1, attrs: { t_limp: 45000, t_min: 3, t_hues: 8, t_busy: '2026-12-26/2027-01-05,2027-07-10/2027-07-24' } }),
  mk({ id: 312, op: 'temporario', tipo: 'Depto', zona: 'brc', barrio: 'Centro', calle: 'Mitre 600', price: 85000, m2: 55, m2t: 55, amb: 2, dorms: 1, piso: 4, amob: true, calef: 'Calefactor', inmos: ['Patagonia Escapadas'], days: 3, attrs: { t_limp: 18000, t_min: 2, t_hues: 3, t_busy: '2027-01-10/2027-01-18' } }),
  mk({ id: 313, op: 'venta', tipo: 'Casa', zona: 'brc', barrio: 'Melipal', calle: 'Av. Bustillo km 3', price: 340000, m2: 190, m2t: 900, amb: 5, dorms: 3, baths: 2, cochera: 2, patio: true, parrilla: true, calef: 'Losa radiante', inmos: ['Lago Propiedades'], days: 5 }),
];
