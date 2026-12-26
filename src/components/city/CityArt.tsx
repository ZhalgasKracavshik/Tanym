/**
 * Картинка города: днём для светлой темы, ночью для тёмной.
 *
 * Кадры сняты с той же 3D-сцены, что и /city (public/city), поэтому обложки,
 * первый экран и сам город выглядят одним миром. Обе версии лежат в разметке,
 * но невидимая скрыта через display: none и при loading="lazy" не скачивается.
 */

export type CityShot =
  | 'hero'
  | 'hero-m'
  | 'side'
  | 'wide'
  | 'grow0'
  | 'grow1'
  | 'grow2'
  | 'grow3'
  | `d0${3 | 4 | 5}`
  | `d${0 | 1 | 2 | 3 | 4 | 5 | 6 | 7}${0 | 1 | 2}`;

/** Ширина полной картинки и её копии «-s» (делает scripts/city3d/shrink.py). */
const SMALL = { d: [480, 800], g: [1100, 1400], w: [1400, 2000] } as const;

export function CityArt({
  shot,
  alt = '',
  className = '',
  imgClassName = '',
  priority = false,
  sizes = '92vw',
  under = false,
}: {
  shot: CityShot;
  alt?: string;
  className?: string;
  imgClassName?: string;
  /** Первый экран: картинку ждут сразу. Скрытая тема всё равно не скачивается (lazy). */
  priority?: boolean;
  /** Сколько места займёт картинка по ширине. Мелким плиткам хватает уменьшенной копии. */
  sizes?: string;
  /** Пока грузится полная картинка, видна копия: из ленты она уже скачана. */
  under?: boolean;
}) {
  const widths = SMALL[shot[0] as keyof typeof SMALL];
  const image = (time: 'day' | 'night') => (
    // eslint-disable-next-line @next/next/no-img-element -- статичные webp, размер задаёт контейнер
    <img
      src={`/city/${shot}-${time}.webp`}
      srcSet={widths && `/city/${shot}-${time}-s.webp ${widths[0]}w, /city/${shot}-${time}.webp ${widths[1]}w`}
      sizes={widths && sizes}
      alt={alt}
      loading="lazy"
      fetchPriority={priority ? 'high' : undefined}
      decoding="async"
      style={under && widths ? { background: `url(/city/${shot}-${time}-s.webp) center / cover` } : undefined}
      className={`aj-${time} h-full w-full object-cover ${imgClassName}`}
    />
  );
  return (
    <span className={`block overflow-hidden bg-sea ${className}`}>
      {image('day')}
      {image('night')}
    </span>
  );
}
