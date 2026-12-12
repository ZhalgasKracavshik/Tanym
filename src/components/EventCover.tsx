/**
 * Обложка события: фото организатора или цветная плитка вида события.
 *
 * У большинства событий фото нет, и раньше на их месте стоял плоский
 * квадрат с иконкой — афиша из таких квадратов выглядела как черновик.
 * Теперь у каждого вида свой цвет (олимпиада — индиго, конкурс — малина,
 * школьное — бирюза, курс — синий), лёгкий градиент, косая полупрозрачная
 * полоса и сетка точек. Вид события читается до того, как прочитан текст,
 * и олимпиаду от курса отличаешь по цвету, как на олимпиадных порталах.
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
  const color = KIND_COLOR[type];
  return [
    // Сетка точек — фактура, чтобы плитка не читалась пустой заливкой.
    'radial-gradient(rgba(255,255,255,0.13) 1px, transparent 1.2px) 0 0 / 14px 14px',
    `linear-gradient(140deg, color-mix(in oklab, ${color} 82%, white) 0%, ${color} 45%, color-mix(in oklab, ${color} 72%, black) 100%)`,
  ].join(', ');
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
          {/* Косая полоса: тот же наклон, что у знака логотипа. */}
          <span
            aria-hidden
            className="absolute -right-[12%] -top-1/4 -z-10 h-[150%] w-[46%] rotate-[20deg] rounded-full bg-white/[0.13]"
          />
          <span aria-hidden className="absolute inset-0 -z-10 flex items-center justify-center text-white/95">
            <Icon name={icon} size={iconSize} strokeWidth={1.6} />
          </span>
        </>
      )}
      {children}
    </div>
  );
}
