import 'server-only';
import { getSetting } from './db';
import { currentSeason, SEASON_DEFAULT, type SeasonConfig } from '@/lib/seasons';

export const seasonConfig = () => ({ ...SEASON_DEFAULT, ...getSetting<Partial<SeasonConfig>>('temporada', {}) });
export const activeSeason = () => currentSeason(seasonConfig(), new Date(Date.now() - 3 * 36e5));
