import Link from 'next/link';
import { db } from '@/lib/server/db';
import { parseJSON, quality, type ListingRow } from '@/lib/server/listings';
import { moderate, updateBusiness } from '@/lib/server/actions/admin';
import { Thumb } from '@/components/app/Thumb';
import { MIN_M2, fmtC, zoneName } from '@/lib/data';
import { tipoDef } from '@/lib/tipos';
import type { Tipo, ZoneId } from '@/lib/types';

type Row = ListingRow & { b_name: string; b_verified: number };

function flags(l: Row, avg: number) {
  const f: string[] = [];
  const photos = parseJSON<string[]>(l.photos, []).length;
  if (photos < 3) f.push('Pocas fotos');
  if (l.m2 && avg && l.price / l.m2 < avg * 0.45) f.push('Precio muy bajo para la zona');
  if (tipoDef(l.tipo as Tipo).group === 'vivienda') {
    if (l.m2 < MIN_M2) f.push('Falta la superficie cubierta');
    else if (l.dorms > 1 && l.m2 / l.dorms < 15) f.push(`Revisar superficie: ${l.m2} m² con ${l.dorms} dormitorios`);
  }
  if (/\b(\d{2,4}[\s-]?\d{6,8}|whats?app|wsp)\b/i.test(l.description ?? '')) f.push('Teléfono en la descripción');
  if (!l.calle) f.push('Sin dirección');
  return f;
}

export default async function Moderacion() {
  const rows = db().prepare(
    `SELECT l.*, b.name b_name, b.verified b_verified FROM listings l JOIN businesses b ON b.id = l.business_id WHERE l.status = 'revision' ORDER BY l.updated_at LIMIT 100`,
  ).all() as unknown as Row[];
  const avgs = new Map(
    (db().prepare("SELECT op || zona k, AVG(price / m2) a FROM listings WHERE status = 'activa' AND m2 > 0 GROUP BY k").all() as { k: string; a: number }[]).map((r) => [r.k, r.a]),
  );
  const toVerify = db().prepare('SELECT id, name, cuit, matricula, kind, created_at FROM businesses WHERE verified = 0 AND cuit IS NOT NULL ORDER BY created_at').all() as {
    id: number; name: string; cuit: string; matricula: string | null; kind: string; created_at: number;
  }[];
  return (
    <>
      <div className="ap-head"><div><h1>Moderación</h1><p>Avisos de negocios sin verificar y pedidos de verificación. Los negocios verificados publican al instante.</p></div></div>
      <section className="card">
        <h2>Propiedades para revisar ({rows.length})</h2>
        {!rows.length && <p className="small muted" style={{ margin: 0 }}>No queda nada por revisar. 🎉</p>}
        {rows.map((l) => {
          const ph = parseJSON<string[]>(l.photos, []);
          const fl = flags(l, avgs.get(l.op + l.zona) ?? 0);
          return (
            <div className="lead" key={l.id}>
              <Thumb photo={ph[0]} zona={l.zona} />
              <div style={{ flex: '1 1 300px', minWidth: 0 }}>
                <b>{l.title || `${l.tipo} ${l.dorms} dorm.`}</b> <span className="small muted">· {l.b_name} · {zoneName(l.zona as ZoneId)}{l.barrio ? ', ' + l.barrio : ''}</span>
                <div className="small">{fmtC(l.price, l.op === 'venta' ? 'USD' : 'ARS')}{l.op === 'alquiler' ? '/mes' : l.op === 'temporario' ? '/noche' : ''} · {l.m2} m² · {ph.length} fotos · calidad {quality(l)}</div>
                <div className="row" style={{ gap: 4, marginTop: 4 }}>{fl.length ? fl.map((f) => <span key={f} className="pill w">{f}</span>) : <span className="pill">Sin alertas</span>}</div>
                {ph.length > 1 && (
                  <div className="row" style={{ gap: 4, marginTop: 6 }}>
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    {ph.slice(1, 6).map((p) => <img key={p} src={p + '-800.webp'} alt="" style={{ width: 70, height: 52, objectFit: 'cover', borderRadius: 8 }} loading="lazy" />)}
                  </div>
                )}
              </div>
              <form action={moderate} className="row" style={{ gap: 6 }}>
                <input type="hidden" name="id" value={l.id} />
                <button className="btn sm btn-primary" name="ok" value="1">Aprobar</button>
                <input className="inp" name="reason" placeholder="Motivo si la rechazás" style={{ minHeight: 36, width: 200, fontSize: 13 }} />
                <button className="btn sm btn-line" name="ok" value="0">Rechazar</button>
                <Link className="btn sm btn-line" href={`/admin/propiedades/${l.id}`} title="Corregirla antes de aprobarla">✏️ Editar</Link>
              </form>
            </div>
          );
        })}
      </section>
      <section className="card">
        <h2>Pedidos de verificación ({toVerify.length})</h2>
        {!toVerify.length && <p className="small muted" style={{ margin: 0 }}>Nadie esperando.</p>}
        {toVerify.map((b) => (
          <div className="lead" key={b.id}>
            <div style={{ flex: 1 }}><b>{b.name}</b><div className="small muted">CUIT {b.cuit}{b.matricula ? ` · Matrícula ${b.matricula}` : ''}</div></div>
            <a className="btn sm btn-line" href={`https://www.cuitonline.com/search.php?q=${b.cuit}`} target="_blank" rel="noopener noreferrer">Consultar CUIT</a>
            <form action={updateBusiness}><input type="hidden" name="id" value={b.id} /><input type="hidden" name="field" value="verified" /><button className="btn sm btn-primary" name="value" value="1">Verificar</button></form>
          </div>
        ))}
      </section>
    </>
  );
}
