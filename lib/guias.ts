// Guías de barrios ("Vivir en Chacras"): texto propio que se edita desde Super admin > Contenido.
export type Guia = { intro: string; puntos: string };
export type Guias = Partial<Record<string, Guia>>;
