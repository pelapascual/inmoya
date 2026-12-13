import 'server-only';
import { getSetting } from './db';
import { geoView, type GeoMap } from '@/lib/geo-state';

export const geoMap = () => getSetting<GeoMap>('geo_status', {});
import { setGeoHide } from '@/lib/data';

/** Lo apagado hoy. De paso lo deja fijo para lo que corre en el server (allProps, zonesOf). */
export const geoNow = () => {
  const v = geoView(geoMap());
  setGeoHide(v.offZones, v.offBarrios);
  return v;
};
