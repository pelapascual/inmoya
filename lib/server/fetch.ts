import 'server-only';
import dns from 'node:dns/promises';
import net from 'node:net';

// Pedidos a sitios externos (importar avisos y feeds) sin dejar que apunten a la red interna del server.
function privateIp(ip: string): boolean {
  if (net.isIPv4(ip)) {
    const [a, b] = ip.split('.').map(Number);
    return a === 10 || a === 127 || a === 0 || (a === 169 && b === 254) || (a === 172 && b >= 16 && b <= 31) || (a === 192 && b === 168) || (a === 100 && b >= 64 && b <= 127) || a >= 224;
  }
  const v = ip.toLowerCase();
  return v === '::1' || v === '::' || v.startsWith('fc') || v.startsWith('fd') || v.startsWith('fe80') || v.startsWith('::ffff:') && privateIp(v.slice(7));
}

export async function safeFetch(url: string, opts: { maxBytes?: number; accept?: string; timeoutMs?: number } = {}) {
  let u: URL;
  try {
    u = new URL(url);
  } catch {
    return null;
  }
  for (let hop = 0; hop < 4; hop++) {
    if (!/^https?:$/.test(u.protocol) || u.username || u.password) return null;
    const host = u.hostname.replace(/^\[|\]$/g, '');
    const ips = net.isIP(host) ? [host] : await dns.lookup(host, { all: true }).then((r) => r.map((x) => x.address)).catch(() => []);
    if (!ips.length || ips.some(privateIp)) return null;
    const ctrl = new AbortController();
    const t = setTimeout(() => ctrl.abort(), opts.timeoutMs ?? 15000);
    try {
      const res = await fetch(u, {
        redirect: 'manual',
        signal: ctrl.signal,
        headers: { 'user-agent': 'Mozilla/5.0 (compatible; inmoya-importador/1.0)', accept: opts.accept ?? 'text/html,application/xml,text/csv,*/*', 'accept-language': 'es-AR,es' },
      });
      if (res.status >= 300 && res.status < 400 && res.headers.get('location')) {
        u = new URL(res.headers.get('location')!, u);
        continue;
      }
      if (!res.ok || !res.body) return null;
      const max = opts.maxBytes ?? 5e6;
      const chunks: Uint8Array[] = [];
      let n = 0;
      const reader = res.body.getReader();
      for (;;) {
        const { done, value } = await reader.read();
        if (done) break;
        n += value.length;
        if (n > max) {
          ctrl.abort();
          return null;
        }
        chunks.push(value);
      }
      return { body: Buffer.concat(chunks), type: res.headers.get('content-type') ?? '', url: u.toString() };
    } catch {
      return null;
    } finally {
      clearTimeout(t);
    }
  }
  return null;
}
