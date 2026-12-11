import { RegionHome } from '@/components/home/RegionHome';
import { DEFAULT_REGION, findRegion } from '@/lib/geo';

export default function Home() {
  const r = findRegion(DEFAULT_REGION.country, DEFAULT_REGION.province, DEFAULT_REGION.region)!;
  return <RegionHome regionName={r.region.name} countryName={r.country.name} />;
}
