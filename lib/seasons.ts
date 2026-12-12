// Temporadas: "vestir" el sitio por fechas (Navidad, Vendimia, verano…). La paleta base no cambia: se suman decoraciones.

export type DecoKey = 'franja' | 'guirnalda' | 'nieve' | 'gorro' | 'sellos';
export type Season = {
  id: string; name: string; emoji: string;
  /** Fechas MM-DD (inclusive). Si fin < inicio, cruza el año. */
  from: string; to: string;
  bar: string; link: string; cta: string;
  accent: string; accent2: string;
  decos: DecoKey[];
};

export const SEASONS: Season[] = [
  { id: 'navidad', name: 'Navidad y Año Nuevo', emoji: '🎄', from: '12-01', to: '01-06', bar: '¡Felices fiestas! Este año, regalate la casa que buscás.', link: '/buscar', cta: 'Ver propiedades', accent: '#d64545', accent2: '#2f9e5b', decos: ['franja', 'guirnalda', 'nieve', 'gorro', 'sellos'] },
  { id: 'verano', name: 'Verano', emoji: '☀️', from: '01-07', to: '02-20', bar: 'Verano en Mendoza: casas con pileta y temporarios para escaparte.', link: '/buscar?q=pileta', cta: 'Ver con pileta', accent: '#f59e0b', accent2: '#38bdf8', decos: ['franja', 'sellos'] },
  { id: 'vendimia', name: 'Vendimia', emoji: '🍇', from: '02-21', to: '03-15', bar: '¡Feliz Vendimia! Casas entre viñedos y fincas en Luján y Maipú.', link: '/buscar?zonas=lujan,maipu', cta: 'Ver fincas', accent: '#7c3aed', accent2: '#84cc16', decos: ['franja', 'guirnalda', 'sellos'] },
  { id: 'invierno', name: 'Invierno', emoji: '❄️', from: '06-20', to: '08-31', bar: 'Invierno: casas con estufa a leña y cerca de la montaña.', link: '/buscar', cta: 'Ver propiedades', accent: '#60a5fa', accent2: '#e2e8f0', decos: ['franja', 'nieve'] },
  { id: 'hotsale', name: 'Hot Sale', emoji: '🔥', from: '05-11', to: '05-13', bar: 'Hot Sale inmoya: propiedades que bajaron de precio.', link: '/buscar?orden=baja', cta: 'Ver ofertas', accent: '#ef4444', accent2: '#f97316', decos: ['franja', 'sellos'] },
];

export const DECOS: [DecoKey, string, string][] = [
  ['franja', 'Franja arriba', 'Un mensaje con link arriba de todo el sitio.'],
  ['guirnalda', 'Guirnalda de luces', 'Lucecitas que titilan debajo del menú.'],
  ['nieve', 'Nieve suave', 'Copitos que caen despacio (se apaga si el celu pide menos movimiento).'],
  ['gorro', 'Accesorio en Moya', 'Gorrito de Papá Noel en el botón de Moya.'],
  ['sellos', 'Sello en las fotos', 'Un sellito de la temporada en las tarjetas de propiedades.'],
];

export type SeasonConfig = { mode: 'auto' | 'manual' | 'off'; active: string | null; edits: Record<string, Partial<Pick<Season, 'bar' | 'link' | 'cta' | 'decos'>>> };
export const SEASON_DEFAULT: SeasonConfig = { mode: 'auto', active: null, edits: {} };

const inRange = (md: string, from: string, to: string) => (from <= to ? md >= from && md <= to : md >= from || md <= to);

/** La temporada que corresponde hoy según la configuración (con lo editado en el admin aplicado). */
export function currentSeason(cfg: SeasonConfig, today = new Date()): Season | null {
  let s: Season | undefined;
  if (cfg.mode === 'off') return null;
  if (cfg.mode === 'manual') s = SEASONS.find((x) => x.id === cfg.active);
  else {
    const md = `${String(today.getMonth() + 1).padStart(2, '0')}-${String(today.getDate()).padStart(2, '0')}`;
    s = SEASONS.find((x) => inRange(md, x.from, x.to));
  }
  return s ? { ...s, ...cfg.edits[s.id] } : null;
}
