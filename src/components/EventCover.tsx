/**
 * Обложка события: фото организатора или ровная плитка цвета вида события.
 *
 * Без градиентов, бликов и косых полос: вид события читается по
 * приглушённому цвету и иконке, а главным на карточке остаётся срок.
 */

import type { EventType } from '@/lib/events';
import { EVENT_TYPES } from '@/lib/events';
import { Icon } from './Icon';

export const KIND_COLOR: Record<EventType, string> = {
  olympiad: 'var(--color-kind-olymp)',
  contest: 'var(--color-kind-contest)',
  school: 'var(--color-kind-school)',
  course: 'var(--color-kind-course)',
};

export function coverBackground(type: EventType): string {
  // Мягкий оттенок вида события на карточке, а не сплошная заливка:
  // цвет подсказывает вид, но не спорит со сроком за внимание.
  return `color-mix(in oklab, ${KIND_COLOR[type]} 16%, var(--surface))`;
}

export function EventCover({
  type,
  photo,
  iconSize = 40,
  className = '',
  children,
}: {
  type: EventType;
  /** Фото организатора. Есть — показываем его вместо плитки. */
  photo?: string;
  iconSize?: number;
  className?: string;
  /** Плашки поверх обложки (вид, «сохранить», счётчик фото). */
  children?: React.ReactNode;
}) {
  const icon = EVENT_TYPES.find((item) => item.id === type)?.icon ?? 'calendar';
  return (
    <div className={`relative isolate overflow-hidden ${className}`} style={photo ? undefined : { background: coverBackground(type) }}>
      {photo ? (
        // eslint-disable-next-line @next/next/no-img-element -- обложки из Supabase Storage, размеры задаёт контейнер
        <img src={photo} alt="" loading="lazy" decoding="async" className="absolute inset-0 -z-10 h-full w-full object-cover" />
      ) : (
        <>
          <span aria-hidden className="absolute inset-0 -z-10 flex items-center justify-center" style={{ color: KIND_COLOR[type] }}>
            <Icon name={icon} size={iconSize} strokeWidth={1.6} />
          </span>
        </>
      )}
      {children}
    </div>
  );
}
