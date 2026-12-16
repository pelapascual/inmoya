import 'server-only';
import fs from 'node:fs';
import path from 'node:path';
import sharp from 'sharp';
import { ImageResponse } from 'next/og';
import { UPLOAD_DIR } from './db';
import { FEATS, parseJSON, type Feats, type ListingRow } from './listings';
import type { Business } from './auth';
import { ZONES } from '@/lib/data';
import { ZONE_ART } from '@/lib/zone-art';
import { tipoDef } from '@/lib/tipos';
import { POST_SIZE, inkOn, placeLine, type PostData, type PostFmt } from '@/lib/posteo';

// Imagen lista para Instagram (posteo 4:5 o historia 9:16) con la marca de la inmobiliaria:
// foto de la propiedad, su logo o iniciales, su color, el precio y los datos clave.

let fonts: { name: string; data: Buffer; weight: 500 | 700; style: 'normal' }[] | null = null;
async function loadFonts() {
  if (fonts) return fonts;
  const dir = path.join(/*turbopackIgnore: true*/ process.cwd(), 'public', 'fonts');
  try {
    fonts = [
      { name: 'Space Grotesk', data: await fs.promises.readFile(path.join(dir, 'SpaceGrotesk-Bold.ttf')), weight: 700, style: 'normal' },
      { name: 'Inter', data: await fs.promises.readFile(path.join(dir, 'Inter-Medium.ttf')), weight: 500, style: 'normal' },
    ];
  } catch {
    fonts = [];
  }
  return fonts;
}

const mediaFile = (url: string | null | undefined, size: '800' | '1600') => {
  const m = url?.match(/^\/media\/([a-zA-Z0-9_-]+)\/([a-zA-Z0-9_-]+)$/);
  return m ? path.join(/*turbopackIgnore: true*/ UPLOAD_DIR, m[1], `${m[2]}-${size}.webp`) : null;
};

async function photoData(url: string | undefined, w: number, h: number) {
  const f = mediaFile(url, '1600');
  if (!f) return null;
  try {
    const buf = await sharp(await fs.promises.readFile(f)).resize(w, h, { fit: 'cover' }).jpeg({ quality: 86 }).toBuffer();
    return 'data:image/jpeg;base64,' + buf.toString('base64');
  } catch {
    return null;
  }
}

async function logoData(url: string | null | undefined) {
  if (url === 'brand:iso') {
    try { return 'data:image/svg+xml;base64,' + (await fs.promises.readFile(path.join(/*turbopackIgnore: true*/ process.cwd(), 'public', 'brand', 'isotipo.svg'))).toString('base64'); } catch { return null; }
  }
  const f = mediaFile(url, '800');
  if (!f) return null;
  try {
    const buf = await sharp(await fs.promises.readFile(f)).resize(240, 240, { fit: 'inside' }).png().toBuffer();
    return 'data:image/png;base64,' + buf.toString('base64');
  } catch {
    return null;
  }
}

// Logo real de inmoya (el mismo del sitio), en versión para fondo claro u oscuro.
const brandCache = new Map<string, string>();
export function brandLogo(dark: boolean) {
  const k = dark ? 'logo-fondo-oscuro.svg' : 'logo-fondo-claro.svg';
  if (!brandCache.has(k)) {
    try {
      brandCache.set(k, 'data:image/svg+xml;base64,' + fs.readFileSync(path.join(/*turbopackIgnore: true*/ process.cwd(), 'public', 'brand', k)).toString('base64'));
    } catch { return null; }
  }
  return brandCache.get(k)!;
}

const money = (v: number, cur: string) => (cur === 'USD' ? 'USD ' : '$ ') + Math.round(v).toLocaleString('es-AR');

