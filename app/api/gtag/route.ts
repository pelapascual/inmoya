import { googleCfg } from '@/lib/server/google';

// Script chiquito que enciende Google Analytics 4 solo si cargaste el ID de medición en
// Super admin → Google. Así el resto del sitio sigue siendo estático y rápido.
export const dynamic = 'force-dynamic';

export function GET() {
  const id = googleCfg().gaMeasurement;
  const js = id
    ? `(function(){if(/^\\/(panel|admin|entrar|sumate)(\\/|$)/.test(location.pathname))return;var s=document.createElement('script');s.async=1;s.src='https://www.googletagmanager.com/gtag/js?id=${id}';document.head.appendChild(s);window.dataLayer=window.dataLayer||[];window.gtag=function(){dataLayer.push(arguments)};gtag('js',new Date());gtag('config','${id}',{allow_google_signals:false,allow_ad_personalization_signals:false});})();`
    : '';
  return new Response(js, { headers: { 'content-type': 'text/javascript; charset=utf-8', 'cache-control': 'public, max-age=300' } });
}
