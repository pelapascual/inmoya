// Tipos de propiedad y los datos propios de cada uno (hectáreas y riego en fincas, altura en galpones, rubro en locales...).
import type { Tipo } from './types';

export type Group = 'vivienda' | 'terreno' | 'campo' | 'comercial' | 'industrial' | 'otros';
export type TipoDef = { id: Tipo; name: string; short: string; plural: string; group: Group; rooms: boolean };

export const TIPOS: TipoDef[] = [
  { id: 'Casa', name: 'Casa', short: 'Casa', plural: 'casas', group: 'vivienda', rooms: true },
  { id: 'Depto', name: 'Departamento', short: 'Depto', plural: 'departamentos', group: 'vivienda', rooms: true },
  { id: 'PH', name: 'PH', short: 'PH', plural: 'PH', group: 'vivienda', rooms: true },
  { id: 'Quinta', name: 'Casa de fin de semana', short: 'Fin de semana', plural: 'casas de fin de semana', group: 'vivienda', rooms: true },
  { id: 'Terreno', name: 'Terreno o lote', short: 'Terreno', plural: 'terrenos', group: 'terreno', rooms: false },
  { id: 'Finca', name: 'Finca', short: 'Finca', plural: 'fincas', group: 'campo', rooms: false },
  { id: 'Estancia', name: 'Estancia o campo', short: 'Estancia', plural: 'estancias y campos', group: 'campo', rooms: false },
  { id: 'Bodega', name: 'Bodega', short: 'Bodega', plural: 'bodegas', group: 'campo', rooms: false },
  { id: 'Local', name: 'Local comercial', short: 'Local', plural: 'locales', group: 'comercial', rooms: false },
  { id: 'Oficina', name: 'Oficina', short: 'Oficina', plural: 'oficinas', group: 'comercial', rooms: false },
  { id: 'Consultorio', name: 'Consultorio', short: 'Consultorio', plural: 'consultorios', group: 'comercial', rooms: false },
  { id: 'Fondo', name: 'Fondo de comercio', short: 'Fondo de comercio', plural: 'fondos de comercio', group: 'comercial', rooms: false },
  { id: 'Galpon', name: 'Galpón o depósito', short: 'Galpón', plural: 'galpones', group: 'industrial', rooms: false },
  { id: 'Industria', name: 'Fábrica o planta industrial', short: 'Fábrica', plural: 'fábricas', group: 'industrial', rooms: false },
  { id: 'Hangar', name: 'Hangar', short: 'Hangar', plural: 'hangares', group: 'industrial', rooms: false },
  { id: 'Hotel', name: 'Hotel, hostel o cabañas', short: 'Hotel o cabañas', plural: 'hoteles y cabañas', group: 'otros', rooms: false },
  { id: 'Edificio', name: 'Edificio en block', short: 'Edificio', plural: 'edificios', group: 'otros', rooms: false },
  { id: 'Cochera', name: 'Cochera', short: 'Cochera', plural: 'cocheras', group: 'otros', rooms: false },
];
export const TIPO_IDS = TIPOS.map((t) => t.id);
export const tipoDef = (id: string) => TIPOS.find((t) => t.id === id) ?? TIPOS[0];
export const isTipo = (v: unknown): v is Tipo => TIPO_IDS.includes(v as Tipo);
export const GROUPS: { id: Group; name: string }[] = [
  { id: 'vivienda', name: 'Para vivir' }, { id: 'terreno', name: 'Terrenos' }, { id: 'campo', name: 'Fincas y campos' },
  { id: 'comercial', name: 'Comercios y oficinas' }, { id: 'industrial', name: 'Galpones e industria' },
  { id: 'otros', name: 'Hoteles, edificios y cocheras' },
];

