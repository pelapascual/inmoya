import { db, getSetting, now } from '@/lib/server/db';
import { saveMoya } from '@/lib/server/actions/moya';
import { saveIaKey } from '@/lib/server/actions/descripcion';
import { mergeMoya, moyaFaq, moyaRewrite, type MoyaCfg } from '@/lib/moya';
import { freshFilters, parseNatural } from '@/lib/search';

type SP = { ok?: string; de?: string; probar?: string };

export default async function Moya({ searchParams }: { searchParams: Promise<SP> }) {
  const sp = await searchParams;
  const cfg = mergeMoya(getSetting<Partial<MoyaCfg> | null>('moya', null));
  const since = now() - 30 * 864e5;
  const miss = db().prepare(`SELECT lower(name) q, COUNT(*) n, MAX(ts) last FROM events WHERE type = 'ya_miss' AND name IS NOT NULL AND ts >= ? GROUP BY lower(name) ORDER BY n DESC, last DESC LIMIT 40`).all(since) as { q: string; n: number; last: number }[];
  const top = db().prepare(`SELECT lower(name) q, COUNT(*) n FROM events WHERE type IN ('ya_text','stage_ask') AND name IS NOT NULL AND ts >= ? GROUP BY lower(name) ORDER BY n DESC LIMIT 12`).all(since) as { q: string; n: number }[];
  const faqs = db().prepare(`SELECT name q, COUNT(*) n FROM events WHERE type = 'ya_faq' AND ts >= ? GROUP BY name ORDER BY n DESC LIMIT 12`).all(since) as { q: string; n: number }[];
  const probe = sp.probar?.slice(0, 200);
  const probeFaq = probe ? moyaFaq(probe, cfg) : null;
  const probeGot = probe && !probeFaq ? parseNatural(moyaRewrite(probe, cfg), freshFilters()).got : [];
  const sinRows = [...cfg.sin, ...(sp.de ? [{ de: sp.de, a: '' }] : []), { de: '', a: '' }, { de: '', a: '' }];
  const faqRows = [...cfg.faq, { claves: sp.de && !sinRows.some((r) => r.de === sp.de && !r.a) ? sp.de : '', resp: '', link: '' }];
  const iaOn = !!(process.env.ANTHROPIC_API_KEY || getSetting<{ key?: string }>('ia_conf', {}).key);
  const d = (ts: number) => new Date(ts).toLocaleDateString('es-AR', { day: 'numeric', month: 'short' });
  return (
    <>
      <div className="ap-head"><div><h1>Entrenar a Moya</h1><p>Enseñale palabras nuevas, respuestas a preguntas frecuentes y mirá lo que no entendió. Todo sin código: lo guardás y Moya lo usa al toque.</p></div></div>
      {sp.ok && <div className="okmsg" role="status">Listo, Moya ya lo aprendió.</div>}

      <section className="card">
        <h2>Probá a Moya</h2>
        <form className="row" style={{ gap: 8 }}>
          <input className="inp" name="probar" defaultValue={probe ?? ''} placeholder="Ej: casa con quincho en Palmares" style={{ flex: 1 }} />
          <button className="btn btn-line">Probar</button>
        </form>
        {probe && (
          <p className="small" style={{ margin: '10px 0 0' }}>
            {probeFaq ? <>Responde la pregunta frecuente: <b>{probeFaq.resp}</b></> : probeGot.length ? <>Entiende: <b>{probeGot.join(' · ')}</b></> : <>No lo entiende. <a href={`/admin/moya?de=${encodeURIComponent(probe)}#ensenar`}>Enseñale</a>.</>}
          </p>
        )}
      </section>

      <section className="card" id="ia">
        <h2>IA para mejorar descripciones <span className="small muted">({iaOn ? 'activa ✓' : 'apagada: usa la versión automática gratis'})</span></h2>
        <p className="small muted" style={{ marginTop: 0 }}>El botón “✨ Mejorar descripción” del formulario de avisos funciona siempre. Sin clave, ordena el texto y suma los datos cargados (gratis). Con una clave de la API de Claude (Anthropic) la reescribe la IA; ese uso lo cobra Anthropic aparte, por consumo. La clave no se vuelve a mostrar.</p>
        <form action={saveIaKey} className="row" style={{ gap: 8 }}>
          <input className="inp" name="key" type="password" autoComplete="off" placeholder={iaOn ? 'Clave cargada · pegá otra para cambiarla' : 'sk-ant-…'} style={{ flex: 1 }} aria-label="Clave de la API de Claude" />
          <button className="btn btn-line">Guardar</button>
          {iaOn && <button className="btn btn-line" name="borrar" value="1">Quitar clave</button>}
        </form>
      </section>

      <div className="two">
        <section className="card">
          <h2>Lo que no entendió <span className="small muted">(30 días)</span></h2>
          {!miss.length ? <p className="small muted" style={{ margin: 0 }}>Nada por ahora. Cuando alguien le escriba algo que no entienda, aparece acá.</p> : (
            <div className="tbl-wrap"><table className="tbl">
              <thead><tr><th>Le escribieron</th><th>Veces</th><th>Último</th><th></th></tr></thead>
              <tbody>{miss.map((m) => (
                <tr key={m.q}><td>{m.q}</td><td>{m.n}</td><td className="small">{d(m.last)}</td><td><a className="btn sm btn-line" href={`/admin/moya?de=${encodeURIComponent(m.q)}#ensenar`}>Enseñar</a></td></tr>
              ))}</tbody>
            </table></div>
          )}
        </section>
        <section className="card">
          <h2>Lo que más le piden</h2>
          {!top.length ? <p className="small muted" style={{ margin: 0 }}>Todavía no hay charlas.</p> : <ol className="small" style={{ margin: 0, paddingLeft: 18 }}>{top.map((t) => <li key={t.q}>{t.q} <span className="muted">· {t.n}</span></li>)}</ol>}
          {faqs.length > 0 && <><h3 className="h3" style={{ marginTop: 14 }}>Preguntas frecuentes que respondió</h3><ol className="small" style={{ margin: 0, paddingLeft: 18 }}>{faqs.map((t) => <li key={t.q}>{t.q} <span className="muted">· {t.n}</span></li>)}</ol></>}
        </section>
      </div>

      <form action={saveMoya} id="ensenar">
        <section className="card">
          <h2>Saludo</h2>
          <textarea className="inp" name="saludo" rows={2} maxLength={400} defaultValue={cfg.saludo} placeholder="Vacío = el de siempre: «¡Hola! Soy Moya. Te ayudo a buscar entre todas las propiedades…»" />
        </section>
        <section className="card">
          <h2>Palabras que tiene que entender</h2>
          <p className="small muted" style={{ marginTop: 0 }}>Cuando alguien escriba la palabra de la izquierda, Moya entiende lo de la derecha. Ej: <b>quincho</b> → <b>parrilla</b>; <b>Palmares</b> → <b>Godoy Cruz</b>; <b>monoambiente</b> → <b>depto 1 ambiente</b>. Para borrar una, vaciá la fila.</p>
          <div className="moya-rows">
            {sinRows.map((r, i) => (
              <div key={i} className="moya-row">
                <input className="inp" name="sin_de" defaultValue={r.de} placeholder="Si escriben…" maxLength={60} autoFocus={!!sp.de && r.de === sp.de && !r.a} />
                <span aria-hidden="true">→</span>
                <input className="inp" name="sin_a" defaultValue={r.a} placeholder="…entendé esto" maxLength={120} />
              </div>
            ))}
          </div>
        </section>
        <section className="card">
          <h2>Preguntas frecuentes</h2>
          <p className="small muted" style={{ marginTop: 0 }}>Si el mensaje tiene alguna de las palabras clave (separadas por coma), Moya contesta con tu respuesta. Podés sumar un link (por ejemplo /para-inmobiliarias).</p>
          <div className="moya-rows">
            {faqRows.map((f, i) => (
              <div key={i} className="moya-faq">
                <input className="inp" name="faq_claves" defaultValue={f.claves} placeholder="Palabras clave: cómo publico, quiero publicar" maxLength={300} />
                <textarea className="inp" name="faq_resp" rows={2} defaultValue={f.resp} placeholder="Respuesta de Moya" maxLength={600} />
                <input className="inp" name="faq_link" defaultValue={f.link ?? ''} placeholder="Link (opcional)" maxLength={300} />
              </div>
            ))}
          </div>
        </section>
        <div className="row"><button className="btn btn-primary">Guardar lo que aprendió</button></div>
      </form>
    </>
  );
}
