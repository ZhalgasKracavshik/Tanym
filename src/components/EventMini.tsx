/**
 * Событие одной строкой: картинка района, название, дата. Для списков, где
 * карточка с кнопкой «сохранить» лишняя.
 */

import { EVENT_KIND, formatShortDate, keyDate, kkUntil, type KeyDate, type SchoolEvent } from '@/lib/events';
import type { Language } from '@/lib/i18n';
import Link from '@/lib/navigation';
import type { SaveStatus } from '@/lib/supabase/events';
import { glue } from '@/lib/typo';
import { DaysChip } from './EventCard';
import { EventCover } from './EventCover';

/** «до 11 фев», а после заявки «начало 18 фев» и «прошло 19 дек». */
function dateText({ kind, date, days }: KeyDate, lang: Language): string {
  const short = formatShortDate(date, lang);
  if (kind === 'deadline') return lang === 'kk' ? kkUntil(short) : `${lang === 'en' ? 'by' : 'до'} ${short}`;
  if (days >= 0) return { ru: `начало ${short}`, kk: `басталуы ${short}`, en: `starts ${short}` }[lang];
  return { ru: `прошло ${short}`, kk: `өтті, ${short}`, en: `held ${short}` }[lang];
}

export function EventMini({
  event,
  lang,
  status = 'saved',
  flat = false,
  link = true,
  note,
}: {
  event: SchoolEvent;
  lang: Language;
  /** Что с заявкой у того, чей это список: после неё важен уже не срок, а день события. */
  status?: SaveStatus;
  /** Строка лежит на карточке, а не на фоне страницы. */
  flat?: boolean;
  /** false: только показать, уходить со страницы сейчас некуда. */
  link?: boolean;
  /** Ещё одна строка: учителю это классы, которым событие подходит. */
  note?: string;
}) {
  const key = keyDate(event, status !== 'saved');
  const inside = (
    <>
      <EventCover event={event} sizes="96px" className={`h-14 w-[68px] shrink-0 rounded-[14px] ${note ? 'mt-0.5 self-start' : ''}`} />
      <span className="min-w-0 flex-1">
        <span className="line-clamp-2 text-[15px] font-bold leading-[1.25] text-ink">{glue(event.title)}</span>
        <span className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[13px] text-ink-3">
          <span className="sr-only">{EVENT_KIND[event.type][lang]}</span>
          <span className="whitespace-nowrap">{dateText(key, lang)}</span>
          {key.ahead && <DaysChip days={key.days} lang={lang} calm={key.kind === 'start'} />}
        </span>
        {note && <span className="mt-0.5 block text-[13px] leading-snug text-ink-3">{note}</span>}
      </span>
    </>
  );
  const look = 'flex items-center gap-3 rounded-[18px] p-2';
  if (!link) return <div className={`${look} ${flat ? '' : 'bg-surface pr-3'}`}>{inside}</div>;
  return (
    <Link
      href={`/events/${event.id}`}
      data-press
      className={`group ${look} outline-none focus-visible:ring-2 focus-visible:ring-brand ${flat ? 'hover:bg-surface-2' : 'bg-surface pr-3 hover:bg-brand-soft'}`}
    >
      {inside}
    </Link>
  );
}