/** Datos propios de cada grupo. Se guardan en listings.attrs (JSON). */
export type AttrDef = { k: string; label: string; type: 'num' | 'bool' | 'text' | 'select'; unit?: string; options?: string[]; groups: Group[]; tipos?: Tipo[]; hint?: string };
export const ATTRS: AttrDef[] = [
  { k: 'ha', label: 'Hectáreas', type: 'num', unit: 'ha', groups: ['campo'] },
  { k: 'riego', label: 'Derecho de riego', type: 'select', options: ['Definitivo', 'Eventual', 'Sin derecho'], groups: ['campo', 'terreno'] },
  { k: 'perfo', label: 'Perforación', type: 'bool', groups: ['campo'] },
  { k: 'cultivo', label: 'Cultivos', type: 'text', groups: ['campo'], hint: 'Ej: Malbec y Cabernet, olivos, frutales' },
  { k: 'casa', label: 'Casa principal', type: 'bool', groups: ['campo'] },
  { k: 'bodega', label: 'Bodega o galpón de elaboración', type: 'bool', groups: ['campo'] },
  { k: 'servicios', label: 'Servicios', type: 'text', groups: ['terreno'], hint: 'Ej: agua, luz, gas, cloacas' },
  { k: 'frente', label: 'Frente', type: 'num', unit: 'm', groups: ['terreno', 'comercial'] },
  { k: 'apto', label: 'Apto para', type: 'select', options: ['Vivienda', 'PH / dúplex', 'Loteo', 'Comercial', 'Industrial'], groups: ['terreno'] },
  { k: 'rubro', label: 'Rubro', type: 'text', groups: ['comercial'], hint: 'Ej: gastronomía, indumentaria, farmacia' },
  { k: 'vidriera', label: 'Vidriera a la calle', type: 'bool', groups: ['comercial'] },
  { k: 'factura', label: 'Facturación mensual aproximada', type: 'num', unit: '$', groups: ['comercial'], tipos: ['Fondo'] },
  { k: 'inmueble', label: 'Incluye el inmueble', type: 'bool', groups: ['comercial'], tipos: ['Fondo'] },
  { k: 'altura', label: 'Altura libre', type: 'num', unit: 'm', groups: ['industrial'] },
  { k: 'porton', label: 'Portón para camiones', type: 'bool', groups: ['industrial'] },
  { k: 'trifasica', label: 'Energía trifásica', type: 'bool', groups: ['industrial', 'comercial'] },
  { k: 'oficinas', label: 'Oficinas y baños', type: 'bool', groups: ['industrial'] },
  { k: 'playa', label: 'Playa de maniobras', type: 'bool', groups: ['industrial'] },
  { k: 'unidades', label: 'Habitaciones o unidades', type: 'num', groups: ['otros'], tipos: ['Hotel', 'Edificio'] },
  { k: 'habilitado', label: 'Habilitado y funcionando', type: 'bool', groups: ['otros'], tipos: ['Hotel'] },
  { k: 'cubierta', label: 'Cubierta', type: 'bool', groups: ['otros'], tipos: ['Cochera'] },
  { k: 'pista', label: 'Acceso a pista', type: 'bool', groups: ['industrial'], tipos: ['Hangar'] },
];
export const attrsFor = (tipo: Tipo) => {
  const t = tipoDef(tipo);
  return ATTRS.filter((a) => a.groups.includes(t.group) && (!a.tipos || a.tipos.includes(tipo)));
};
export type Attrs = Record<string, string | number | boolean>;

/** Texto corto con lo principal de cada tipo, para tarjetas y fichas. */
export function attrsLine(tipo: Tipo, a: Attrs = {}) {
  const out: string[] = [];
  for (const d of attrsFor(tipo)) {
    const v = a[d.k];
    if (v == null || v === '' || v === false) continue;
    if (d.type === 'bool') out.push(d.label.toLowerCase());
    else if (d.type === 'num') out.push(d.unit === '$' ? `factura $ ${Number(v).toLocaleString('es-AR')}/mes` : `${Number(v).toLocaleString('es-AR')} ${d.unit ?? ''} ${d.k === 'ha' ? '' : d.label.toLowerCase()}`.replace(/\s+/g, ' ').trim());
    else if (d.k === 'riego') out.push(v === 'Sin derecho' ? 'sin derecho de riego' : `riego ${String(v).toLowerCase()}`);
    else out.push(String(v));
  }
  return out;
}

/** Adivina el tipo desde un texto libre (aviso importado, planilla de CRM). */
export function guessTipo(text: string, fallback: Tipo = 'Casa'): Tipo {
  const t = text.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '');
  if (/fondo de comercio|\bllave\b/.test(t)) return 'Fondo';
  if (/hangar/.test(t)) return 'Hangar';
  if (/\bbodega\b(?! para guardar)/.test(t) && !/con bodega/.test(t)) return 'Bodega';
  if (/\bhotel|hostel|hosteria|cabanas|apart ?hotel|posada/.test(t)) return 'Hotel';
  if (/edificio en block|edificio completo|edificio entero/.test(t)) return 'Edificio';
  if (/\bcochera|garage|garaje|estacionamiento/.test(t) && !/casa|depto|departamento/.test(t)) return 'Cochera';
  if (/consultorio/.test(t)) return 'Consultorio';
  if (/galpon|deposito|\bnave\b|warehouse/.test(t)) return 'Galpon';
  if (/fabrica|industria|planta industrial|factory/.test(t)) return 'Industria';
  if (/\bfinca|vinedo|olivar|\bchacra\b/.test(t)) return 'Finca';
  if (/estancia|\bcampo\b|ranch|farm/.test(t)) return 'Estancia';
  if (/terreno|\blote\b|baldio|\bland\b/.test(t)) return 'Terreno';
  if (/\blocal\b|comercial|\bstore\b|\bshop\b/.test(t)) return 'Local';
  if (/oficina|office/.test(t)) return 'Oficina';
  if (/fin de semana|\bquinta\b|casa de campo/.test(t)) return 'Quinta';
  if (/depto|departamento|dpto|monoamb|apartment|duplex en edificio/.test(t)) return 'Depto';
  if (/\bph\b|duplex|triplex/.test(t)) return 'PH';
  if (/casa|house|chalet/.test(t)) return 'Casa';
  return fallback;
}
