'use client';

/**
 * Живой 3D-город внутри страницы: первый экран, путь ученика, вход, кабинет.
 *
 * Сначала всегда видна готовая картинка (CityArt), 3D проявляется поверх неё,
 * когда браузер освободился. На слабых устройствах и при экономии трафика
 * остаётся картинка, и страница ничего не теряет. За краем экрана рисование
 * стоит, а город, ушедший надолго, отдаёт память видеокарты и собирается
 * заново, когда к нему вернулись.
 *
 * С `onPick` город отзывается: его вращают вбок, на здания нажимают. Жест вверх
 * и вниз остаётся прокруткой страницы. С «уменьшить движение» такой город стоит
 * неподвижно и поворачивается только под пальцем, а декоративный не запускается.
 */

import { useEffect, useRef, useState, type CSSProperties } from 'react';
import type { CityScene, CityView } from '@/app/[lang]/city/scene';
import { Icon, type IconName } from '@/components/Icon';
import { useResolvedTheme } from '@/components/Switches';

/** Сколько город живёт за краем экрана, прежде чем отдать память. */
const KEEP_MS = 12_000;
/** Видеокарта не справилась: до перезагрузки страницы город больше не запускаем. */
let weak = false;
/** Приветствие: здания подпрыгивают по кругу, башня последней. */
const ROUND = [1, 2, 3, 4, 5, 6, 0, 7];
/** С какой стороны здание на участке видно лучше всего, радианы. */
export const FACE = [0.72, 0.6, 0.5, 0.2, 0.32, 0.32, 0.72, 0.39];

function canRunLive(phone: boolean, turn: boolean): boolean {
  const nav = navigator as Navigator & { connection?: { saveData?: boolean }; deviceMemory?: number };
  return (
    (phone || window.matchMedia('(min-width: 1024px) and (pointer: fine)').matches) &&
    (turn || !window.matchMedia('(prefers-reduced-motion: reduce)').matches) &&
    // iPhone с давней iOS называет два ядра, сколько бы их ни было.
    ((nav.hardwareConcurrency ?? 2) >= 4 || /iPhone|iPad/.test(nav.userAgent)) &&
    (nav.deviceMemory ?? 8) >= 4 &&
    !nav.connection?.saveData
  );
}

export interface CityPin {
  icon: IconName;
  label: string;
  count: number;
}

