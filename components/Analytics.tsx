'use client';
import { usePathname } from 'next/navigation';
import { useEffect } from 'react';
import { installTracking, pageview } from '@/lib/track';

export function Analytics() {
  const path = usePathname();
  useEffect(() => {
    installTracking();
  }, []);
  useEffect(() => {
    pageview(path);
  }, [path]);
  return null;
}
