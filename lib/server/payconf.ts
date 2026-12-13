import 'server-only';
import { getSetting, setSetting } from './db';

// Configuración de cobro automático. Las credenciales se cargan desde Super admin → Cobro automático
// y quedan en la base del servidor (nunca en el repositorio). Si existe la variable de entorno, gana la variable.

export type MpConf = { token: string; secret: string; subs_on: boolean; pause_on: boolean; grace_days: number; test: boolean };
export const mpConf = (): MpConf => ({ token: '', secret: '', subs_on: false, pause_on: false, grace_days: 5, test: false, ...getSetting<Partial<MpConf>>('mp_conf', {}) });
export const mpToken = () => process.env.MP_ACCESS_TOKEN || mpConf().token;
export const mpSecret = () => process.env.MP_WEBHOOK_SECRET || mpConf().secret;
export const saveMpConf = (c: MpConf) => setSetting('mp_conf', c);

export type ArcaConf = {
  on: boolean; prod: boolean; cuit: string; razon: string; domicilio: string; inicio: string; iibb: string;
  pv: number; cond: 'monotributo' | 'ri'; key: string; csr: string; crt: string; alias: string;
};
export const arcaConf = (): ArcaConf => ({
  on: false, prod: true, cuit: '', razon: '', domicilio: '', inicio: '', iibb: '', pv: 0, cond: 'monotributo', key: '', csr: '', crt: '', alias: 'inmoya',
  ...getSetting<Partial<ArcaConf>>('arca', {}),
});
export const saveArcaConf = (c: ArcaConf) => setSetting('arca', c);
/** Lo que se puede mostrar en pantalla (sin la clave privada). */
export const mask = (s: string) => (s ? `••••${s.slice(-4)}` : '');

/** "+ IVA" en los precios: solo si inmoya factura como responsable inscripto (Factura A/B). Monotributo no discrimina IVA. */
export const ivaLabel = () => (arcaConf().cond === 'ri' ? ' + IVA' : '');
