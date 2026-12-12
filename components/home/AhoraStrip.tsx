'use client';
import { useEffect, useState } from 'react';
import type { Ahora } from '@/lib/server/ahora';

// Franja "Ahora en Mendoza" de la portada: clima del momento, pronóstico y dólar.
// Si alguna fuente no responde, esa parte simplemente no se muestra.

// Códigos WMO de Open-Meteo → ícono y texto.
function cielo(code: number, dia = true): [string, string] {
  if (code === 0) return [dia ? '☀️' : '🌙', 'Despejado'];
  if (code === 1) return [dia ? '🌤️' : '🌙', 'Mayormente despejado'];
  if (code === 2) return ['⛅', 'Parcialmente nublado'];
  if (code === 3) return ['☁️', 'Nublado'];
  if (code === 45 || code === 48) return ['🌫️', 'Niebla'];
  if (code >= 51 && code <= 57) return ['🌦️', 'Llovizna'];
  if ((code >= 61 && code <= 67) || (code >= 80 && code <= 82)) return ['🌧️', 'Lluvia'];
  if ((code >= 71 && code <= 77) || code === 85 || code === 86) return ['🌨️', 'Nieve'];
  if (code >= 95) return ['⛈️', 'Tormenta'];
  return ['🌡️', 'Clima'];
}

const DIAS = ['Dom', 'Lun', 'Mar', 'Mié', 'Jue', 'Vie', 'Sáb'];
function nombreDia(fecha: string, i: number) {
  if (i === 0) return 'Hoy';
  if (i === 1) return 'Mañana';
  const d = new Date(`${fecha}T12:00:00`);
  return Number.isNaN(d.getTime()) ? fecha : DIAS[d.getDay()];
}

const grados = (n: number) => `${Math.round(n)}°`;
const pesos = (n: number | null) => (n == null ? '–' : `$ ${Math.round(n).toLocaleString('es-AR')}`);
const NOMBRE: Record<string, string> = { blue: 'Blue', oficial: 'Oficial', tarjeta: 'Tarjeta', bolsa: 'MEP' };

export function AhoraStrip() {
  const [a, setA] = useState<Ahora | null>(null);
  const [error, setError] = useState(false);

  useEffect(() => {
    let vivo = true;
    const cargar = () =>
      fetch('/api/ahora')
        .then((r) => (r.ok ? r.json() : Promise.reject()))
        .then((x: Ahora) => vivo && setA(x))
        .catch(() => vivo && setError(true));
    cargar();
    // Se actualiza solo cada 10 minutos mientras la pestaña esté a la vista.
    const t = setInterval(() => document.visibilityState === 'visible' && cargar(), 10 * 60_000);
    return () => {
      vivo = false;
      clearInterval(t);
    };
  }, []);

  if (error && !a) return null;
  if (!a) {
    return (
      <div className="ahora" aria-hidden="true">
        <span className="ahora-chip ahora-sk" style={{ width: 190 }} />
        <span className="ahora-chip ahora-sk" style={{ width: 230 }} />
      </div>
    );
  }
  const { clima, dolar } = a;
  if (!clima && !dolar?.length) return null;

  const hoy = clima?.dias[0];
  const [ico, txt] = clima ? cielo(clima.code, clima.dia) : ['', ''];
  const principales = (dolar ?? []).filter((d) => d.casa === 'blue' || d.casa === 'oficial');
  const act = dolar?.[0]?.fecha ? new Date(dolar[0].fecha) : null;

  return (
    <div className="ahora" role="group" aria-label={`Ahora en ${a.ciudad}`}>
      {clima && (
        <span className="ahora-chip ahora-clima" title={[clima.sensacion != null && `Sensación térmica ${grados(clima.sensacion)}`, clima.humedad != null && `Humedad ${clima.humedad}%`, clima.viento != null && `Viento ${Math.round(clima.viento)} km/h`].filter(Boolean).join(' · ')}>
          <span className="ahora-ico" aria-hidden="true">{ico}</span>
          <b>{a.ciudad}</b>
          <span className="ahora-temp">{grados(clima.temp)}</span>
          <span className="ahora-sub">{txt}{hoy ? ` · ${grados(hoy.max)} / ${grados(hoy.min)}` : ''}</span>
        </span>
      )}
      {clima && clima.dias.length > 1 && (
        <span className="ahora-chip ahora-pron" aria-label="Pronóstico">
          {clima.dias.slice(1, 4).map((d, i) => {
            const [di, dt] = cielo(d.code);
            return (
              <span key={d.fecha} className="ahora-dia" title={`${dt}${d.lluvia != null && d.lluvia >= 20 ? ` · ${d.lluvia}% de lluvia` : ''}`}>
                <span className="ahora-sub">{nombreDia(d.fecha, i + 1)}</span>
                <span aria-hidden="true">{di}</span>
                <span className="sr-only">{dt},</span>
                {grados(d.max)}<span className="ahora-sub">/{grados(d.min)}</span>
              </span>
            );
          })}
        </span>
      )}
      {principales.length > 0 && (
        <span className="ahora-chip ahora-usd" title={act && !Number.isNaN(act.getTime()) ? `Venta. Actualizado ${act.toLocaleString('es-AR', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })}` : 'Valor de venta'}>
          <span className="ahora-usd-tag" aria-hidden="true">US$</span>
          <span className="sr-only">Dólar:</span>
          {principales.map((d) => (
            <span key={d.casa} className="ahora-dia">
              <span className="ahora-sub">{NOMBRE[d.casa] ?? d.nombre}</span>
              <b>{pesos(d.venta)}</b>
            </span>
          ))}
        </span>
      )}
    </div>
  );
}
