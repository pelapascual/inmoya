import 'server-only';
import { DatabaseSync } from 'node:sqlite';
import fs from 'node:fs';
import path from 'node:path';
import { COUNTRIES } from '@/lib/geo';

// Base de datos en un solo archivo (SQLite, incluido en Node 22+). No necesita ningún servicio aparte:
// funciona igual en un hosting con cPanel, en un VPS o en Docker. El archivo vive en DATA_DIR
// (por defecto ./data, fuera de la carpeta pública) junto con las fotos subidas.
export const DATA_DIR = path.resolve(/*turbopackIgnore: true*/ process.env.DATA_DIR || path.join(/*turbopackIgnore: true*/ process.cwd(), 'data'));
export const UPLOAD_DIR = path.join(DATA_DIR, 'uploads');

const g = globalThis as unknown as { __iydb?: DatabaseSync };

const MIGRATIONS: string[] = [
  `CREATE TABLE users (
     id INTEGER PRIMARY KEY, email TEXT UNIQUE NOT NULL, name TEXT, pass TEXT, google_sub TEXT UNIQUE,
     role TEXT NOT NULL DEFAULT 'user', created_at INTEGER NOT NULL);
   CREATE TABLE sessions (token TEXT PRIMARY KEY, user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE, expires_at INTEGER NOT NULL);
   CREATE TABLE businesses (
     id INTEGER PRIMARY KEY, owner_id INTEGER NOT NULL REFERENCES users(id), name TEXT NOT NULL, slug TEXT UNIQUE NOT NULL,
     kind TEXT NOT NULL, country TEXT NOT NULL DEFAULT 'ar', province TEXT NOT NULL DEFAULT 'mendoza', region TEXT NOT NULL DEFAULT 'gran-mendoza',
     zones TEXT NOT NULL DEFAULT '[]', whatsapp TEXT, email TEXT, instagram TEXT, website TEXT, about TEXT, logo TEXT,
     cuit TEXT, matricula TEXT, plan TEXT NOT NULL DEFAULT 'inicial', verified INTEGER NOT NULL DEFAULT 0,
     status TEXT NOT NULL DEFAULT 'activo', settings TEXT NOT NULL DEFAULT '{}', created_at INTEGER NOT NULL);
   CREATE TABLE listings (
     id INTEGER PRIMARY KEY, business_id INTEGER NOT NULL REFERENCES businesses(id) ON DELETE CASCADE,
     status TEXT NOT NULL DEFAULT 'borrador', reject_reason TEXT,
     op TEXT NOT NULL, tipo TEXT NOT NULL, title TEXT, region TEXT NOT NULL DEFAULT 'gran-mendoza', zona TEXT NOT NULL, barrio TEXT, calle TEXT,
     price REAL NOT NULL DEFAULT 0, currency TEXT NOT NULL DEFAULT 'USD', exp REAL NOT NULL DEFAULT 0,
     m2 REAL NOT NULL DEFAULT 0, m2t REAL NOT NULL DEFAULT 0, amb INTEGER NOT NULL DEFAULT 1, dorms INTEGER NOT NULL DEFAULT 0,
     baths INTEGER NOT NULL DEFAULT 1, cochera INTEGER NOT NULL DEFAULT 0, antig INTEGER NOT NULL DEFAULT 0,
     feats TEXT NOT NULL DEFAULT '{}', calef TEXT, orient TEXT, piso INTEGER NOT NULL DEFAULT 0,
     description TEXT, photos TEXT NOT NULL DEFAULT '[]', media TEXT NOT NULL DEFAULT '[]', instagram TEXT,
     source TEXT NOT NULL DEFAULT 'manual', external_id TEXT, featured_until INTEGER,
     created_at INTEGER NOT NULL, updated_at INTEGER NOT NULL, published_at INTEGER, prev_price REAL);
   CREATE INDEX listings_biz ON listings(business_id);
   CREATE INDEX listings_status ON listings(status);
   CREATE UNIQUE INDEX listings_ext ON listings(business_id, external_id) WHERE external_id IS NOT NULL;
   CREATE TABLE events (
     id INTEGER PRIMARY KEY, ts INTEGER NOT NULL, sid TEXT, type TEXT NOT NULL, name TEXT, path TEXT,
     prop_id INTEGER, business_id INTEGER, country TEXT, region TEXT, city TEXT, device TEXT, source TEXT,
     ms INTEGER, scroll INTEGER);
   CREATE INDEX events_ts ON events(ts);
   CREATE INDEX events_prop ON events(prop_id, ts);
   CREATE INDEX events_biz ON events(business_id, ts);
   CREATE TABLE imports (id INTEGER PRIMARY KEY, business_id INTEGER NOT NULL REFERENCES businesses(id) ON DELETE CASCADE,
     ts INTEGER NOT NULL, source TEXT NOT NULL, result TEXT NOT NULL);
   CREATE TABLE regions (
     id INTEGER PRIMARY KEY, parent_id INTEGER REFERENCES regions(id), level TEXT NOT NULL, slug TEXT NOT NULL, name TEXT NOT NULL,
     status TEXT NOT NULL DEFAULT 'pronto', currency TEXT, manager TEXT, sort INTEGER NOT NULL DEFAULT 0);
   CREATE UNIQUE INDEX regions_slug ON regions(level, slug, parent_id);
   CREATE TABLE settings (key TEXT PRIMARY KEY, value TEXT NOT NULL);`,
  `CREATE TABLE leads (id INTEGER PRIMARY KEY, business_id INTEGER NOT NULL REFERENCES businesses(id) ON DELETE CASCADE,
     listing_id INTEGER, name TEXT NOT NULL, contact TEXT NOT NULL, message TEXT, status TEXT NOT NULL DEFAULT 'nueva', ts INTEGER NOT NULL);
   CREATE INDEX leads_biz ON leads(business_id, ts);`,
  `ALTER TABLE listings ADD COLUMN ext_photos TEXT;`,
  `CREATE TABLE charges (
     id INTEGER PRIMARY KEY, business_id INTEGER NOT NULL REFERENCES businesses(id) ON DELETE CASCADE,
     kind TEXT NOT NULL, concept TEXT NOT NULL, amount REAL NOT NULL, status TEXT NOT NULL DEFAULT 'pendiente',
     listing_id INTEGER, period TEXT, meta TEXT, due_at INTEGER, method TEXT, receipt TEXT, note TEXT, reject_reason TEXT,
     mp_id TEXT, informed_at INTEGER, paid_at INTEGER, created_at INTEGER NOT NULL);
   CREATE INDEX charges_biz ON charges(business_id, created_at);
   CREATE INDEX charges_status ON charges(status);
   CREATE UNIQUE INDEX charges_period ON charges(business_id, kind, period) WHERE period IS NOT NULL;
   ALTER TABLE listings ADD COLUMN paid_until INTEGER;
   ALTER TABLE businesses ADD COLUMN plan_until INTEGER;`,
  `CREATE TABLE alerts (
     id INTEGER PRIMARY KEY, token TEXT UNIQUE NOT NULL, name TEXT, whatsapp TEXT, email TEXT, push TEXT,
     query TEXT NOT NULL, summary TEXT NOT NULL, op TEXT, tipo TEXT, zonas TEXT, pmax REAL, cur TEXT, dorm INTEGER,
     source TEXT, sid TEXT, country TEXT, city TEXT, status TEXT NOT NULL DEFAULT 'activa', results INTEGER NOT NULL DEFAULT 0,
     hits INTEGER NOT NULL DEFAULT 0, notified INTEGER NOT NULL DEFAULT 0, last_hit_at INTEGER, created_at INTEGER NOT NULL);
   CREATE INDEX alerts_status ON alerts(status);
   CREATE TABLE alert_hits (alert_id INTEGER NOT NULL REFERENCES alerts(id) ON DELETE CASCADE, listing_id INTEGER NOT NULL,
     ts INTEGER NOT NULL, sent_at INTEGER, PRIMARY KEY (alert_id, listing_id));`,
  `CREATE TABLE contacts (
     id INTEGER PRIMARY KEY, key TEXT UNIQUE NOT NULL, kind TEXT NOT NULL DEFAULT 'cliente', name TEXT, whatsapp TEXT, email TEXT,
     stage TEXT NOT NULL DEFAULT 'nuevo', tags TEXT NOT NULL DEFAULT '[]', notes TEXT, business_id INTEGER, sources TEXT NOT NULL DEFAULT '[]',
     city TEXT, consent INTEGER NOT NULL DEFAULT 0, first_at INTEGER NOT NULL, last_at INTEGER NOT NULL);
   CREATE INDEX contacts_last ON contacts(last_at);
   CREATE TABLE contact_notes (id INTEGER PRIMARY KEY, contact_id INTEGER NOT NULL REFERENCES contacts(id) ON DELETE CASCADE, text TEXT NOT NULL, author TEXT, ts INTEGER NOT NULL);`,
  `CREATE TABLE banners (
     id INTEGER PRIMARY KEY, name TEXT NOT NULL, business_id INTEGER REFERENCES businesses(id) ON DELETE SET NULL, advertiser TEXT NOT NULL,
     kind TEXT NOT NULL DEFAULT 'imagen', image TEXT, image_m TEXT, title TEXT, text TEXT, cta TEXT, link TEXT NOT NULL, color TEXT,
     slots TEXT NOT NULL DEFAULT '[]', target TEXT NOT NULL DEFAULT '{}', starts_at INTEGER, ends_at INTEGER, weight INTEGER NOT NULL DEFAULT 1,
     cap INTEGER NOT NULL DEFAULT 0, status TEXT NOT NULL DEFAULT 'pendiente', months INTEGER NOT NULL DEFAULT 1, price REAL NOT NULL DEFAULT 0,
     created_at INTEGER NOT NULL);
   CREATE INDEX banners_status ON banners(status);
   CREATE TABLE banner_stats (banner_id INTEGER NOT NULL REFERENCES banners(id) ON DELETE CASCADE, day TEXT NOT NULL, slot TEXT NOT NULL,
     views INTEGER NOT NULL DEFAULT 0, clicks INTEGER NOT NULL DEFAULT 0, PRIMARY KEY (banner_id, day, slot));`,
  `CREATE TABLE places (
     id INTEGER PRIMARY KEY, ext TEXT UNIQUE NOT NULL, source TEXT NOT NULL DEFAULT 'osm', cat TEXT NOT NULL, name TEXT NOT NULL,
     lat REAL NOT NULL, lon REAL NOT NULL, zona TEXT, addr TEXT, url TEXT, diet TEXT, updated_at INTEGER NOT NULL);
   CREATE INDEX places_cat ON places(cat);
   CREATE INDEX places_geo ON places(lat, lon);
   ALTER TABLE listings ADD COLUMN lat REAL;
   ALTER TABLE listings ADD COLUMN lon REAL;`,
  `CREATE TABLE watches (
     id INTEGER PRIMARY KEY, token TEXT NOT NULL, listing_id INTEGER NOT NULL, name TEXT, whatsapp TEXT, email TEXT,
     price REAL, status TEXT, active INTEGER NOT NULL DEFAULT 1, created_at INTEGER NOT NULL, UNIQUE (token, listing_id));
   CREATE INDEX watches_listing ON watches(listing_id);
   CREATE TABLE watch_events (id INTEGER PRIMARY KEY, watch_id INTEGER NOT NULL REFERENCES watches(id) ON DELETE CASCADE, kind TEXT NOT NULL,
     old_price REAL, new_price REAL, ts INTEGER NOT NULL, sent_at INTEGER);`,
  `ALTER TABLE listings ADD COLUMN attrs TEXT;`,
  `CREATE TABLE mail_log (id INTEGER PRIMARY KEY, ts INTEGER NOT NULL, to_addr TEXT NOT NULL, subject TEXT NOT NULL, kind TEXT NOT NULL,
     ref TEXT, status TEXT NOT NULL, error TEXT);
   CREATE UNIQUE INDEX mail_log_ref ON mail_log(kind, ref) WHERE ref IS NOT NULL AND status = 'enviado';`,
  `CREATE TABLE contact_people (id INTEGER PRIMARY KEY, contact_id INTEGER NOT NULL REFERENCES contacts(id) ON DELETE CASCADE,
     role TEXT NOT NULL DEFAULT 'otro', name TEXT NOT NULL, whatsapp TEXT, email TEXT, birth TEXT, greet INTEGER NOT NULL DEFAULT 0,
     notes TEXT, created_at INTEGER NOT NULL);
   CREATE INDEX contact_people_c ON contact_people(contact_id);
   ALTER TABLE contacts ADD COLUMN extra TEXT NOT NULL DEFAULT '{}';`,
  `CREATE TABLE push_subs (id INTEGER PRIMARY KEY, endpoint TEXT UNIQUE NOT NULL, p256dh TEXT NOT NULL, auth TEXT NOT NULL,
     kind TEXT NOT NULL DEFAULT 'cliente', user_id INTEGER, business_id INTEGER, tokens TEXT NOT NULL DEFAULT '[]', zonas TEXT NOT NULL DEFAULT '[]',
     device TEXT, created_at INTEGER NOT NULL, last_ok INTEGER, fails INTEGER NOT NULL DEFAULT 0);
   CREATE TABLE push_campaigns (id INTEGER PRIMARY KEY, title TEXT NOT NULL, body TEXT, url TEXT, image TEXT, audience TEXT NOT NULL DEFAULT '{}',
     status TEXT NOT NULL DEFAULT 'enviada', targets INTEGER NOT NULL DEFAULT 0, sent INTEGER NOT NULL DEFAULT 0, failed INTEGER NOT NULL DEFAULT 0,
     received INTEGER NOT NULL DEFAULT 0, opened INTEGER NOT NULL DEFAULT 0, author TEXT, created_at INTEGER NOT NULL);
   CREATE TABLE push_sent (ref TEXT PRIMARY KEY, ts INTEGER NOT NULL);`,
  // Destacados: orden en la portada y el historial de quién destacó qué, cuándo y hasta cuándo.
  `ALTER TABLE listings ADD COLUMN featured_pos INTEGER;
   CREATE TABLE featured_log (id INTEGER PRIMARY KEY, listing_id INTEGER NOT NULL, business_id INTEGER, action TEXT NOT NULL,
     source TEXT NOT NULL, until INTEGER, author TEXT, ts INTEGER NOT NULL);
   CREATE INDEX featured_log_l ON featured_log(listing_id, ts);`,
  // Refresh: "subir al principio" de las más nuevas sin tocar la fecha real de publicación.
  `ALTER TABLE listings ADD COLUMN bumped_at INTEGER;
   ALTER TABLE businesses ADD COLUMN bump_credits INTEGER NOT NULL DEFAULT 0;
   CREATE TABLE bumps (id INTEGER PRIMARY KEY, business_id INTEGER NOT NULL REFERENCES businesses(id) ON DELETE CASCADE,
     listing_id INTEGER NOT NULL, source TEXT NOT NULL, ts INTEGER NOT NULL);
   CREATE INDEX bumps_biz ON bumps(business_id, ts);
   CREATE INDEX bumps_listing ON bumps(listing_id, ts);`,
  // Reseñas de propiedades: entran pendientes y se publican cuando las aprueba el super admin. El contacto nunca se muestra.
  `CREATE TABLE reviews (id INTEGER PRIMARY KEY, listing_id INTEGER NOT NULL REFERENCES listings(id) ON DELETE CASCADE,
     business_id INTEGER NOT NULL, stars INTEGER NOT NULL, name TEXT NOT NULL, contact TEXT, text TEXT NOT NULL,
     status TEXT NOT NULL DEFAULT 'pendiente', reply TEXT, ts INTEGER NOT NULL);
   CREATE INDEX reviews_l ON reviews(listing_id, status);
   CREATE INDEX reviews_b ON reviews(business_id, status);`,
  // Facturas electrónicas ARCA (una por cobro pagado) y avisos pausados por falta de pago del plan.
  `CREATE TABLE invoices (id INTEGER PRIMARY KEY, charge_id INTEGER UNIQUE NOT NULL, business_id INTEGER NOT NULL,
     tipo INTEGER NOT NULL, pv INTEGER NOT NULL, numero INTEGER, cae TEXT, cae_vto TEXT, total REAL NOT NULL,
     doc_tipo INTEGER NOT NULL, doc_nro TEXT NOT NULL, cond INTEGER NOT NULL, fecha TEXT, concept TEXT NOT NULL,
     status TEXT NOT NULL DEFAULT 'pendiente', error TEXT, tries INTEGER NOT NULL DEFAULT 0, token TEXT NOT NULL,
     prod INTEGER NOT NULL DEFAULT 1, created_at INTEGER NOT NULL, issued_at INTEGER);
   CREATE INDEX invoices_status ON invoices(status);
   CREATE INDEX invoices_biz ON invoices(business_id);
   ALTER TABLE listings ADD COLUMN paused_by TEXT;`,
  // Inmoya Gestión: administración de alquileres (propiedades administradas, personas, contratos, cuotas, impuestos y mensajes).
  // Las fechas van como texto AAAA-MM-DD (hora de Argentina) y los períodos como AAAA-MM.
  `ALTER TABLE businesses ADD COLUMN gestion_status TEXT;
   ALTER TABLE businesses ADD COLUMN gestion_until INTEGER;
   CREATE TABLE g_people (id INTEGER PRIMARY KEY, business_id INTEGER NOT NULL REFERENCES businesses(id) ON DELETE CASCADE,
     role TEXT NOT NULL DEFAULT 'inquilino', name TEXT NOT NULL, doc TEXT, cuit TEXT, whatsapp TEXT, email TEXT, address TEXT,
     notes TEXT, created_at INTEGER NOT NULL);
   CREATE INDEX g_people_b ON g_people(business_id, role);
   CREATE TABLE g_units (id INTEGER PRIMARY KEY, business_id INTEGER NOT NULL REFERENCES businesses(id) ON DELETE CASCADE,
     owner_id INTEGER REFERENCES g_people(id) ON DELETE SET NULL, listing_id INTEGER, name TEXT NOT NULL, tipo TEXT NOT NULL DEFAULT 'Depto',
     modalidad TEXT NOT NULL DEFAULT 'mensual', address TEXT, zona TEXT, notes TEXT, created_at INTEGER NOT NULL);
   CREATE INDEX g_units_b ON g_units(business_id);
   CREATE TABLE g_contracts (id INTEGER PRIMARY KEY, business_id INTEGER NOT NULL REFERENCES businesses(id) ON DELETE CASCADE,
     unit_id INTEGER NOT NULL REFERENCES g_units(id) ON DELETE CASCADE, tenant_id INTEGER REFERENCES g_people(id) ON DELETE SET NULL,
     guarantors TEXT NOT NULL DEFAULT '[]', start TEXT NOT NULL, end TEXT NOT NULL, rent REAL NOT NULL, currency TEXT NOT NULL DEFAULT 'ARS',
     deposit REAL NOT NULL DEFAULT 0, pay_day INTEGER NOT NULL DEFAULT 10, index_kind TEXT NOT NULL DEFAULT 'ipc', index_every INTEGER NOT NULL DEFAULT 3,
     index_pct REAL NOT NULL DEFAULT 0, last_adjust TEXT, commission REAL NOT NULL DEFAULT 0, status TEXT NOT NULL DEFAULT 'vigente',
     file TEXT, notes TEXT, created_at INTEGER NOT NULL);
   CREATE INDEX g_contracts_b ON g_contracts(business_id, status);
   CREATE TABLE g_rents (id INTEGER PRIMARY KEY, contract_id INTEGER NOT NULL REFERENCES g_contracts(id) ON DELETE CASCADE,
     business_id INTEGER NOT NULL, period TEXT NOT NULL, amount REAL NOT NULL, due TEXT NOT NULL, status TEXT NOT NULL DEFAULT 'pendiente',
     paid REAL NOT NULL DEFAULT 0, paid_at INTEGER, method TEXT, note TEXT, UNIQUE (contract_id, period));
   CREATE INDEX g_rents_b ON g_rents(business_id, period);
   CREATE TABLE g_adjustments (id INTEGER PRIMARY KEY, contract_id INTEGER NOT NULL REFERENCES g_contracts(id) ON DELETE CASCADE,
     date TEXT NOT NULL, from_amount REAL NOT NULL, to_amount REAL NOT NULL, pct REAL NOT NULL, index_kind TEXT NOT NULL, note TEXT, ts INTEGER NOT NULL);
   CREATE TABLE g_bills (id INTEGER PRIMARY KEY, business_id INTEGER NOT NULL REFERENCES businesses(id) ON DELETE CASCADE,
     unit_id INTEGER NOT NULL REFERENCES g_units(id) ON DELETE CASCADE, kind TEXT NOT NULL, period TEXT, amount REAL NOT NULL DEFAULT 0,
     due TEXT, payer TEXT NOT NULL DEFAULT 'inquilino', status TEXT NOT NULL DEFAULT 'pendiente', paid_at INTEGER, receipt TEXT, note TEXT,
     created_at INTEGER NOT NULL);
   CREATE INDEX g_bills_b ON g_bills(business_id, status);
   CREATE TABLE g_msgs (id INTEGER PRIMARY KEY, business_id INTEGER NOT NULL REFERENCES businesses(id) ON DELETE CASCADE,
     person_id INTEGER, contract_id INTEGER, kind TEXT NOT NULL, text TEXT NOT NULL, ts INTEGER NOT NULL);
   CREATE INDEX g_msgs_b ON g_msgs(business_id, ts);`,
  // Gestión, etapa 2: índices oficiales (IPC, ICL, CER, Casa Propia), plantillas de contrato, recibos numerados y liquidaciones.
  `CREATE TABLE g_index (kind TEXT NOT NULL, date TEXT NOT NULL, value REAL NOT NULL, source TEXT NOT NULL DEFAULT 'auto', PRIMARY KEY (kind, date));
   CREATE TABLE g_templates (id INTEGER PRIMARY KEY, business_id INTEGER NOT NULL REFERENCES businesses(id) ON DELETE CASCADE,
     name TEXT NOT NULL, body TEXT NOT NULL, created_at INTEGER NOT NULL, updated_at INTEGER NOT NULL);
   ALTER TABLE g_rents ADD COLUMN receipt_no INTEGER;
   CREATE TABLE g_settlements (id INTEGER PRIMARY KEY, business_id INTEGER NOT NULL REFERENCES businesses(id) ON DELETE CASCADE,
     owner_id INTEGER NOT NULL, period TEXT NOT NULL, income REAL NOT NULL, commission REAL NOT NULL, expenses REAL NOT NULL, total REAL NOT NULL,
     detail TEXT NOT NULL DEFAULT '{}', status TEXT NOT NULL DEFAULT 'pendiente', paid_at INTEGER, created_at INTEGER NOT NULL,
     UNIQUE (business_id, owner_id, period));`,
  // Gestión, etapa 3: link privado del inquilino (datos, garante, pagos), cobro por Mercado Pago de la inmobiliaria y reservas temporarias.
  `CREATE TABLE g_portal (token TEXT PRIMARY KEY, business_id INTEGER NOT NULL REFERENCES businesses(id) ON DELETE CASCADE,
     contract_id INTEGER NOT NULL REFERENCES g_contracts(id) ON DELETE CASCADE, person_id INTEGER, created_at INTEGER NOT NULL,
     filled_at INTEGER, seen_at INTEGER, own_guarantors TEXT NOT NULL DEFAULT '[]');
   CREATE UNIQUE INDEX g_portal_c ON g_portal(contract_id);
   ALTER TABLE businesses ADD COLUMN gestion_conf TEXT NOT NULL DEFAULT '{}';
   ALTER TABLE g_rents ADD COLUMN notified_at INTEGER;
   ALTER TABLE g_rents ADD COLUMN mp_payment TEXT;
   CREATE TABLE g_bookings (id INTEGER PRIMARY KEY, business_id INTEGER NOT NULL REFERENCES businesses(id) ON DELETE CASCADE,
     unit_id INTEGER NOT NULL REFERENCES g_units(id) ON DELETE CASCADE, guest TEXT NOT NULL, guest_wa TEXT, guests INTEGER NOT NULL DEFAULT 1,
     start TEXT NOT NULL, end TEXT NOT NULL, amount REAL NOT NULL DEFAULT 0, currency TEXT NOT NULL DEFAULT 'ARS', paid REAL NOT NULL DEFAULT 0,
     channel TEXT NOT NULL DEFAULT 'directo', status TEXT NOT NULL DEFAULT 'confirmada', notes TEXT, created_at INTEGER NOT NULL);
   CREATE INDEX g_bookings_u ON g_bookings(unit_id, start);`,
  // Bonificaciones y canjes del canon: lo que no se cobró en plata, mes a mes.
  `CREATE TABLE bonus_log (id INTEGER PRIMARY KEY, business_id INTEGER NOT NULL, period TEXT NOT NULL, plan TEXT, list_price INTEGER NOT NULL DEFAULT 0,
     cash INTEGER NOT NULL DEFAULT 0, canje INTEGER NOT NULL DEFAULT 0, why TEXT, ts INTEGER NOT NULL);
   CREATE INDEX bonus_log_b ON bonus_log(business_id, period);`,
  // Tasación online: pedidos de dueños que quieren que una inmobiliaria de la zona les tase.
  `CREATE TABLE tasaciones (id INTEGER PRIMARY KEY, op TEXT NOT NULL, tipo TEXT NOT NULL, zona TEXT NOT NULL, barrio TEXT, m2 REAL, dorms INTEGER,
     est_low REAL, est_high REAL, currency TEXT, name TEXT NOT NULL, contact TEXT NOT NULL, note TEXT, ts INTEGER NOT NULL);
   CREATE INDEX tasaciones_zona ON tasaciones(zona, ts);`,
  // Gestión: gastos por categoría, también cargados por el inquilino (quedan para aprobar).
  `ALTER TABLE g_bills ADD COLUMN category TEXT NOT NULL DEFAULT 'otros';
   ALTER TABLE g_bills ADD COLUMN source TEXT NOT NULL DEFAULT 'admin';
   ALTER TABLE g_bills ADD COLUMN approval TEXT NOT NULL DEFAULT 'aprobado';
   ALTER TABLE g_bills ADD COLUMN contract_id INTEGER;
   ALTER TABLE g_bills ADD COLUMN review_note TEXT;
   UPDATE g_bills SET category = CASE WHEN kind IN ('municipal','rentas') THEN 'impuestos' WHEN kind IN ('agua','luz','gas','internet') THEN 'servicios'
     WHEN kind IN ('expensas','seguro') THEN 'gastos' ELSE 'otros' END;
   CREATE INDEX g_bills_ap ON g_bills(business_id, approval);
   CREATE TABLE g_reports (token TEXT PRIMARY KEY, business_id INTEGER NOT NULL REFERENCES businesses(id) ON DELETE CASCADE,
     kind TEXT NOT NULL, person_id INTEGER NOT NULL, period TEXT NOT NULL, created_at INTEGER NOT NULL, sent_at INTEGER, seen_at INTEGER,
     UNIQUE (business_id, kind, person_id, period));`,
  // Gestión: vincular personas (copropietarios, inquilinos, garantes, encargados, etc.) con propiedades.
  `CREATE TABLE g_links (id INTEGER PRIMARY KEY, business_id INTEGER NOT NULL REFERENCES businesses(id) ON DELETE CASCADE,
     unit_id INTEGER NOT NULL REFERENCES g_units(id) ON DELETE CASCADE, person_id INTEGER NOT NULL REFERENCES g_people(id) ON DELETE CASCADE,
     role TEXT NOT NULL, note TEXT, created_at INTEGER NOT NULL, UNIQUE (unit_id, person_id, role));
   CREATE INDEX g_links_p ON g_links(person_id);`,
  // Opiniones de inmoya (del sitio, no de una propiedad): las deja quien compró, vendió, alquiló, publicó…
  // Entran pendientes y se publican cuando las aprueba el super admin. El contacto nunca se muestra.
  `CREATE TABLE site_reviews (id INTEGER PRIMARY KEY, stars INTEGER NOT NULL, name TEXT NOT NULL, contact TEXT,
     did TEXT NOT NULL, place TEXT, text TEXT NOT NULL, user_id INTEGER REFERENCES users(id) ON DELETE SET NULL,
     status TEXT NOT NULL DEFAULT 'pendiente', reply TEXT, ts INTEGER NOT NULL, published_at INTEGER);
   CREATE INDEX site_reviews_s ON site_reviews(status, ts);`,
  // Importador: el super admin lo prende o apaga por negocio, y cada importación guarda la aceptación de responsabilidad.
  `ALTER TABLE businesses ADD COLUMN import_off INTEGER NOT NULL DEFAULT 0;
   CREATE TABLE import_consents (id INTEGER PRIMARY KEY, business_id INTEGER NOT NULL REFERENCES businesses(id) ON DELETE CASCADE,
     user_id INTEGER NOT NULL, method TEXT NOT NULL, version TEXT NOT NULL, text TEXT NOT NULL, ip TEXT, ts INTEGER NOT NULL);
   CREATE INDEX import_consents_b ON import_consents(business_id, ts);`,
  // Fotos importadas de portales que ponen su marca de agua: quedan en pausa (no se publican) hasta que la inmobiliaria decida.
  `ALTER TABLE listings ADD COLUMN photos_held TEXT NOT NULL DEFAULT '[]';`,
  // Envíos de mail del super admin: un mensaje propio a todos o a un grupo, en tandas, con baja y historial.
  `CREATE TABLE mail_campaigns (id INTEGER PRIMARY KEY, subject TEXT NOT NULL, title TEXT NOT NULL, body TEXT NOT NULL,
     button_label TEXT, button_url TEXT, audience TEXT NOT NULL DEFAULT '{}', status TEXT NOT NULL DEFAULT 'borrador',
     targets INTEGER NOT NULL DEFAULT 0, sent INTEGER NOT NULL DEFAULT 0, failed INTEGER NOT NULL DEFAULT 0, skipped INTEGER NOT NULL DEFAULT 0,
     author TEXT, created_at INTEGER NOT NULL, started_at INTEGER, finished_at INTEGER);
   CREATE TABLE mail_campaign_to (campaign_id INTEGER NOT NULL REFERENCES mail_campaigns(id) ON DELETE CASCADE, email TEXT NOT NULL,
     name TEXT, grp TEXT, status TEXT NOT NULL DEFAULT 'pendiente', error TEXT, ts INTEGER, PRIMARY KEY (campaign_id, email));
   CREATE INDEX mail_campaign_to_s ON mail_campaign_to(campaign_id, status);
   CREATE TABLE mail_optout (email TEXT PRIMARY KEY, ts INTEGER NOT NULL, source TEXT);`,
  // Datos de cada foto: portada y, más adelante, el espacio (living, cocina…). Clave = la foto.
  `ALTER TABLE listings ADD COLUMN photo_meta TEXT;`,
  // Historial de cambios a una propiedad hechos por el super admin (desde su panel o entrando como el negocio).
  `CREATE TABLE listing_edits (id INTEGER PRIMARY KEY, listing_id INTEGER NOT NULL REFERENCES listings(id) ON DELETE CASCADE, business_id INTEGER,
     user_id INTEGER, author TEXT, by_admin INTEGER NOT NULL DEFAULT 1, fields TEXT NOT NULL DEFAULT '[]', ts INTEGER NOT NULL);
   CREATE INDEX listing_edits_l ON listing_edits(listing_id, ts);`,
  // Varios administradores por negocio: además del dueño de la cuenta, otras personas entran con su mail y su contraseña.
  `CREATE TABLE business_admins (business_id INTEGER NOT NULL REFERENCES businesses(id) ON DELETE CASCADE,
     user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE, added_by INTEGER, created_at INTEGER NOT NULL,
     PRIMARY KEY (business_id, user_id));
   CREATE INDEX business_admins_u ON business_admins(user_id);`,
  // Pela (21/12): muchos menos refresh. Básico y Pro 5 por mes, Full e Inmo 10 (se siguen editando en Planes y precios).
  `UPDATE settings SET value = (
     SELECT json_group_array(json(CASE json_extract(j.value, '$.id')
       WHEN 'basico' THEN json_set(j.value, '$.refresh', 5) WHEN 'pro' THEN json_set(j.value, '$.refresh', 5)
       WHEN 'full' THEN json_set(j.value, '$.refresh', 10) WHEN 'inmo' THEN json_set(j.value, '$.refresh', 10)
       ELSE j.value END)) FROM json_each(settings.value) j)
   WHERE key = 'plans' AND json_valid(value) AND json_type(value) = 'array';`,
  // Avisos borrados: se guarda un resumen (sin fotos ni datos de contacto) para el historial de precios del mercado.
  `CREATE TABLE listing_archive (id INTEGER PRIMARY KEY, business_id INTEGER, op TEXT, tipo TEXT, zona TEXT, barrio TEXT, lat REAL, lon REAL,
     price REAL, currency TEXT, m2 REAL, m2t REAL, dorms INTEGER, cochera INTEGER, status TEXT, created_at INTEGER, published_at INTEGER, deleted_at INTEGER NOT NULL, deleted_by TEXT);
   CREATE INDEX listing_archive_z ON listing_archive(zona, op, deleted_at);`,
  // Historial de precios de cada aviso (para el asistente de tasación). Lo llenan solos estos disparadores.
  `CREATE TABLE listing_prices (id INTEGER PRIMARY KEY, listing_id INTEGER NOT NULL, price REAL NOT NULL, currency TEXT NOT NULL, ts INTEGER NOT NULL);
   CREATE INDEX listing_prices_l ON listing_prices(listing_id, ts);
   INSERT INTO listing_prices (listing_id, price, currency, ts) SELECT id, price, currency, COALESCE(published_at, created_at) FROM listings WHERE price > 0;
   CREATE TRIGGER listing_prices_ins AFTER INSERT ON listings WHEN NEW.price > 0 BEGIN
     INSERT INTO listing_prices (listing_id, price, currency, ts) VALUES (NEW.id, NEW.price, NEW.currency, CAST(strftime('%s','now') AS INTEGER) * 1000);
   END;
   CREATE TRIGGER listing_prices_upd AFTER UPDATE OF price, currency ON listings WHEN NEW.price > 0 AND (NEW.price != OLD.price OR NEW.currency != OLD.currency) BEGIN
     INSERT INTO listing_prices (listing_id, price, currency, ts) VALUES (NEW.id, NEW.price, NEW.currency, CAST(strftime('%s','now') AS INTEGER) * 1000);
   END;`,
];

