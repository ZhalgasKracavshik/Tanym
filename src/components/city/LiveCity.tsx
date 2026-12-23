'use client';

/**
 * Живой 3D-город внутри страницы: первый экран лендинга и карточка в кабинете.
 *
 * Сначала всегда видна готовая картинка (CityArt), 3D проявляется поверх неё,
 * когда браузер освободился. Сцена не запускается на телефонах, слабых
 * компьютерах, при экономии трафика и «уменьшить движение»: там остаётся
 * картинка, и страница ничего не теряет. За краем экрана рисование стоит.
 */

import { useEffect, useRef, useState } from 'react';
import { useResolvedTheme } from '@/components/Switches';
import type { CityScene, CityView } from '@/app/[lang]/city/scene';

function canRunLive(): boolean {
  const nav = navigator as Navigator & { connection?: { saveData?: boolean }; deviceMemory?: number };
  return (
    window.matchMedia('(min-width: 1024px) and (pointer: fine) and (prefers-reduced-motion: no-preference)').matches &&
    (nav.hardwareConcurrency ?? 2) >= 4 &&
    (nav.deviceMemory ?? 8) >= 4 &&
    !nav.connection?.saveData
  );
}

export function LiveCity({
  tiers,
  view,
  sway = 0.12,
  always = false,
  className = '',
}: {
  /** Уровни восьми участков, порядок как в lib/city.ts. */
  tiers: number[];
  view: CityView;
  /** Насколько город поворачивается вслед за курсором, радианы. */
  sway?: number;
  /** Свой город ученика показываем и на телефоне: картинкой его не заменить. */
  always?: boolean;
  className?: string;
}) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const scene = useRef<CityScene | null>(null);
  const [ready, setReady] = useState(false);
  const [theme] = useResolvedTheme();
  const night = theme === 'dark';
  const initial = useRef({ tiers, view, night });

  useEffect(() => {
    const node = canvas.current;
    if (!node || !(always || canRunLive())) return;
    let gone = false;
    let started = false;
    let visible = false;
    const start = async () => {
      if (gone || started) return;
      started = true;
      try {
        const { createScene } = await import('@/app/[lang]/city/scene');
        if (gone) return;
        const stop = () => {
          scene.current?.dispose();
          scene.current = null;
          if (!gone) setReady(false);
        };
        const city = await createScene(node, () => {}, [], stop, () => {}, {
          ambient: true,
          fps: 30,
          view: initial.current.view,
          tiers: initial.current.tiers,
        });
        // Пока модели грузились, страницу могли закрыть или сменить тему.
        if (gone) return city.dispose();
        city.night(initial.current.night, true);
        city.update(initial.current.tiers);
        city.run(visible);
        scene.current = city;
        window.setTimeout(() => !gone && setReady(true), 120);
      } catch {
        // Нет WebGL 2 или сети: остаётся картинка.
      }
    };
    // Рисуем только видимый город.
    const watcher = new IntersectionObserver(([entry]) => {
      if (!entry) return;
      visible = entry.isIntersecting;
      if (entry.isIntersecting && !started) {
        // В Safari requestIdleCallback нет.
        if (typeof window.requestIdleCallback === 'function') window.requestIdleCallback(() => void start(), { timeout: 2500 });
        else window.setTimeout(() => void start(), 600);
      }
      scene.current?.run(entry.isIntersecting);
    });
    watcher.observe(node);
    return () => {
      gone = true;
      watcher.disconnect();
      scene.current?.dispose();
      scene.current = null;
    };
  }, [always]);

  useEffect(() => {
    initial.current.night = night;
    scene.current?.night(night);
  }, [night]);

  const key = tiers.join('');
  const shown = useRef(key);
  useEffect(() => {
    const next = key.split('').map(Number);
    initial.current.tiers = next;
    if (shown.current === key) return;
    const grown = next.findIndex((level, i) => level > Number(shown.current[i]));
    shown.current = key;
    scene.current?.update(next, grown);
  }, [key]);

  // Город чуть поворачивается за курсором: видно, что это не картинка.
  useEffect(() => {
    if (!ready || !sway) return;
    const base = view.angle ?? 0.39;
    const onMove = (event: PointerEvent) => {
      if (event.pointerType !== 'mouse') return;
      scene.current?.look({ angle: base - (event.clientX / window.innerWidth - 0.5) * sway * 2 });
    };
    window.addEventListener('pointermove', onMove, { passive: true });
    return () => window.removeEventListener('pointermove', onMove);
  }, [ready, sway, view.angle]);

  return (
    <canvas
      ref={canvas}
      aria-hidden="true"
      className={`pointer-events-none absolute inset-0 h-full w-full transition-opacity duration-1000 ${ready ? 'opacity-100' : 'opacity-0'} ${className}`}
    />
  );
}