/** Datos de la propiedad (aunque sea un borrador) para la imagen y el texto. */
export function postData(l: ListingRow, biz: Business): PostData {
  const td = tipoDef(l.tipo);
  const z = ZONES.find((x) => x.id === l.zona);
  const f = parseJSON<Feats>(l.feats, {});
  const attrs = parseJSON<Record<string, string | number | boolean>>(l.attrs ?? null, {});
  const m2 = td.group === 'terreno' ? l.m2t : l.m2;
  let title = td.name;
  if (td.rooms && l.dorms) title = `${td.name} de ${l.dorms} ${l.dorms > 1 ? 'dormitorios' : 'dormitorio'}`;
  else if (td.group === 'campo' && attrs.ha) title = `${td.name} de ${Number(attrs.ha).toLocaleString('es-AR')} ha`;
  else if (m2) title = `${td.name} de ${m2.toLocaleString('es-AR')} m²`;
  const facts = [
    l.m2 > 0 && td.group !== 'terreno' ? `${l.m2.toLocaleString('es-AR')} m² cub.` : '',
    l.m2t > 0 && l.m2t !== l.m2 ? `${l.m2t.toLocaleString('es-AR')} m² terreno` : '',
    td.rooms && l.dorms ? `${l.dorms} dorm.` : '',
    td.rooms && l.baths ? `${l.baths} ${l.baths > 1 ? 'baños' : 'baño'}` : '',
    l.cochera ? (l.cochera > 1 ? `${l.cochera} cocheras` : 'Cochera') : '',
  ].filter(Boolean);
  return {
    op: l.op === 'alquiler' ? 'alquiler' : l.op === 'temporario' ? 'temporario' : 'venta',
    tipo: l.tipo,
    title: l.title?.trim() || title,
    barrio: l.barrio || '',
    zona: z?.name || '',
    price: l.price > 0 ? money(l.price, l.currency) + (l.op === 'alquiler' ? '/mes' : l.op === 'temporario' ? '/noche' : '') : 'Consultar precio',
    facts,
    extras: FEATS.filter(([k]) => f[k]).map(([, label]) => label),
    bizName: biz.name,
    bizInstagram: biz.instagram,
    bizWhatsapp: biz.whatsapp,
  };
}

