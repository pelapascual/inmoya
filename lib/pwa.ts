// La app de inmoya es una sola, con tres modos (Buscar, Publicar y Gestión): ver lib/modos.ts.
// Abre en /abrir, que lleva al último modo usado. Los manifiestos de Negocios y Gestión quedan solo para
// quienes ya instalaron esas apps antes de la unificación: siguen andando igual, pero ya no se ofrecen.
type Manifest = Record<string, unknown>;

const base = {
  lang: 'es-AR',
  dir: 'ltr',
  display: 'standalone',
  display_override: ['standalone', 'minimal-ui'],
  orientation: 'portrait',
  background_color: '#17153b',
  theme_color: '#17153b',
  categories: ['lifestyle', 'business'],
};

export const clientManifest: Manifest = {
  ...base,
  id: '/',
  name: 'inmoya',
  short_name: 'inmoya',
  description: 'Buscá propiedades y servicios de tu zona. Si tenés negocio, publicá tus avisos y administrá tus alquileres desde la misma app.',
  start_url: '/abrir?app=1',
  scope: '/',
  icons: [
    { src: '/icons/app-192.png', sizes: '192x192', type: 'image/png', purpose: 'any' },
    { src: '/icons/app-512.png', sizes: '512x512', type: 'image/png', purpose: 'any' },
    { src: '/icons/app-mask-192.png', sizes: '192x192', type: 'image/png', purpose: 'maskable' },
    { src: '/icons/app-mask-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
  ],
  shortcuts: [
    { name: 'Buscá tu casa', url: '/busca-tu-casa?app=1', icons: [{ src: '/icons/app-192.png', sizes: '192x192' }] },
    { name: 'Comprar', url: '/buscar?op=venta&app=1', icons: [{ src: '/icons/app-192.png', sizes: '192x192' }] },
    { name: 'Alquilar', url: '/buscar?op=alquiler&app=1', icons: [{ src: '/icons/app-192.png', sizes: '192x192' }] },
  ],
};

export const businessManifest: Manifest = {
  ...base,
  background_color: '#5ee0b5',
  id: '/negocios',
  name: 'inmoya Negocios',
  short_name: 'inmoya Neg.',
  description: 'Tu panel de inmoya: propiedades, consultas y estadísticas en el celu.',
  start_url: '/panel?app=1',
  scope: '/',
  icons: [
    { src: '/icons/neg-192.png', sizes: '192x192', type: 'image/png', purpose: 'any' },
    { src: '/icons/neg-512.png', sizes: '512x512', type: 'image/png', purpose: 'any' },
    { src: '/icons/neg-mask-192.png', sizes: '192x192', type: 'image/png', purpose: 'maskable' },
    { src: '/icons/neg-mask-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
  ],
  shortcuts: [
    { name: 'Cargar propiedad', url: '/panel/propiedades/nueva?app=1', icons: [{ src: '/icons/neg-96.png', sizes: '96x96' }] },
    { name: 'Consultas', url: '/panel/consultas?app=1', icons: [{ src: '/icons/neg-96.png', sizes: '96x96' }] },
    { name: 'Estadísticas', url: '/panel/estadisticas?app=1', icons: [{ src: '/icons/neg-96.png', sizes: '96x96' }] },
  ],
};

export const gestionManifest: Manifest = {
  ...base,
  background_color: '#ffc65c',
  id: '/gestion',
  name: 'inmoya Gestión',
  short_name: 'inmoya Gestión',
  description: 'Administrá tus alquileres: inquilinos, contratos, cobros, impuestos y mensajes.',
  start_url: '/gestion?app=1',
  scope: '/',
  categories: ['business', 'finance'],
  icons: [
    { src: '/icons/ges-192.png', sizes: '192x192', type: 'image/png', purpose: 'any' },
    { src: '/icons/ges-512.png', sizes: '512x512', type: 'image/png', purpose: 'any' },
    { src: '/icons/ges-mask-192.png', sizes: '192x192', type: 'image/png', purpose: 'maskable' },
    { src: '/icons/ges-mask-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
  ],
  shortcuts: [
    { name: 'Cobros del mes', url: '/gestion/cobros?app=1', icons: [{ src: '/icons/ges-96.png', sizes: '96x96' }] },
    { name: 'Impuestos y servicios', url: '/gestion/impuestos?app=1', icons: [{ src: '/icons/ges-96.png', sizes: '96x96' }] },
    { name: 'Contratos', url: '/gestion/contratos?app=1', icons: [{ src: '/icons/ges-96.png', sizes: '96x96' }] },
  ],
};
