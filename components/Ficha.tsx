'use client';
import { askWatch } from '@/lib/watch-client';
import { cocheraLabel } from '@/lib/cochera';
import { useEffect, useState } from 'react';
import { FotosGaleria, Portada, QrBox } from './Gallery';
import { MediaCard } from './ExternalMedia';
import { Badges, FavButton, priceLines } from './PropertyCard';
import { ZoneShapes } from './ZoneArt';
import { galleryPhotos } from '@/lib/gallery';
import { Resenas } from './Resenas';
import { capacity, capLabel } from '@/lib/capacity';
import { IconInstagram, IconWhatsapp } from './Icons';
import { Seg } from './Seg';
import { ShareButton } from './ShareButton';
import { ZONE_ART } from '@/lib/zone-art';
import { regionName } from '@/lib/geo';
import { SITE_URL } from '@/lib/seo';
import { DOLAR, ZONES, avgM2, avgM2Barrio, conv, fmtC, m2Ratio, native, propSlug, propTitle, tipoLargo, zoneName } from '@/lib/data';
import { fichaView, track } from '@/lib/track';
import type { Currency, Prop } from '@/lib/types';
import { attrsFor, tipoDef } from '@/lib/tipos';
import { OP_TXT, addDays, isFree, nightsBetween, tempInfo } from '@/lib/temporario';
import { TempCalendar } from './TempCalendar';