export async function postImage(o: { fmt: PostFmt; d: PostData; photo?: string; logo?: string | null; color: string; zona: string; brand: boolean }) {
  const { w: W, h: H } = POST_SIZE[o.fmt];
  const story = o.fmt === 'historia';
  const photoH = story ? H : 880;
  const [photo, logo, f] = await Promise.all([photoData(o.photo, W, photoH), logoData(o.logo), loadFonts()]);
  const art = ZONE_ART[o.zona as keyof typeof ZONE_ART];
  const bg = o.color;
  const ink = inkOn(bg);
  const initials = o.d.bizName.split(/\s+/).map((x) => x[0]).join('').slice(0, 2).toUpperCase();
  const where = placeLine(o.d.barrio, o.d.zona);
  const handle = o.d.bizInstagram ? `@${o.d.bizInstagram}` : o.d.bizName;
  const opLabel = o.d.op === 'venta' ? 'EN VENTA' : o.d.op === 'temporario' ? 'TEMPORARIO' : 'EN ALQUILER';
  const facts = o.d.facts.slice(0, 4);
  // El logo real va siempre abajo a la derecha (pedido de Pela).
  const blogo = brandLogo(ink === '#ffffff');
  const mark = (h: number) => blogo ? <img src={blogo} height={h} width={Math.round(h * 607 / 147)} alt="" /> : <b style={{ fontFamily: 'Space Grotesk', fontWeight: 700 }}>inmoya</b>;

  const chip = (
    <div style={{ display: 'flex', alignItems: 'center', gap: 18, background: bg, color: ink, borderRadius: 999, padding: logo ? '12px 34px 12px 12px' : '12px 34px 12px 12px', boxShadow: '0 6px 24px rgba(0,0,0,.25)' }}>
      {logo ? (
        <div style={{ width: 76, height: 76, borderRadius: 999, background: '#fff', display: 'flex', alignItems: 'center', justifyContent: 'center', overflow: 'hidden' }}>
          <img src={logo} width={62} height={62} style={{ objectFit: 'contain' }} alt="" />
        </div>
      ) : (
        <div style={{ width: 76, height: 76, borderRadius: 999, background: ink, color: bg, display: 'flex', alignItems: 'center', justifyContent: 'center', fontFamily: 'Space Grotesk', fontWeight: 700, fontSize: 32 }}>{initials}</div>
      )}
      <span style={{ fontFamily: 'Space Grotesk', fontWeight: 700, fontSize: 36, letterSpacing: -0.5, maxWidth: 640 }}>{o.d.bizName}</span>
    </div>
  );
  const opPill = (
    <div style={{ display: 'flex', background: '#fff', color: '#17153b', borderRadius: 999, padding: '14px 30px', fontFamily: 'Space Grotesk', fontWeight: 700, fontSize: 32, letterSpacing: 2, boxShadow: '0 6px 24px rgba(0,0,0,.2)' }}>{opLabel}</div>
  );
  const noPhoto = (
    <div style={{ position: 'absolute', left: 0, top: 0, width: W, height: photoH, background: art?.bg || '#dfe7ef', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
      <span style={{ fontFamily: 'Space Grotesk', fontWeight: 700, fontSize: 120, color: art?.ink || '#17153b', opacity: 0.35, letterSpacing: -3 }}>{tipoDef(o.d.tipo).short}</span>
    </div>
  );
  const factsRow = (color: string) =>
    facts.length ? (
      <div style={{ display: 'flex', flexWrap: 'wrap', gap: 14 }}>
        {facts.map((t) => (
          <span key={t} style={{ display: 'flex', border: `3px solid ${color}`, color, borderRadius: 999, padding: '8px 22px', fontSize: 30, opacity: 0.92 }}>{t}</span>
        ))}
      </div>
    ) : null;

  const feed = (
    <div style={{ width: W, height: H, display: 'flex', position: 'relative', background: bg, fontFamily: 'Inter' }}>
      {photo ? <img src={photo} width={W} height={photoH} style={{ position: 'absolute', left: 0, top: 0 }} alt="" /> : noPhoto}
      <div style={{ position: 'absolute', left: 0, top: 0, width: W, height: 220, display: 'flex', background: 'linear-gradient(180deg, rgba(0,0,0,.35), rgba(0,0,0,0))' }} />
      <div style={{ position: 'absolute', left: 44, top: 44, display: 'flex' }}>{chip}</div>
      <div style={{ position: 'absolute', right: 44, top: 56, display: 'flex' }}>{opPill}</div>
      <div style={{ position: 'absolute', left: 0, top: photoH, width: W, height: H - photoH, display: 'flex', flexDirection: 'column', padding: '40px 56px 36px', color: ink, gap: 16 }}>
        <div style={{ display: 'flex', alignItems: 'flex-end', justifyContent: 'space-between', gap: 24 }}>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 8, flex: 1 }}>
            <span style={{ fontFamily: 'Space Grotesk', fontWeight: 700, fontSize: o.d.title.length > 34 ? 50 : 60, lineHeight: 1.05, letterSpacing: -1.5 }}>{o.d.title}</span>
            {where && <span style={{ fontSize: 34, opacity: 0.85 }}>{where}</span>}
          </div>
        </div>
        <div style={{ display: 'flex', alignItems: 'center', gap: 22, marginTop: 4 }}>
          <span style={{ display: 'flex', background: ink, color: bg, fontFamily: 'Space Grotesk', fontWeight: 700, fontSize: 64, borderRadius: 22, padding: '6px 26px', letterSpacing: -1 }}>{o.d.price}</span>
        </div>
        {factsRow(ink)}
        <div style={{ display: 'flex', marginTop: 'auto', justifyContent: 'space-between', alignItems: 'center', fontSize: 26, opacity: 0.75 }}>
          <span>{handle} · Más info en el link de la bio</span>
          <span style={{ display: 'flex', alignItems: 'center', opacity: 1 }}>{mark(46)}</span>
        </div>
      </div>
    </div>
  );

  const hist = (
    <div style={{ width: W, height: H, display: 'flex', position: 'relative', background: bg, fontFamily: 'Inter' }}>
      {photo ? <img src={photo} width={W} height={H} style={{ position: 'absolute', left: 0, top: 0 }} alt="" /> : noPhoto}
      <div style={{ position: 'absolute', left: 0, top: 0, width: W, height: 420, display: 'flex', background: 'linear-gradient(180deg, rgba(0,0,0,.45), rgba(0,0,0,0))' }} />
      <div style={{ position: 'absolute', left: 0, bottom: 0, width: W, height: 1100, display: 'flex', background: `linear-gradient(180deg, ${bg}00 0%, ${bg}e6 45%, ${bg} 70%)` }} />
      {/* Arriba y abajo quedan libres los 250 px que tapa Instagram con su barra y la caja de respuesta. */}
      <div style={{ position: 'absolute', left: 56, top: 250, display: 'flex' }}>{chip}</div>
      <div style={{ position: 'absolute', left: 56, right: 56, bottom: 280, display: 'flex', flexDirection: 'column', gap: 22, color: ink }}>
        <div style={{ display: 'flex' }}>{opPill}</div>
        <span style={{ fontFamily: 'Space Grotesk', fontWeight: 700, fontSize: o.d.title.length > 30 ? 74 : 86, lineHeight: 1.02, letterSpacing: -2.5 }}>{o.d.title}</span>
        {where && <span style={{ fontSize: 42, opacity: 0.9 }}>{where}</span>}
        <div style={{ display: 'flex' }}>
          <span style={{ display: 'flex', background: ink, color: bg, fontFamily: 'Space Grotesk', fontWeight: 700, fontSize: 80, borderRadius: 26, padding: '8px 30px', letterSpacing: -1.5 }}>{o.d.price}</span>
        </div>
        {factsRow(ink)}
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', fontSize: 30, opacity: 0.8, marginTop: 10 }}>
          <span>{handle} · Escribinos por mensaje</span>
          <span style={{ display: 'flex', alignItems: 'center' }}>{mark(56)}</span>
        </div>
      </div>
    </div>
  );

  const img = new ImageResponse(story ? hist : feed, { width: W, height: H, fonts: f.length ? f : undefined });
  return sharp(Buffer.from(await img.arrayBuffer())).jpeg({ quality: 88, mozjpeg: true }).toBuffer();
}
