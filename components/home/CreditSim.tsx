'use client';
import { useState } from 'react';
import { Seg } from '../Seg';

export function CreditSim() {
  const [price, setPrice] = useState(120000);
  const [down, setDown] = useState(30);
  const [years, setYears] = useState<'10' | '20' | '30'>('20');
  const loan = price * (1 - down / 100);
  const r = 0.05 / 12;
  const n = Number(years) * 12;
  const quota = (loan * r) / (1 - Math.pow(1 + r, -n));
  const f = (v: number) => 'USD ' + Math.round(v).toLocaleString('es-AR');
  return (
    <div id="simulador" style={{ scrollMarginTop: 110, background: 'var(--ink)', color: '#fff', borderRadius: 22, padding: 24, display: 'flex', flexDirection: 'column', gap: 14 }}>
      <span className="eyebrow" style={{ color: 'var(--mint)' }}>Simulador de crédito</span>
      <strong className="display" style={{ fontSize: 24 }}>¿Cuánto pagarías por mes?</strong>
      <label htmlFor="sp" style={{ fontSize: 13, color: 'var(--soft)', display: 'flex', justifyContent: 'space-between' }}>
        <span>Precio de la propiedad</span>
        <strong style={{ color: '#fff' }}>{f(price)}</strong>
      </label>
      <input id="sp" type="range" min={40000} max={300000} step={5000} value={price} onChange={(e) => setPrice(Number(e.target.value))} />
      <label htmlFor="sd" style={{ fontSize: 13, color: 'var(--soft)', display: 'flex', justifyContent: 'space-between' }}>
        <span>Ahorro inicial</span>
        <strong style={{ color: '#fff' }}>{down} % · {f((price * down) / 100)}</strong>
      </label>
      <input id="sd" type="range" min={10} max={60} step={5} value={down} onChange={(e) => setDown(Number(e.target.value))} />
      <Seg dark label="Plazo" options={[['10', '10 años'], ['20', '20 años'], ['30', '30 años']]} value={years} onChange={setYears} />
      <div style={{ background: 'var(--ink-2)', borderRadius: 16, padding: 16 }}>
        <span style={{ fontSize: 13, color: 'var(--soft)' }}>Cuota estimada</span>
        <div className="display" style={{ fontSize: 36, fontWeight: 700, color: 'var(--mint)', fontVariantNumeric: 'tabular-nums' }}>{f(quota)}</div>
        <span style={{ fontSize: 12, color: 'var(--soft)' }}>
          Préstamo de {f(loan)} a {years} años. Tasa supuesta del 5 % anual, solo de referencia.
        </span>
      </div>
      <a href="#" className="btn btn-mint" data-track="sim_bancos">Ver bancos y requisitos</a>
    </div>
  );
}
