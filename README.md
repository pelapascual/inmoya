# inmoya

Portal inmobiliario: todas las inmobiliarias de una región en un solo lugar, cada propiedad una sola vez,
con el precio del barrio al lado y sin avisos pagos colados en los resultados. Primera región: Gran Mendoza.

## Qué hay en esta versión

| Página | Ruta | Qué hace |
|---|---|---|
| Portada | `/` (y `/ar/mendoza/gran-mendoza`) | Mapa ilustrado a pantalla completa, el asistente **Moya** como entrada principal, destacados (marcados como publicidad), novedades, servicios, simulador de crédito y regiones. |
| Buscador | `/buscar` | Moya arriba, zonas en un toque y filtros completos como plan B (panel lateral). El estado vive en la URL: cualquier búsqueda se puede compartir. |
| Ficha | `/propiedad/[id-titulo-barrio]` | Portada tipo historias deslizables (foto, videos, barrio, números), precio en pesos y dólares, m² comparado, todas las inmobiliarias que la publican. Desde el buscador abre como ventana sin perder la búsqueda. |
| Buscá tu casa | `/busca-tu-casa` | Ordena propiedades y zonas por cuánto te simplifican la semana (trabajo, deporte, familia, zonas que te gustan). |
| Regiones | `/[país]/[provincia]/[región]` | Multizona. Las regiones que todavía no tienen propiedades muestran "muy pronto". |

Datos: 63 propiedades **de ejemplo** en 7 zonas (`lib/props-data.ts`).

## Decisiones técnicas

- **Next.js 16 (App Router)**, todo lo posible renderizado en el servidor y prerenderizado como HTML estático. La portada pesa ~285 KB en total. Lighthouse local: 99 de rendimiento en compu y 93 en celular simulado.
- **Sin fotos pesadas mientras tanto:** las zonas se dibujan en SVG (casi cero bytes). Las fotos de las inmobiliarias van a pasar por el optimizador de imágenes (AVIF/WebP, tamaño justo para cada pantalla, carga diferida y CDN, ver `next.config.ts`).
- **Videos, reels, Instagram y 360 siempre embebidos desde afuera** (`lib/media.ts`, `components/ExternalMedia.tsx`). Guardamos solo el link; el reproductor externo se carga recién cuando la persona toca play. YouTube usa el dominio sin cookies.
- **Asistente Ya** (`components/ya/`): se descarga recién cuando alguien lo abre. Entiende texto libre simple ("casa 3 dorm en Godoy Cruz hasta 150 mil dólares") y filtra el listado en vivo.
- **Medición propia** (`lib/track.ts` + `app/api/track`): visitas, tiempo visible real, profundidad de scroll y clics en todo lo que tenga `data-track` (con `data-prop` para atribuirlo a una propiedad). Sin cookies ni librerías de terceros, eventos agrupados con `sendBeacon`. El lugar (país, provincia, ciudad) se toma de los encabezados de Cloudflare (o de Vercel si se usara) sin guardar la IP. Por ahora los eventos van al log; el próximo paso es guardarlos en la base para los paneles de cada inmobiliaria.
- **Multizona** (`lib/geo.ts`): país › provincia › región › zona › barrio, con moneda y formato por país.

## Próximos pasos

1. Publicarlo en el servidor propio (ver «Publicar en servidor propio»).
2. Base de datos con soporte geográfico (Supabase: Postgres + PostGIS + almacenamiento de fotos) para propiedades, inmobiliarias y eventos.
3. Registro de inmobiliarias, panel con estadísticas y carga de propiedades (links de videos e Instagram incluidos).
4. Importación desde los sistemas que ya usan las inmobiliarias (feeds XML/CSV).

## Desarrollo

```bash
npm install
npm run dev      # http://localhost:3000
npm run build && npm start
```

## Publicar en servidor propio (sin Vercel)

El sitio se compila como servidor Node autónomo (`output: 'standalone'`). La optimización de imágenes (AVIF/WebP en varios tamaños) la hace el propio server con `sharp`, no depende de Vercel. Recomendado: poner Cloudflare gratis delante (CDN, HTTPS, caché) y activar *Rules → Managed Transforms → Add visitor location headers* para que las estadísticas tengan país, provincia y ciudad.

**Hosting con cPanel (ej. Duplika) con "Setup Node.js App":**

1. `./deploy/empaquetar-cpanel.sh` → genera `dist/inmoya-cpanel.zip` (compilar en Linux x64).
2. En cPanel: Administrador de archivos → subir el zip a la carpeta de la app (ej. `~/inmoya`) y extraer.
3. Setup Node.js App → Create application: Node 22 o 24, *Application root* `inmoya`, dominio, *Startup file* `app.js`, modo production. Start.
4. Para actualizar: subir el zip nuevo, extraer encima y *Restart*.

**VPS con Docker:** `DOMINIO=inmoya.com.ar docker compose -f deploy/docker-compose.yml up -d --build` (incluye Caddy con HTTPS automático). Actualizar: `deploy/actualizar.sh`.

**VPS sin Docker:** `npm ci && npm run build`, copiar `public` y `.next/static` dentro de `.next/standalone`, y usar `deploy/inmoya.service` (systemd) + `deploy/nginx.conf`.
