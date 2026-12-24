/**
 * Событие одной строкой: картинка района, название, срок. Для списков, где
 * карточка с кнопкой «сохранить» лишняя.
 */

import { EVENT_KIND, daysLeftUntil, eventStatus, formatShortDate, kkUntil, type SchoolEvent } from '@/lib/events';
import type { Language } from '@/lib/i18n';
import Link from '@/lib/navigation';
import { DaysChip } from './EventCard';
import { EventCover } from './EventCover';

export function EventMini({ event, lang, flat = false }: { event: SchoolEvent; lang: Language; /** Строка лежит на карточке, а не на фоне страницы. */ flat?: boolean }) {
  const status = eventStatus(event);
  const isRunning = status === 'open' || status === 'closing-soon';
  return (
    <Link
      href={`/events/${event.id}`}
      data-press
      className={`group flex items-center gap-3 rounded-[18px] p-2 outline-none focus-visible:ring-2 focus-visible:ring-brand ${flat ? 'hover:bg-surface-2' : 'bg-surface pr-3 hover:bg-brand-soft'}`}
    >
      <EventCover event={event} className="h-14 w-[68px] shrink-0 rounded-[14px]" />
      <span className="min-w-0 flex-1">
        <span className="line-clamp-2 text-[15px] font-bold leading-[1.25] text-ink">{event.title}</span>
        <span className="mt-1 flex items-center gap-2 text-[13px] text-ink-3">
          <span className="sr-only">{EVENT_KIND[event.type][lang]}</span>
          {lang === 'kk'
            ? kkUntil(formatShortDate(event.registrationDeadline, lang))
            : `${lang === 'en' ? 'by' : 'до'} ${formatShortDate(event.registrationDeadline, lang)}`}
          {isRunning && <DaysChip days={daysLeftUntil(event.registrationDeadline)} lang={lang} />}
        </span>
      </span>
    </Link>
  );
}
