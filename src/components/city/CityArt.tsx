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

export function CityArt({
  shot,
  alt = '',
  className = '',
  imgClassName = '',
  priority = false,
}: {
  shot: CityShot;
  alt?: string;
  className?: string;
  imgClassName?: string;
  /** Первый экран: картинку ждут сразу. Скрытая тема всё равно не скачивается (lazy). */
  priority?: boolean;
}) {
  const img = `h-full w-full object-cover ${imgClassName}`;
  return (
    <span className={`block overflow-hidden bg-sea ${className}`}>
      {/* eslint-disable-next-line @next/next/no-img-element -- статичные webp, размер задаёт контейнер */}
      <img src={`/city/${shot}-day.webp`} alt={alt} loading="lazy" fetchPriority={priority ? 'high' : undefined} decoding="async" className={`aj-day ${img}`} />
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src={`/city/${shot}-night.webp`} alt={alt} loading="lazy" fetchPriority={priority ? 'high' : undefined} decoding="async" className={`aj-night ${img}`} />
    </span>
  );
}