function seedRegions(db: DatabaseSync) {
  const has = db.prepare('SELECT COUNT(*) n FROM regions').get() as { n: number };
  if (has.n) return;
  const ins = db.prepare('INSERT INTO regions (parent_id, level, slug, name, status, currency, sort) VALUES (?,?,?,?,?,?,?)');
  COUNTRIES.forEach((c, ci) => {
    const anyLive = c.provinces.some((p) => p.regions.some((r) => r.live));
    const cid = Number(ins.run(null, 'country', c.code, c.name, anyLive ? 'activa' : 'pronto', c.currency + (c.usdCommon ? ' / USD' : ''), ci).lastInsertRowid);
    c.provinces.forEach((p, pi) => {
      const live = p.regions.some((r) => r.live);
      const pid = Number(ins.run(cid, 'province', p.slug, p.name, live ? 'activa' : 'pronto', null, pi).lastInsertRowid);
      p.regions.forEach((r, ri) => ins.run(pid, 'region', r.slug, r.name, r.live ? 'activa' : 'pronto', null, ri));
    });
  });
}

function open() {
  fs.mkdirSync(UPLOAD_DIR, { recursive: true });
  const db = new DatabaseSync(path.join(/*turbopackIgnore: true*/ DATA_DIR, 'inmoya.db'));
  // Primero la espera: si otro proceso tiene la base tomada (build en paralelo), espera en vez de fallar.
  db.exec('PRAGMA busy_timeout = 15000;');
  db.exec('PRAGMA journal_mode = WAL; PRAGMA foreign_keys = ON;');
  const ver = () => (db.prepare('PRAGMA user_version').get() as { user_version: number }).user_version;
  for (let i = ver(); i < MIGRATIONS.length; i++) {
    // IMMEDIATE toma el lock antes de leer: si otro proceso ya migró (build en paralelo, dos workers), no se repite.
    db.exec('BEGIN IMMEDIATE');
    try {
      if (ver() > i) { db.exec('COMMIT'); continue; }
      db.exec(MIGRATIONS[i]);
      db.exec(`PRAGMA user_version = ${i + 1}`);
      db.exec('COMMIT');
    } catch (e) {
      db.exec('ROLLBACK');
      throw e;
    }
  }
  seedRegions(db);
  return db;
}

export function db() {
  if (!g.__iydb) g.__iydb = open();
  return g.__iydb;
}

export const now = () => Date.now();

export function tx<T>(fn: () => T): T {
  const d = db();
  d.exec('BEGIN');
  try {
    const r = fn();
    d.exec('COMMIT');
    return r;
  } catch (e) {
    d.exec('ROLLBACK');
    throw e;
  }
}

export function getSetting<T>(key: string, fallback: T): T {
  const r = db().prepare('SELECT value FROM settings WHERE key = ?').get(key) as { value: string } | undefined;
  if (!r) return fallback;
  try {
    return JSON.parse(r.value) as T;
  } catch {
    return fallback;
  }
}

export function setSetting(key: string, value: unknown) {
  db().prepare('INSERT INTO settings (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value').run(key, JSON.stringify(value));
}

export const slugify = (s: string) =>
  s.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^a-z0-9]+/g, '-').replace(/(^-|-$)/g, '').slice(0, 60) || 'negocio';
