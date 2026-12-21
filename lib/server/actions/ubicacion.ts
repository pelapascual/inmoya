'use server';
import { currentUser } from '../auth';
import { geocodeText } from '../geocode';

/** Para el botón "Buscar la calle" del mapa al cargar un aviso. */
export async function buscarDireccion(calle: string, barrio: string, zona: string) {
  if (!(await currentUser())) return null;
  return geocodeText(String(calle).slice(0, 90), String(barrio).slice(0, 60), String(zona).slice(0, 30));
}
