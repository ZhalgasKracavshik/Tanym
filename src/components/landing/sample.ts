'use client';

import { useMemo } from 'react';
import type { CityShot } from '@/components/city/CityArt';
import { eventShot } from '@/lib/cityShot';
import { almatyDateIso } from '@/lib/date';
import { daysLeftUntil, eventStatus, formatEventDate } from '@/lib/events';
import type { Language } from '@/lib/i18n';
import { usePublishedEventsState } from '@/lib/supabase/events';

export interface Sample {
  title: string;
  days: number;
  date: string;
  shot: CityShot;
}

const nextWeek = () => almatyDateIso(new Date(Date.now() + 7 * 864e5));

/** Событие для примеров на лендинге: ближайшее из афиши, а если она пуста, условное через неделю. */
export function useSample(lang: Language, fallback: string): Sample {
  const { events } = usePublishedEventsState();
  return useMemo(() => {
    const event = (events ?? [])
      .filter((item) => ['open', 'closing-soon'].includes(eventStatus(item)))
      .sort((a, b) => a.registrationDeadline.localeCompare(b.registrationDeadline))[0];
    const deadline = event?.registrationDeadline ?? nextWeek();
    return {
      title: event?.title ?? fallback,
      days: daysLeftUntil(deadline),
      date: formatEventDate(deadline, lang),
      shot: event ? eventShot(event) : 'd00',
    };
  }, [events, lang, fallback]);
}
