import 'server-only';
import { getSetting } from './db';
import { mergeHome, type HomeContent } from '@/lib/home-content';

export const getHomeContent = () => mergeHome(getSetting<Partial<HomeContent> | null>('home_content', null));
