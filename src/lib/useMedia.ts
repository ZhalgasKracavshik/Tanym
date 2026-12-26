'use client';

import { useCallback, useSyncExternalStore } from 'react';

/** Совпадает ли медиазапрос. На сервере — всегда нет. */
export function useMedia(query: string): boolean {
  const subscribe = useCallback(
    (listener: () => void) => {
      const media = window.matchMedia(query);
      media.addEventListener('change', listener);
      return () => media.removeEventListener('change', listener);
    },
    [query],
  );
  return useSyncExternalStore(subscribe, () => window.matchMedia(query).matches, () => false);
}

/** Узкий экран: окна открываются шторкой снизу. */
export const PHONE = '(max-width: 639px)';
