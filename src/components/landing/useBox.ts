import { useEffect, useState, type RefObject } from 'react';

/** Размер блока в пикселях, пока он меняется. null — ещё не измерен. */
export function useBox(ref: RefObject<HTMLElement | null>): { w: number; h: number } | null {
  const [box, setBox] = useState<{ w: number; h: number } | null>(null);
  useEffect(() => {
    const node = ref.current;
    if (!node) return;
    const watcher = new ResizeObserver(() => {
      const next = { w: node.clientWidth, h: node.clientHeight };
      setBox((was) => (was && was.w === next.w && was.h === next.h ? was : next));
    });
    watcher.observe(node);
    return () => watcher.disconnect();
  }, [ref]);
  return box;
}