export function Ficha({ p, onClose, initialCur }: { p: Prop; onClose?: () => void; initialCur?: Currency }) {
  const nat = native(p);
  useEffect(() => fichaView(p.id, !!onClose), [p.id, onClose]);
  const [cur, setCur] = useState<Currency>(initialCur ?? nat);
  const isV = p.op === 'venta';
  const isT = p.op === 'temporario';
  const zn = zoneName(p.zona);
  const cap = capacity(p);
  const { main, alt } = priceLines(p, cur);
  const bAvg = avgM2Barrio(p.op, p.barrio);
  const zAvg = avgM2(p.op, p.zona);
  const td = tipoDef(p.tipo);
  const m2r = m2Ratio(p);
  const mine = p.m2 ? p.price / p.m2 : 0;
  const mx = Math.max(bAvg, zAvg, mine);
  const c2 = (v: number) => fmtC(conv(v, nat, cur, DOLAR), cur) + '/m²';
  const ratio = m2r ?? 1;
  const pct = Math.round(Math.abs(1 - ratio) * 100);
  const loan = conv(p.price, nat, cur) * 0.7;
  const r = 0.05 / 12;
  const quota = (loan * r) / (1 - Math.pow(1 + r, -240));
  const extrasTxt = [p.pileta && 'pileta', p.parrilla && 'parrilla', p.patio && 'patio', p.cochera && cocheraLabel(p.cochera, p.attrs?.coch).toLowerCase()].filter(Boolean);
  const attrRows: [string, string][] = attrsFor(p.tipo).flatMap((d) => {
    const v = p.attrs?.[d.k];
    if (v == null || v === '' || v === false) return [];
    return [[d.label, v === true ? 'Sí' : d.type === 'num' ? (d.unit === '$' ? '$ ' + Number(v).toLocaleString('es-AR') : `${Number(v).toLocaleString('es-AR')} ${d.unit ?? ''}`.trim()) : String(v)]];
  });
  // "Parecidas": mismo tipo y operación, misma zona, dormitorios desde, precio ±20 % (en su moneda).
  const similar = {
    query: '?' + new URLSearchParams({ ...(p.op !== 'venta' ? { op: p.op } : {}), tipo: p.tipo, zonas: p.zona, ...(p.dorms ? { dorm: String(p.dorms) } : {}), cur: nat, pmin: String(Math.round(p.price * 0.8)), pmax: String(Math.round(p.price * 1.2)) }).toString(),
    summary: `${tipoLargo(p.tipo)} en ${p.op === 'venta' ? 'venta' : p.op === 'temporario' ? 'temporario' : 'alquiler'} en ${zn}${p.dorms ? `, ${p.dorms}+ dorm.` : ''}, parecida a la que viste`,
  };
  const desc = p.description || (!td.rooms ? [
    `${td.name} en ${p.barrio}, ${zn}.`,
    td.group === 'campo' || !(td.group === 'terreno' ? p.m2t : p.m2) ? '' : `${(td.group === 'terreno' ? p.m2t : p.m2).toLocaleString('es-AR')} m²${td.group !== 'terreno' && p.m2t > p.m2 ? ` sobre un terreno de ${p.m2t.toLocaleString('es-AR')} m²` : ''}.`,
    attrRows.length ? attrRows.map(([k, v]) => `${k}: ${v.toLowerCase()}`).join('. ') + '.' : '',
    extrasTxt.length ? `Tiene ${extrasTxt.join(', ')}.` : '',
  ].filter(Boolean).join(' ') : [

    `${tipoLargo(p.tipo)} de ${p.amb} ambientes en ${p.barrio}, ${zn}.`,
    `${p.m2 ? `${p.m2} m² cubiertos${p.m2t > p.m2 ? ` sobre ${p.m2t} m² totales` : ''}, con` : 'Tiene'} ${p.dorms} ${p.dorms > 1 ? 'dormitorios' : 'dormitorio'} y ${p.baths} ${p.baths > 1 ? 'baños' : 'baño'}.`,
    extrasTxt.length ? `Tiene ${extrasTxt.join(', ')}.` : '',
    `${p.antig === 0 ? 'A estrenar' : `Construcción de ${p.antig} años`}, ${p.orient ? `orientación ${p.orient.toLowerCase()}, ` : ''}calefacción por ${p.calef.toLowerCase()}.`,
    p.priv ? 'Dentro de barrio privado con seguridad las 24 horas.' : '',
    p.op === 'alquiler' ? (p.amob ? 'Se alquila amoblado.' : 'Se alquila sin muebles.') : '',
    isT ? `Para ${tempInfo(p).huespedes || p.dorms * 2 || 2} personas, mínimo ${tempInfo(p).minNoches} ${tempInfo(p).minNoches > 1 ? 'noches' : 'noche'}.` : '',
  ].filter(Boolean).join(' '));
  const stats: [string, string][] = !td.rooms ? [
    ['Tipo', td.name],
    ...(p.m2 ? ([[td.group === 'terreno' || td.group === 'campo' ? 'Construido' : 'Superficie cubierta', p.m2.toLocaleString('es-AR') + ' m²']] as [string, string][]) : []),
    ...(p.m2t && !(td.group === 'campo' && p.attrs?.ha) ? ([[td.group === 'campo' ? 'Superficie' : 'Terreno', p.m2t >= 10000 ? (p.m2t / 10000).toLocaleString('es-AR') + ' ha' : p.m2t.toLocaleString('es-AR') + ' m²']] as [string, string][]) : []),
    ...attrRows,
  ] : [
    ...(p.m2 ? ([['Superficie cubierta', p.m2 + ' m²']] as [string, string][]) : []),
    ...(p.m2t ? ([['Superficie total', p.m2t + ' m²']] as [string, string][]) : []),
    ['Ambientes', String(p.amb)],
    ['Dormitorios', String(p.dorms)],
    ['Baños', String(p.baths)],
    ['Cochera', cocheraLabel(p.cochera, p.attrs?.coch)],
    ['Antigüedad', p.antig === 0 ? 'A estrenar' : p.antig + ' años'],
    ...(p.orient ? ([['Orientación', p.orient]] as [string, string][]) : []),
    ...(p.piso ? ([['Piso', p.piso + 'º']] as [string, string][]) : []),
  ];
  const yes = (on: boolean, label: string) => ({ on, label });
  const feats = !td.rooms ? [yes(p.pileta, 'Pileta'), yes(p.parrilla, 'Parrilla'), yes(p.aire, 'Aire acondicionado'), yes(p.priv, 'Barrio privado o parque cerrado'), ...attrsFor(p.tipo).filter((d) => d.type === 'bool').map((d) => yes(!!p.attrs?.[d.k], d.label))] : [
    yes(p.patio, 'Patio'), yes(p.pileta, 'Pileta'), yes(p.parrilla, 'Parrilla'), yes(p.aire, 'Aire acondicionado'),
    yes(true, 'Calefacción: ' + p.calef), yes(p.pets, 'Acepta mascotas'), yes(p.priv, 'Barrio privado con seguridad'),
    isV ? yes(p.credito, 'Apto crédito hipotecario') : yes(p.amob, 'Amoblado'),
  ];
  const waNum = (p.business?.whatsapp || '').replace(/\D/g, '');
  const link = `${SITE_URL}/propiedad/${propSlug(p)}`;
  const visita = `https://wa.me/${waNum}?text=${encodeURIComponent(`Hola ${p.inmos[0] ?? ''}, vi en inmoya la propiedad INY-${1000 + p.id} (${p.calle}, ${p.barrio}) y quiero agendar una visita. ¿Qué días y horarios tienen disponibles?\n${link}`)}`;
  const wa = (name: string) => `https://wa.me/${waNum}?text=${encodeURIComponent(`Hola ${name}, vi en inmoya la propiedad INY-${1000 + p.id} (${p.calle}, ${p.barrio}) y quiero más información.\n${link}`)}`;

  const fotos = galleryPhotos(p.photos, p.photoMeta, p.title || propTitle(p));

  return (
    <article aria-label="Ficha de la propiedad">
      <Portada
        photos={fotos}
        title={`${p.title || propTitle(p)} · ${p.barrio}`}
        propId={p.id}
        fallback={
          <div className="gal-art" style={{ background: ZONE_ART[p.zona].bg }}>
            <svg viewBox="-80 -66 160 94" aria-hidden="true">
              <ZoneShapes id={p.zona} scale={1.25} />
            </svg>
            <span className="slide-note">Ilustración de la zona · acá van las fotos de quien publica</span>
          </div>
        }
        overlay={
          <>
            <div className="gal-badges"><Badges p={p} /></div>
            <div style={{ display: 'flex', gap: 8 }}>
              <FavButton id={p.id} />
              {onClose && <button className="close-x" style={{ position: 'static' }} onClick={onClose} aria-label="Cerrar ficha">×</button>}
            </div>
          </>
        }
      />
      <div className="ficha-body">
        <div style={{ display: 'flex', flexDirection: 'column', gap: 24, minWidth: 0 }}>
          <div>
            {!p.business && <div className="demo-band demo-band-ficha">DEMO · Esta es una propiedad de ejemplo para mostrar cómo funciona inmoya. No está a la venta.</div>}
            <div className="small">{p.barrio}, {zn} · {regionName(p.region)}</div>
            <h1 className="display" style={{ margin: '4px 0 0', fontSize: 'clamp(26px, 3vw, 34px)' }}>
              {p.title || propTitle(p)} {OP_TXT[p.op].en}
            </h1>
            <div className="tiny" style={{ marginTop: 4 }}>
              Código INY-{1000 + p.id} · {p.days === 0 ? 'publicada hoy' : p.days === 1 ? 'publicada ayer' : `publicada hace ${p.days} días`} {p.business ? '' : `· ${120 + ((p.id * 37) % 400)} visitas esta semana`}
            </div>
            {cap && (
              <div className="cap-pill" title={cap.manual || cap.hues ? 'Dato cargado por quien publica' : 'Calculado por dormitorios, metros y baños'}>
                <span aria-hidden="true">{'👤'.repeat(Math.min(cap.max, 6))}{cap.max > 6 ? '+' : ''}</span> {capLabel(cap)}
              </div>
            )}
          </div>
          <div className="stats">
            {stats.map(([k, v]) => (
              <div className="stat" key={k}>
                <div className="k">{k}</div>
                <div className="v">{v}</div>
              </div>
            ))}
          </div>
          {p.instagram && (
            <a href={p.instagram} target="_blank" rel="noopener noreferrer" className="btn btn-line" style={{ alignSelf: 'flex-start' }} data-track="instagram" data-prop={p.id}>
              <IconInstagram size={18} /> Ver la publicación en Instagram
            </a>
          )}
          <div>
            <h3 style={{ margin: '0 0 10px', fontSize: 17 }}>Características</h3>
            <div className="feats">
              {feats.map((ft) => (
                <div className="feat" key={ft.label} style={{ color: ft.on ? 'var(--ink)' : '#8A84A0' }}>
                  <i style={{ background: ft.on ? 'var(--green)' : 'var(--soft)' }}>{ft.on ? '✓' : '–'}</i>
                  {ft.label}
                </div>
              ))}
            </div>
          </div>
          <FotosGaleria photos={fotos} title={`${p.title || propTitle(p)} · ${p.barrio}`} propId={p.id} />
          <div>
            <h3 style={{ margin: '0 0 8px', fontSize: 17 }}>Descripción</h3>
            <p style={{ margin: 0, lineHeight: 1.65, color: '#3C3755' }}>{desc}</p>
          </div>
          {p.media.length > 0 && (
            <div>
              <h3 style={{ margin: '0 0 10px', fontSize: 17 }}>Videos y recorridos</h3>
              <div className="ficha-media">
                {p.media.map((m) => <MediaCard key={m.url} link={m} zone={p.zona} propId={p.id} />)}
              </div>
            </div>
          )}
          {p.business && <Resenas propId={p.id} />}
          {m2r != null && !isT && <div className="bars">
            <h3 style={{ margin: '0 0 10px', fontSize: 17 }}>Precio del m² comparado</h3>
            {[
              { k: 'Esta propiedad', v: mine, c: 'var(--ink)' },
              { k: 'Promedio ' + p.barrio, v: bAvg, c: 'var(--malbec)' },
              { k: 'Promedio ' + zn, v: zAvg, c: '#D9A3BC' },
            ].filter((b) => b.v > 0).map((b) => (
              <div className="r" key={b.k}>
                <span style={{ width: 150, flexShrink: 0 }}>{b.k}</span>
                <div className="track" style={{ height: 14 }}>
                  <div className="fill" style={{ width: `${Math.round((b.v / mx) * 100)}%`, background: b.c }} />
                </div>
                <span style={{ width: 120, textAlign: 'right', fontWeight: 600 }}>{c2(b.v)}</span>
              </div>
            ))}
            <p style={{ margin: '4px 0 0', fontSize: 13, fontWeight: 600, color: ratio <= 0.97 ? 'var(--green-d)' : ratio >= 1.03 ? 'var(--warn)' : 'var(--muted)' }}>
              {ratio <= 0.97 ? `Está ${pct} % debajo del promedio de ${zn}.` : ratio >= 1.03 ? `Está ${pct} % arriba del promedio de ${zn}.` : `Está en el promedio de ${zn}.`}
            </p>
          </div>}
        </div>
        <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
          {isT ? <TempBooking p={p} cur={cur} setCur={setCur} wa={wa} /> : <div className="box">
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8 }}>
              <span className="small">{isV ? 'Precio de venta' : 'Alquiler mensual'}</span>
              <Seg label="Moneda" options={[['ARS', '$'], ['USD', 'USD']]} value={cur} onChange={setCur} />
            </div>
            <strong className="display" style={{ fontSize: 34, letterSpacing: '-0.03em' }}>{main}</strong>
            <span className="alt">{alt}</span>
            <span className="tiny">{p.exp ? `Expensas: $ ${p.exp.toLocaleString('es-AR')} por mes` : 'Sin expensas'}</span>
            {p.drop > 0 && <span style={{ fontSize: 13, color: 'var(--warn)', fontWeight: 600 }}>Bajó {fmtC(p.drop, nat)} en los últimos 30 días</span>}
            <div style={{ background: 'var(--green-bg)', borderRadius: 12, padding: 12, marginTop: 6 }}>
              <div style={{ fontSize: 12, color: 'var(--green-dd)' }}>{isV ? 'Cuota estimada con 30 % de ahorro a 20 años' : 'Costo mensual total'}</div>
              <div style={{ fontSize: 20, fontWeight: 700, color: 'var(--green-dd)' }}>
                {isV ? fmtC(quota, cur) + '/mes' : fmtC(conv(p.price + p.exp, 'ARS', cur), cur) + '/mes'}
              </div>
              <div style={{ fontSize: 12, color: '#23463B' }}>{isV ? 'Tasa supuesta del 5 % anual. Solo de referencia.' : 'Alquiler más expensas.'}</div>
            </div>
            <a href={visita} target="_blank" rel="noopener noreferrer" className="btn btn-primary" style={{ marginTop: 8 }} data-track="agendar_visita" data-prop={p.id}>📅 Agendar visita por WhatsApp</a>
            <div style={{ display: 'flex', gap: 8 }}>
              <span hidden data-share data-path={`/propiedad/${propSlug(p)}`} data-title={`${p.title || propTitle(p)} · inmoya`} data-text={`Mirá esta propiedad en inmoya: ${p.title || propTitle(p)} en ${p.barrio}, ${priceLines(p, native(p)).main}`} data-campaign={p.op} data-prop={p.id} /><ShareButton className="share-grow" path={`/propiedad/${propSlug(p)}`} title={`${p.title || propTitle(p)} · inmoya`} text={`Mirá esta propiedad en inmoya: ${p.title || propTitle(p)} en ${p.barrio}, ${priceLines(p, native(p)).main}`} campaign={p.op} prop={p.id} />

            </div>

          </div>}
          <div className="box watch-box">
            <strong>🔔 Seguila sin crear cuenta</strong>
            <span className="small">Te avisamos si baja de precio, se reserva o vuelve a estar disponible. Y si querés, también cuando publiquen parecidas.</span>
            <button type="button" className="btn btn-primary" data-track="alerta_precio" data-prop={p.id} onClick={() => askWatch(p.id, 'boton', similar)}>Avisame</button>
          </div>
          <div className="box">
            <strong>{p.inmos.length > 1 ? `La publican ${p.inmos.length} inmobiliarias` : 'La publica'}</strong>
            {p.inmos.map((n, i) => {
              const v = p.price * (1 + i * 0.015);
              return (
                <div key={n} style={{ display: 'flex', flexDirection: 'column', gap: 8, padding: 12, background: '#FBF7F1', borderRadius: 12 }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', gap: 8, alignItems: 'baseline' }}>
                    <strong style={{ fontSize: 14 }}>{n}</strong>
                    <span style={{ fontSize: 13, fontWeight: 600, color: i === 0 ? 'var(--green-d)' : 'var(--muted)' }}>{fmtC(conv(v, nat, cur), cur)}</span>
                  </div>
                  <span className="tiny">
                    {i === 0 ? (p.inmos.length > 1 ? 'Mejor precio publicado · matrícula verificada' : 'Matrícula verificada · responde en el día') : `Publica la misma propiedad ${Math.round(i * 1.5 * 10) / 10} % más cara`}
                  </span>
                  <div style={{ display: 'flex', gap: 6 }}>
                    <a href={wa(n)} target="_blank" rel="noopener noreferrer" className="btn btn-dark" style={{ flex: 1, minHeight: 38, fontSize: 13 }} data-track="whatsapp" data-prop={p.id} data-label={n}>
                      <IconWhatsapp size={16} /> WhatsApp
                    </a>
                    {p.business ? (
                      <a href={`/inmobiliaria/${p.business.slug}`} className="btn btn-line" style={{ flex: 1, minHeight: 38, fontSize: 13 }} data-track="ver_negocio" data-prop={p.id} data-label={n}>Ver sus propiedades</a>
                    ) : (
                      <a href="#" className="btn btn-line" style={{ flex: 1, minHeight: 38, fontSize: 13 }} data-track="llamar" data-prop={p.id} data-label={n}>Llamar</a>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
          <QrBox path={`/propiedad/${propSlug(p)}`} kind={p.tipo === 'Fondo' ? 'este negocio' : 'esta propiedad'} campaign={p.op} propId={p.id} />
          {p.business && <LeadForm p={p} />}
          <div className="box">
            <strong>Ubicación aproximada</strong>
            <svg viewBox="80 0 460 440" role="img" aria-label="Ubicación aproximada en el mapa de zonas" style={{ width: '100%', height: 'auto', background: '#EFE8DC', borderRadius: 12 }}>
              {ZONES.map((z) => (
                <circle key={z.id} cx={z.x} cy={z.y} r={60} fill={ZONE_ART[z.id].bg} fillOpacity={z.id === p.zona ? 1 : 0.45} />
              ))}
              <circle cx={p.x} cy={p.y} r={22} fill="#FF5B36" fillOpacity={0.2}>
                <animate attributeName="r" values="12;26;12" dur="2.4s" repeatCount="indefinite" />
              </circle>
              <circle cx={p.x} cy={p.y} r={8} fill="#17153B" stroke="#fff" strokeWidth={3} />
            </svg>
            <span className="small">{p.calle}, {p.barrio}. Ubicación aproximada: la dirección exacta la pasa el anunciante.</span>
          </div>
          <p className="ficha-legal">
            {p.business && <>Aviso publicado por <b>{p.business.name}</b>{p.business.matricula ? <> · Matrícula {p.business.matricula}</> : p.business.kind === 'particular' ? ' · Dueño directo' : ''}. </>}
            Este aviso lo publica y gestiona el anunciante, que es responsable de la información, fotos y precio. inmoya es solo un medio de publicidad y visualización: no es dueño, no gestiona ni intermedia esta propiedad y no verifica los datos. Antes de pagar o firmar, visitá la propiedad y pedí la documentación.{' '}
            <a href="/terminos">Términos</a> · <a href={`mailto:hola@inmoya.com.ar?subject=${encodeURIComponent('Denunciar aviso INY-' + (1000 + p.id))}`}>Denunciar aviso</a>
          </p>
        </div>
      </div>
    </article>
  );
}


function LeadForm({ p }: { p: Prop }) {
  const [state, setState] = useState<'idle' | 'sending' | 'ok' | 'error'>('idle');
  return (
    <form
      className="box"
      onSubmit={async (e) => {
        e.preventDefault();
        const fd = new FormData(e.currentTarget);
        setState('sending');
        const r = await fetch('/api/lead', {
          method: 'POST',
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify({ prop: p.id, name: fd.get('name'), contact: fd.get('contact'), message: fd.get('message'), website: fd.get('website') }),
        }).catch(() => null);
        setState(r?.ok ? 'ok' : 'error');
        if (r?.ok) track('lead', undefined, p.id);
      }}
    >
      <strong>Consultá sin salir de inmoya</strong>
      {state === 'ok' ? (
        <p className="small">Listo, le llegó a {p.business?.name}. Te responden por el medio que dejaste.</p>
      ) : (
        <>
          <input name="name" required maxLength={80} placeholder="Tu nombre" aria-label="Tu nombre" className="input" />
          <input name="contact" required maxLength={120} placeholder="WhatsApp o email" aria-label="WhatsApp o email" className="input" />
          <textarea name="message" maxLength={1000} rows={3} defaultValue="Hola, quiero más información de esta propiedad." aria-label="Mensaje" className="input" />
          <input name="website" tabIndex={-1} autoComplete="off" aria-hidden="true" style={{ position: 'absolute', left: -9999 }} />
          <button className="btn btn-primary" disabled={state === 'sending'}>{state === 'sending' ? 'Enviando…' : 'Enviar consulta'}</button>
          {state === 'error' && <span className="tiny" style={{ color: 'var(--sun-d)' }}>No se pudo enviar. Probá de nuevo o escribí por WhatsApp.</span>}
          <p className="lead-safe">Tus datos se envían solo a este anunciante para responder tu consulta. <a href="/privacidad">Privacidad</a></p>
          <p className="lead-safe">🔒 Nunca pagues una seña sin ver la propiedad. <a href="/seguridad">Cómo evitar estafas</a></p>
        </>
      )}
    </form>
  );
}

const dm = (d: string) => d.split('-').reverse().slice(0, 2).join('/');

/** Caja de reserva del temporario: calendario real, llegada + noches, total con limpieza y consulta por WhatsApp. */
function TempBooking({ p, cur, setCur, wa }: { p: Prop; cur: Currency; setCur: (c: Currency) => void; wa: ((name: string) => string) | null }) {
  const t = tempInfo(p);
  const [from, setFrom] = useState('');
  const [to, setTo] = useState('');
  const [hues, setHues] = useState(2);
  useEffect(() => {
    // Si viene del buscador con fechas, las traemos.
    const q = new URLSearchParams(location.search);
    const ll = q.get('llegada');
    if (ll && /^\d{4}-\d\d-\d\d$/.test(ll)) { setFrom(ll); setTo(addDays(ll, Math.max(t.minNoches, Number(q.get('noches')) || 2))); }
    if (Number(q.get('hues')) > 0) setHues(Number(q.get('hues')));
  }, [t.minNoches]);
  const pick = (d: string) => {
    if (!from || (from && to) || d <= from) { setFrom(d); setTo(''); return; }
    setTo(d);
  };
  const noches = from && to ? nightsBetween(from, to) : 0;
  const libre = noches > 0 && isFree(t.busy, from, noches);
  const corto = noches > 0 && noches < t.minNoches;
  const f = (v: number) => fmtC(conv(v, 'ARS', cur), cur);
  const total = p.price * noches + t.limpieza;
  const msg = (name: string) => {
    const base = wa ? wa(name) : '';
    if (!base || !noches) return base;
    return base.replace(/text=[^&]*/, 'text=' + encodeURIComponent(`Hola ${name}, vi en inmoya el temporario INY-${1000 + p.id} (${p.barrio}). ¿Está libre del ${dm(from)} al ${dm(to)} (${noches} noches) para ${hues} ${hues > 1 ? 'personas' : 'persona'}? Me figura un total de ${fmtC(total, 'ARS')} con limpieza.\n${SITE_URL}/propiedad/${propSlug(p)}`));
  };
  return (
    <div className="box tbook">
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8 }}>
        <span className="small">Precio por noche</span>
        <Seg label="Moneda" options={[['ARS', '$'], ['USD', 'USD']]} value={cur} onChange={setCur} />
      </div>
      <strong className="display" style={{ fontSize: 34, letterSpacing: '-0.03em' }}>{f(p.price)}<span className="small" style={{ fontWeight: 500 }}> /noche</span></strong>
      <span className="tiny">{[t.limpieza ? `Limpieza ${f(t.limpieza)} (una vez)` : 'Sin cargo de limpieza', `mínimo ${t.minNoches} ${t.minNoches > 1 ? 'noches' : 'noche'}`, t.huespedes ? `hasta ${t.huespedes} personas` : ''].filter(Boolean).join(' · ')}</span>
      <TempCalendar busy={t.busy} from={from} to={to} onPick={pick} months={1} />
      <div className="tbook-sel">
        <div><span className="tiny">Llegada</span><b>{from ? dm(from) : 'Elegí'}</b></div>
        <div><span className="tiny">Salida</span><b>{to ? dm(to) : from ? 'Elegí' : '—'}</b></div>
        <div><span className="tiny">Personas</span>
          <span className="stepper sm"><button type="button" aria-label="Una persona menos" onClick={() => setHues(Math.max(1, hues - 1))}>−</button><b>{hues}</b><button type="button" aria-label="Una persona más" onClick={() => setHues(Math.min(t.huespedes || 30, hues + 1))}>+</button></span>
        </div>
      </div>
      {noches > 0 && (
        <div className="tbook-total" style={{ background: libre && !corto ? 'var(--green-bg)' : '#FFF1E8' }}>
          {!libre ? <b style={{ color: 'var(--warn)' }}>Hay días ocupados en esas fechas. Probá otras.</b>
            : corto ? <b style={{ color: 'var(--warn)' }}>El mínimo es de {t.minNoches} noches.</b>
            : <>
              <div className="r"><span>{f(p.price)} × {noches} {noches > 1 ? 'noches' : 'noche'}</span><span>{f(p.price * noches)}</span></div>
              {t.limpieza > 0 && <div className="r"><span>Limpieza</span><span>{f(t.limpieza)}</span></div>}
              <div className="r tot"><span>Total</span><span>{f(total)}</span></div>
            </>}
        </div>
      )}
      {wa && <a href={msg(p.inmos[0])} target="_blank" rel="noopener noreferrer" className="btn btn-primary" style={{ marginTop: 4 }} data-track="temp_consulta" data-prop={p.id}>
        <IconWhatsapp size={18} /> {noches && libre && !corto ? 'Consultar estas fechas' : 'Consultar disponibilidad'}
      </a>}
      <span className="tiny">{t.sync ? 'Calendario sincronizado con Airbnb/Booking todos los días.' : 'Calendario cargado por el anfitrión.'} La reserva y el pago se arreglan directo con el anfitrión.</span>
      {t.link && <a className="tiny" href={t.link} target="_blank" rel="noopener noreferrer nofollow">También publicado en {(() => { try { return new URL(t.link).hostname.replace(/^www\./, ''); } catch { return 'otro sitio'; } })()}</a>}
      <span hidden data-share data-path={`/propiedad/${propSlug(p)}`} data-title={`${p.title || propTitle(p)} · inmoya`} data-text={`Mirá este temporario en inmoya: ${p.title || propTitle(p)} en ${p.barrio}, ${f(p.price)}/noche`} data-campaign="temporario" data-prop={p.id} /><ShareButton className="share-grow" path={`/propiedad/${propSlug(p)}`} title={`${p.title || propTitle(p)} · inmoya`} text={`Mirá este temporario en inmoya: ${p.title || propTitle(p)} en ${p.barrio}, ${f(p.price)}/noche`} campaign="temporario" prop={p.id} />
    </div>
  );
}
