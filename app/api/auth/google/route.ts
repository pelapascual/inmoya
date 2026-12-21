import { SITE_URL } from '@/lib/seo';
import crypto from 'node:crypto';
import { NextRequest, NextResponse } from 'next/server';

// Ingreso con Google (OAuth). Se activa cargando GOOGLE_CLIENT_ID y GOOGLE_CLIENT_SECRET en el server.
export function GET(req: NextRequest) {
  const id = process.env.GOOGLE_CLIENT_ID;
  if (!id) return NextResponse.redirect(new URL('/entrar?e=google', SITE_URL));
  const state = crypto.randomBytes(16).toString('hex');
  const next = req.nextUrl.searchParams.get('next') || '';
  const origin = SITE_URL;
  const url = new URL('https://accounts.google.com/o/oauth2/v2/auth');
  url.search = new URLSearchParams({
    client_id: id, redirect_uri: `${origin}/api/auth/google/callback`, response_type: 'code',
    scope: 'openid email profile', state, prompt: 'select_account',
  }).toString();
  const res = NextResponse.redirect(url);
  res.cookies.set('iy_g', JSON.stringify({ state, next }), { httpOnly: true, sameSite: 'lax', path: '/', maxAge: 600, secure: origin.startsWith('https') });
  return res;
}