export function LiveCity({
  tiers,
  view,
  sway = 0.12,
  always = false,
  phone = false,
  pins,
  onPick,
  onLive,
  className = '',
}: {
  /** Уровни восьми участков, порядок как в lib/city.ts. */
  tiers: number[];
  /** Ракурс. Меняется — камера плавно переезжает. */
  view: CityView;
  /** Насколько город поворачивается вслед за курсором, радианы. */
  sway?: number;
  /** Свой город ученика показываем везде: картинкой его не заменить. */
  always?: boolean;
  /** Запускать и на телефоне, если он не слабый. */
  phone?: boolean;
  /** Подписи над зданиями, по номеру участка. Скрыты, пока камера стоит у одного здания. */
  pins?: (CityPin | null)[];
  /** Нажали на здание или, если -1, мимо. */
  onPick?: (site: number) => void;
  /** Город проявился поверх картинки или уступил ей место. */
  onLive?: (live: boolean) => void;
  className?: string;
}) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const labels = useRef<(HTMLButtonElement | null)[]>([]);
  const scene = useRef<CityScene | null>(null);
  const [ready, setReady] = useState(false);
  const [hover, setHover] = useState(-1);
  // После dispose() у холста не бывает второй жизни, поэтому город каждый раз получает новый.
  const [life, setLife] = useState(0);
  const [theme] = useResolvedTheme();
  const night = theme === 'dark';
  const turn = Boolean(onPick);
  const latest = useRef({ tiers, view, night, onPick });

  useEffect(() => {
    latest.current.onPick = onPick;
  }, [onPick]);

  useEffect(() => {
    const node = canvas.current;
    if (!node || weak || !(always || canRunLive(phone, turn))) return;
    let gone = false;
    let started = false;
    let visible = false;
    let release = 0;
    const revive = () => {
      if (!document.hidden) setLife((n) => n + 1);
    };
    const start = async () => {
      if (gone || started) return;
      started = true;
      try {
        const { createScene } = await import('@/app/[lang]/city/scene');
        if (gone) return;
        const stop = (why?: 'slow') => {
          weak = why === 'slow';
          scene.current?.dispose();
          scene.current = null;
          if (gone) return;
          setReady(false);
          if (weak || life > 8) return;
          // iPhone забирает память видеокарты у свёрнутой страницы: вернулись, и город собирается заново.
          document.addEventListener('visibilitychange', revive);
          release = window.setTimeout(revive, 1500);
        };
        const city = await createScene(node, (site) => latest.current.onPick?.(site), labels.current, stop, () => {}, {
          ambient: true,
          turn,
          view: latest.current.view,
          tiers: latest.current.tiers,
          onHover: setHover,
        });
        // Пока модели грузились, страницу могли закрыть, сменить тему или ракурс.
        if (gone) return city.dispose();
        city.night(latest.current.night, true);
        city.look(latest.current.view, true);
        city.update(latest.current.tiers);
        city.run(visible);
        scene.current = city;
        window.setTimeout(() => {
          if (gone) return;
          setReady(true);
          if (turn && life === 0) ROUND.forEach((site, i) => city.raise(site, { hop: true, after: 0.5 + i * 0.09 }));
        }, 120);
      } catch {
        // Нет WebGL 2 или сети: остаётся картинка.
      }
    };
    // Рисуем только видимый город.
    const watcher = new IntersectionObserver(([entry]) => {
      if (!entry) return;
      visible = entry.isIntersecting;
      window.clearTimeout(release);
      if (visible && !started) {
        // В Safari requestIdleCallback нет.
        if (typeof window.requestIdleCallback === 'function') window.requestIdleCallback(() => void start(), { timeout: 2500 });
        else window.setTimeout(() => void start(), 600);
      }
      scene.current?.run(visible);
      if (!visible && scene.current) {
        release = window.setTimeout(() => {
          setReady(false);
          setLife((n) => n + 1);
        }, KEEP_MS);
      }
    });
    watcher.observe(node);
    return () => {
      gone = true;
      document.removeEventListener('visibilitychange', revive);
      window.clearTimeout(release);
      watcher.disconnect();
      scene.current?.dispose();
      scene.current = null;
    };
  }, [always, phone, turn, life]);

  useEffect(() => {
    onLive?.(ready);
  }, [ready, onLive]);

  useEffect(() => {
    latest.current.night = night;
    scene.current?.night(night);
  }, [night]);

  // Камера прилетела к зданию — оно строится на глазах.
  const angle = JSON.stringify(view);
  useEffect(() => {
    const next = JSON.parse(angle) as CityView;
    const arrived = next.site !== undefined && next.site !== latest.current.view.site;
    latest.current.view = next;
    scene.current?.look(next);
    if (arrived && next.site !== undefined) scene.current?.raise(next.site, { sink: 0.32 });
  }, [angle]);

  // Выросшие здания поднимаются по очереди, а не все разом.
  const key = tiers.join('');
  const shown = useRef(key);
  useEffect(() => {
    const next = key.split('').map(Number);
    latest.current.tiers = next;
    if (shown.current === key) return;
    const grown = next.flatMap((level, i) => (level > Number(shown.current[i]) ? [i] : []));
    shown.current = key;
    scene.current?.update(next, grown);
  }, [key]);

  // Декоративный город чуть поворачивается за курсором: видно, что это не картинка.
  useEffect(() => {
    if (!ready || !sway || turn) return;
    const base = view.angle ?? 0.39;
    const onMove = (event: PointerEvent) => {
      if (event.pointerType !== 'mouse') return;
      scene.current?.look({ angle: base - (event.clientX / window.innerWidth - 0.5) * sway * 2 });
    };
    window.addEventListener('pointermove', onMove, { passive: true });
    return () => window.removeEventListener('pointermove', onMove);
  }, [ready, sway, turn, view.angle]);

  const whole = view.site === undefined;

  return (
    <>
      <canvas
        key={life}
        ref={canvas}
        aria-hidden="true"
        className={`absolute inset-0 h-full w-full transition-opacity duration-1000 ${
          turn ? 'touch-pan-y select-none pointer-fine:cursor-grab pointer-fine:active:cursor-grabbing' : 'pointer-events-none'
        } ${ready ? 'opacity-100' : 'opacity-0'} ${className}`}
      />
      {/* Подписи повторяют переключатель предметов, поэтому с клавиатуры и вслух хватает его. */}
      {pins?.map(
        (pin, site) =>
          pin && (
            <button
              key={site}
              ref={(node) => {
                labels.current[site] = node;
              }}
              type="button"
              tabIndex={-1}
              aria-hidden="true"
              data-nopress
              data-on={(ready && whole) || undefined}
              data-hot={hover === site || undefined}
              onClick={() => onPick?.(site)}
              className="aj-pin"
              style={{ '--i': site } as CSSProperties}
            >
              <span>
                <i>
                  <Icon name={pin.icon} size={15} strokeWidth={2.2} />
                </i>
                <span className="max-md:hidden">{pin.label}</span>
                <b>{pin.count}</b>
              </span>
            </button>
          ),
      )}
    </>
  );
}
