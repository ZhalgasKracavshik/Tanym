'use client';

import { useEffect, useState } from 'react';

/**
 * Листают вниз (true) или вверх (false).
 *
 * Меняется только после заметного хода пальца, иначе панель мигала бы от
 * каждого подрагивания. Наверху страницы и у самого низа всегда false:
 * там человек уже выбирает, куда идти дальше.
 */
export function useScrolledDown(threshold = 24): boolean {
  const [down, setDown] = useState(false);

  useEffect(() => {
    let anchor = window.scrollY;
    let last = window.scrollY;
    let value = false;

    const onScroll = () => {
      const y = window.scrollY;
      const max = document.documentElement.scrollHeight - window.innerHeight;
      // Направление сменилось: ход считается заново от этой точки.
      if (y > last !== last > anchor) anchor = last;
      last = y;
      const edge = y < 80 || y > max - 60;
      const next = edge ? false : y - anchor > threshold ? true : anchor - y > threshold ? false : value;
      if (next !== value) {
        value = next;
        setDown(next);
      }
    };
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, [threshold]);

  return down;
}
