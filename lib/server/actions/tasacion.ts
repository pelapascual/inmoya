'use server';
import { redirect } from 'next/navigation';
import { db, now } from '../db';

/** Pedido de tasación: lo ven las inmobiliarias de esa zona en su panel. */
export async function pedirTasacion(fd: FormData) {
  const g = (k: string, n = 200) => String(fd.get(k) ?? '').trim().slice(0, n);
  if (g('website')) return; // trampa para bots
  const name = g('name', 80), contact = g('contact', 120);
  const op = g('op') === 'alquiler' ? 'alquiler' : 'venta';
  const zona = g('zona', 40);
  if (!name || !contact || !zona) redirect(`/tasacion?${new URLSearchParams({ op, tipo: g('tipo'), zona, m2: g('m2') })}&err=1`);
  db().prepare('INSERT INTO tasaciones (op, tipo, zona, barrio, m2, dorms, est_low, est_high, currency, name, contact, note, ts) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?)').run(
    op, g('tipo', 30), zona, g('barrio', 80), Number(g('m2')) || 0, Number(g('dorms')) || 0, Number(g('low')) || null, Number(g('high')) || null, op === 'venta' ? 'USD' : 'ARS', name, contact, g('note', 600), now(),
  );
  redirect('/tasacion?ok=1');
}
