import 'server-only';

// "Ahora en Mendoza": clima, pronóstico y cotización del dólar para la portada.
// Se piden desde el server (así el visitante no le pega a APIs de terceros) y se guardan
// unos minutos en memoria. Si una fuente falla, se sigue mostrando el último dato bueno.

const CITY = { name: 'Mendoza', lat: -32.8895, lon: -68.8458, tz: 'America/Argentina/Mendoza' };
const WEATHER_TTL = 15 * 60_000;
const DOLAR_TTL = 5 * 60_000;
const STALE_MAX = 6 * 60 * 60_000; // más viejo que esto ya no se muestra

export interface Dia {
  fecha: string; // AAAA-MM-DD
  code: number;
  max: number;
  min: number;
  lluvia: number | null; // probabilidad máxima de lluvia (%)
}
export interface Clima {
  temp: number;
  sensacion: number | null;
  humedad: number | null;
  viento: number | null;
  code: number;
  dia: boolean;
  dias: Dia[];
}
export interface Cotizacion {
  casa: string;
  nombre: string;
  compra: number | null;
  venta: number | null;
  fecha: string;
}
export interface Ahora {
  ciudad: string;
  clima: Clima | null;
  dolar: Cotizacion[] | null;
}

type Slot<T> = { okAt: number; nextAt: number; data: T | null; pending?: Promise<void> };
const weather: Slot<Clima> = { okAt: 0, nextAt: 0, data: null };
const dolar: Slot<Cotizacion[]> = { okAt: 0, nextAt: 0, data: null };

async function getJson(url: string): Promise<unknown> {
  const res = await fetch(url, {
    signal: AbortSignal.timeout(6000),
    headers: { accept: 'application/json', 'user-agent': 'inmoya/1.0 (+https://inmoya.com.ar)' },
    cache: 'no-store',
  });
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  return res.json();
}

const num = (v: unknown) => (typeof v === 'number' && Number.isFinite(v) ? v : null);

async function loadWeather(): Promise<Clima> {
  const q = new URLSearchParams({
    latitude: String(CITY.lat),
    longitude: String(CITY.lon),
    current: 'temperature_2m,apparent_temperature,relative_humidity_2m,wind_speed_10m,weather_code,is_day',
    daily: 'weather_code,temperature_2m_max,temperature_2m_min,precipitation_probability_max',
    timezone: CITY.tz,
    forecast_days: '4',
  });
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const j = (await getJson(`https://api.open-meteo.com/v1/forecast?${q}`)) as any;
  const c = j?.current;
  const d = j?.daily;
  const temp = num(c?.temperature_2m);
  if (temp == null || !Array.isArray(d?.time)) throw new Error('clima incompleto');
  const dias: Dia[] = d.time.map((fecha: string, i: number) => ({
    fecha,
    code: num(d.weather_code?.[i]) ?? 0,
    max: num(d.temperature_2m_max?.[i]) ?? NaN,
    min: num(d.temperature_2m_min?.[i]) ?? NaN,
    lluvia: num(d.precipitation_probability_max?.[i]),
  })).filter((x: Dia) => Number.isFinite(x.max) && Number.isFinite(x.min));
  return {
    temp,
    sensacion: num(c.apparent_temperature),
    humedad: num(c.relative_humidity_2m),
    viento: num(c.wind_speed_10m),
    code: num(c.weather_code) ?? 0,
    dia: c.is_day !== 0,
    dias,
  };
}

const CASAS = ['blue', 'oficial', 'tarjeta', 'bolsa'];
async function loadDolar(): Promise<Cotizacion[]> {
  const j = await getJson('https://dolarapi.com/v1/dolares');
  if (!Array.isArray(j)) throw new Error('dólar incompleto');
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const xs = (j as any[])
    .filter((x) => CASAS.includes(x?.casa) && num(x?.venta) != null)
    .map((x) => ({ casa: String(x.casa), nombre: String(x.nombre ?? x.casa), compra: num(x.compra), venta: num(x.venta), fecha: String(x.fechaActualizacion ?? '') }))
    .sort((a, b) => CASAS.indexOf(a.casa) - CASAS.indexOf(b.casa));
  if (!xs.length) throw new Error('dólar vacío');
  return xs;
}

async function fresh<T>(slot: Slot<T>, ttl: number, load: () => Promise<T>): Promise<T | null> {
  if (Date.now() >= slot.nextAt) {
    slot.pending ??= load()
      .then((d) => {
        slot.data = d;
        slot.okAt = Date.now();
        slot.nextAt = slot.okAt + ttl;
      })
      // Si falla, se reintenta en un minuto sin perder el último dato bueno.
      .catch(() => {
        slot.nextAt = Date.now() + 60_000;
      })
      .finally(() => {
        slot.pending = undefined;
      });
    // Si ya hay un dato (aunque sea viejo) no hacemos esperar al visitante.
    if (!slot.data) await slot.pending;
  }
  return slot.data && Date.now() - slot.okAt < STALE_MAX ? slot.data : null;
}

export async function getAhora(): Promise<Ahora> {
  const [clima, cot] = await Promise.all([fresh(weather, WEATHER_TTL, loadWeather), fresh(dolar, DOLAR_TTL, loadDolar)]);
  return { ciudad: CITY.name, clima, dolar: cot };
}

/**
 * Dólar del día para convertir precios en el buscador: el blue (venta), que es el que se usa
 * en la calle para operaciones inmobiliarias. Si la cotización no llega rápido, devuelve null
 * y el buscador sigue con el dólar de referencia fijo: nunca se hace esperar al visitante.
 */
export async function dolarDelDia(espera = 800): Promise<{ valor: number; fecha: string } | null> {
  const cot = await Promise.race([
    fresh(dolar, DOLAR_TTL, loadDolar),
    new Promise<null>((r) => setTimeout(() => r(null), espera)),
  ]).catch(() => null);
  const blue = cot?.find((c) => c.casa === 'blue');
  return blue?.venta ? { valor: blue.venta, fecha: blue.fecha } : null;
}
