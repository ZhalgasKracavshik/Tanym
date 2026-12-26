/**
 * Обложка события: фото организатора или район города, который за него растёт.
 *
 * Олимпиада по физике показывает обсерваторию, хакатон — стеклянные башни:
 * ученик видит, что именно построит в «Моём городе». Районы и ракурсы
 * выбирает lib/cityShot.ts, картинки лежат в public/city.
 *
 * morph: обложка с карточки перетекает в шапку страницы события. Включать
 * только там, где событие встречается на странице один раз.
 */

import { ViewTransition, type ReactNode } from 'react';
import type { EventType, SchoolEvent } from '@/lib/events';
import { eventShot } from '@/lib/cityShot';
import { CityArt } from './city/CityArt';
import { CoverPhoto } from './CoverPhoto';

export const KIND_COLOR: Record<EventType, string> = {
  olympiad: 'var(--color-kind-olymp)',
  contest: 'var(--color-kind-contest)',
  school: 'var(--color-kind-school)',
  course: 'var(--color-kind-course)',
};

export function EventCover({
  event,
  morph = false,
  whole = false,
  sizes,
  className = '',
  children,
}: {
  event: Pick<SchoolEvent, 'id' | 'title' | 'subjectId' | 'coverUrls'>;
  morph?: boolean;
  /** Показать фото целиком: афиши бывают вертикальными, и обрезать текст нельзя. */
  whole?: boolean;
  /** Ширина картинки на экране, как у <img sizes>: мелкой плитке хватит лёгкой копии. */
  sizes?: string;
  className?: string;
  /** Плашки поверх обложки (вид, «сохранить», счётчик фото). */
  children?: ReactNode;
}) {
  const photo = event.coverUrls?.[0];
  const city = <CityArt shot={eventShot(event)} sizes={sizes} under={whole} className="h-full w-full" imgClassName="aj-zoom" />;
  const picture = (
    <span className="absolute inset-0 block overflow-hidden rounded-[inherit]">
      {photo ? <CoverPhoto src={photo} whole={whole} fallback={city} /> : city}
    </span>
  );
  return (
    <div className={`relative overflow-hidden ${className}`}>
      {morph ? (
        <ViewTransition name={`event-${event.id}`} share="morph" default="none">
          {picture}
        </ViewTransition>
      ) : (
        picture
      )}
      {children}
    </div>
  );
}
