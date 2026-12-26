'use client';

import { useState, type ReactNode } from 'react';

/**
 * Фото организатора. Если оно не загрузилось, вместо значка битой картинки
 * показываем запасную обложку.
 */
export function CoverPhoto({ src, whole = false, fallback }: { src: string; whole?: boolean; fallback: ReactNode }) {
  const [broken, setBroken] = useState<string | null>(null);
  if (broken === src) return fallback;

  const fail = () => setBroken(src);
  // Картинка могла упасть до гидратации — тогда onError уже не придёт
  const check = (node: HTMLImageElement | null) => {
    if (node?.complete && node.naturalWidth === 0 && node.loading !== 'lazy') fail();
  };

  if (whole) {
    return (
      <>
        {/* eslint-disable-next-line @next/next/no-img-element -- размытая подложка из того же фото */}
        <img src={src} alt="" aria-hidden className="absolute inset-0 h-full w-full scale-110 bg-surface-2 object-cover opacity-70 blur-2xl" />
        {/* eslint-disable-next-line @next/next/no-img-element -- обложки из Supabase Storage, размеры задаёт контейнер */}
        <img ref={check} src={src} alt="" onError={fail} className="relative h-full w-full object-contain" />
      </>
    );
  }
  return (
    // eslint-disable-next-line @next/next/no-img-element -- обложки из Supabase Storage, размеры задаёт контейнер
    <img src={src} alt="" loading="lazy" decoding="async" onError={fail} className="aj-zoom h-full w-full bg-surface-2 object-cover" />
  );
}
