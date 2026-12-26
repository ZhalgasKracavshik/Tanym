'use client';

/**
 * «Напомним о сроке» на входе и регистрации: гость нажал «Напомнить» у
 * события и видит, что оно его ждёт. Без этой строки форма выглядела
 * отдельным делом, и было непонятно, зачем её заполнять.
 */

import { useStore } from '@/components/StoreProvider';
import { CityArt } from '@/components/city/CityArt';
import { eventShot } from '@/lib/cityShot';
import { formatEventDate } from '@/lib/events';
import { useLang, type Dict } from '@/lib/i18n';
import { usePublishedEvents } from '@/lib/supabase/events';
import { glue } from '@/lib/typo';

const TEXT: Dict<(date: string) => string> = {
  ru: (date) => `Напомним о сроке: до ${date}`,
  kk: (date) => `Мерзімін еске саламыз: ${date}`,
  en: (date) => `We will remind you: due ${date}`,
};

export function KeptEvent() {
  const lang = useLang();
  const { state } = useStore();
  const waiting = state.eventRegistrations.at(-1);
  // Обычный вход афишу не запрашивает.
  const events = usePublishedEvents(0, Boolean(waiting));
  const event = events?.find((item) => item.id === waiting);
  // Место занято сразу, пока афиша грузится: форма под строкой не прыгает.
  if (!waiting || (events && !event)) return null;
  return (
    <div className="mt-5 min-h-[76px] rounded-[20px] bg-brand-soft p-2.5 pr-4">
      {event && (
        <div className="aj-rise flex items-center gap-3.5">
          <CityArt shot={eventShot(event)} sizes="56px" className="h-14 w-14 shrink-0 rounded-[14px]" />
          <div className="min-w-0">
            <p className="line-clamp-2 text-[15px] font-bold leading-snug text-ink">{glue(event.title)}</p>
            <p className="mt-0.5 text-[13.5px] leading-snug text-ink-2">{TEXT[lang](formatEventDate(event.registrationDeadline, lang))}</p>
          </div>
        </div>
      )}
    </div>
  );
}
