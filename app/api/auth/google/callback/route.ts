import { SITE_URL } from '@/lib/seo';
import { NextRequest, NextResponse } from 'next/server';
import { db, now } from '@/lib/server/db';
import { businessOf, isAdminEmail, startSession } from '@/lib/server/auth';
import { touchContact } from '@/lib/server/crm';
import { avisar } from '@/lib/server/avisos';

export async function GET(req: NextRequest) {
  const fail = () => NextResponse.redirect(new URL('/entrar?e=google', SITE_URL));
  const saved = (() => {
    try {
      return JSON.parse(req.cookies.get('iy_g')?.value || '') as { state: string; next: string };
    } catch {
      return null;
    }
  })();
  const code = req.nextUrl.searchParams.get('code');
  if (!saved || !code || req.nextUrl.searchParams.get('state') !== saved.state) return fail();
  const origin = SITE_URL;
  const tok = await fetch('https://oauth2.googleapis.com/token', {
    method: 'POST',
    headers: { 'content-type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({
      code, client_id: process.env.GOOGLE_CLIENT_ID!, client_secret: process.env.GOOGLE_CLIENT_SECRET!,
      redirect_uri: `${origin}/api/auth/google/callback`, grant_type: 'authorization_code',
    }),
  }).then((r) => (r.ok ? r.json() : null)).catch(() => null);
  if (!tok?.access_token) return fail();
  const info = await fetch('https://openidconnect.googleapis.com/v1/userinfo', { headers: { authorization: `Bearer ${tok.access_token}` } })
    .then((r) => (r.ok ? r.json() : null)).catch(() => null);
  if (!info?.sub || !info.email || info.email_verified === false) return fail();
  const email = String(info.email).toLowerCase();
  let u = db().prepare('SELECT id FROM users WHERE google_sub = ? OR email = ?').get(info.sub, email) as { id: number } | undefined;
  if (u) db().prepare('UPDATE users SET google_sub = ?, name = COALESCE(name, ?) WHERE id = ?').run(info.sub, info.name ?? null, u.id);
  else {
    u = { id: Number(db().prepare('INSERT INTO users (email, name, google_sub, role, created_at) VALUES (?,?,?,?,?)')
      .run(email, info.name ?? null, info.sub, isAdminEmail(email) ? 'admin' : 'user', now()).lastInsertRowid) };
    if (!isAdminEmail(email)) {
      touchContact({ name: info.name ?? null, email, source: 'registro' });
      avisar({
        kind: 'aviso_cuenta', ref: String(u.id),
        subject: `Cuenta nueva: ${info.name || email}`,
        title: 'Alguien creó una cuenta con Google',
        intro: `${info.name ? `${info.name}\n` : ''}Mail: ${email}\nTodavía no completó el alta de un negocio.`,
        button: 'Verlo en el CRM', path: '/admin/crm',
      });
    }
  }
  await startSession(u.id);
  const next = /^\/(panel|admin|sumate)/.test(saved.next) ? saved.next : businessOf(u.id) ? '/panel' : isAdminEmail(email) ? '/admin' : '/sumate';
  const res = NextResponse.redirect(new URL(next, origin));
  res.cookies.delete('iy_g');
  return res;
}
