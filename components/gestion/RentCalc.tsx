import { CALC_EVERY, CALC_INDICES, calc, calcAll, type CalcInput } from '@/lib/server/calc';
import { everyLabel, fmtDate, fmtPeriod, money, today } from '@/lib/gestion';
import { isMonthly } from '@/lib/indices';

const asOfLabel = (kind: string, d: string) => (isMonthly(kind) ? `con el dato de ${fmtPeriod(d.slice(0, 7)).toLowerCase()}` : `al ${fmtDate(d)}`);

/** Calculadora de alquiler: el formulario (GET) y el resultado. La usan la página pública y Gestión. */
export function RentCalc({ action, input, raw }: { action: string; input: CalcInput | null; raw: Record<string, string | undefined> }) {
  const max = today().slice(0, 7);
  const r = input ? calc(input) : null;
  const all = input ? calcAll(input) : [];
  const label = (k: string) => CALC_INDICES.find((x) => x.id === k)?.label ?? k;
  return (
    <div className="rcalc">
      <form action={action} method="get" className="card rcalc-form">
        <label className="fld"><span>¿Cuánto pagabas?</span><input className="inp" name="monto" inputMode="numeric" defaultValue={raw.monto ?? ''} placeholder="Ej.: 500.000" required /></label>
        <label className="fld"><span>¿Desde qué mes?</span><input className="inp" type="month" name="desde" defaultValue={raw.desde ?? ''} max={max} min="2018-01" required /></label>
        <label className="fld"><span>Índice del contrato</span><select className="inp" name="indice" defaultValue={input?.kind ?? raw.indice ?? 'ipc'}>{CALC_INDICES.map((k) => <option key={k.id} value={k.id}>{k.label}</option>)}</select></label>
        <label className="fld"><span>¿Cada cuánto aumenta?</span><select className="inp" name="cada" defaultValue={String(input?.every ?? raw.cada ?? '')}><option value="">Calcular hasta hoy</option>{CALC_EVERY.map((n) => <option key={n} value={n}>{everyLabel(n)}</option>)}</select></label>
        <div><button className="btn btn-primary">Calcular</button></div>
      </form>

      {raw.monto !== undefined && !input && <div className="err" role="alert">Poné el monto y un mes que ya haya pasado.</div>}
      {input && !r && <div className="err" role="alert">Todavía no tenemos datos de {label(input.kind)} para {fmtPeriod(input.from).toLowerCase()}. Probá con otro mes u otro índice.</div>}

      {input && r && (
        <section className="card rcalc-res" aria-live="polite">
          {r.current ? (
            <>
              <p className="small muted" style={{ margin: 0 }}>{money(input.amount)} en {fmtPeriod(input.from).toLowerCase()}, por {label(r.kind)}, {everyLabel(input.every).toLowerCase()}:</p>
              <div className="rcalc-big"><span>Hoy pagás</span><b>{money(r.current.amount)}</b><span>{r.current.pct ? `+${r.current.pct.toLocaleString('es-AR')}% desde ${fmtDate(r.current.since)}` : 'Todavía no tocó el primer aumento'}</span></div>
              {r.next && <p style={{ margin: 0 }}>Próximo aumento: <b>{fmtDate(r.next)}</b>. Con los datos de hoy quedaría en alrededor de <b>{money(r.now)}</b>{r.partial ? ' (falta publicarse el último dato)' : ''}.</p>}
              {r.steps.length > 0 && (
                <div className="tbl-wrap">
                  <table className="tbl"><thead><tr><th>Aumento</th><th className="num">Nuevo alquiler</th><th className="num">Acumulado</th></tr></thead>
                    <tbody>{r.steps.map((s) => <tr key={s.date}><td>{fmtDate(s.date)}</td><td className="num">{money(s.amount)}</td><td className="num">+{s.pct.toLocaleString('es-AR')}%</td></tr>)}</tbody>
                  </table>
                </div>
              )}
            </>
          ) : (
            <>
              <p className="small muted" style={{ margin: 0 }}>{money(input.amount)} de {fmtPeriod(input.from).toLowerCase()}, actualizado por {label(r.kind)}:</p>
              <div className="rcalc-big"><span>Hoy serían</span><b>{money(r.now)}</b><span>+{r.pctNow.toLocaleString('es-AR')}% · {asOfLabel(r.kind, r.asOf)}</span></div>
              {r.partial && <p className="small muted" style={{ margin: 0 }}>Todavía no salió el dato del último mes: el número se completa solo cuando se publica.</p>}
            </>
          )}
          <h3 style={{ margin: '6px 0 0' }}>Con cada índice, hasta hoy</h3>
          <div className="rcalc-all">
            {all.map((x) => (
              <div key={x.id} className={x.id === r.kind ? 'on' : ''}>
                <span>{x.label}</span>
                <b>{x.r ? money(x.r.now) : 'Sin datos'}</b>
                {x.r && <small>+{x.r.pctNow.toLocaleString('es-AR')}%</small>}
              </div>
            ))}
          </div>
          <p className="small muted" style={{ margin: 0 }}>Cálculo orientativo con los valores publicados por el INDEC y el BCRA. Lo que vale es lo que dice tu contrato.</p>
        </section>
      )}
    </div>
  );
}
