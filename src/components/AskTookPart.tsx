'use client';

/**
 * «Участие было?» — вопрос после события, на которое ученик подавал заявку.
 *
 * Город растёт за результаты, но вспомнить о них нужно было самому: открыть
 * старое событие, отметить участие, найти форму и набрать всё заново. Теперь
 * спрашивает сам «Мой путь», а форма открывается уже с названием, датой и
 * организатором.
 */

import { useState, useSyncExternalStore } from 'react';
import { celebrate } from '@/lib/celebrate';
import { formatEventDate, keyDate, type SchoolEvent } from '@/lib/events';
import { haptic } from '@/lib/haptics';
import { useLang, type Dict } from '@/lib/i18n';
import Link from '@/lib/navigation';
import type { SaveStatus } from '@/lib/supabase/events';
import { glue } from '@/lib/typo';
import { EventCover } from './EventCover';
import { AskCard } from './HomeParts';
import { Icon } from './Icon';
import { Button, ButtonLink } from './ui';

const TEXT: Dict<{ title: string; held: (date: string) => string; yes: string; no: string; done: string; ask: string; add: string; later: string }> = {
  ru: {
    title: 'Участие было?',
    held: (date) => `Событие прошло ${date}`,
    yes: 'Да, было',
    no: 'Нет',
    done: 'Отметили участие',
    ask: 'Есть диплом или сертификат? После проверки в городе вырастет здание.',
    add: 'Добавить результат',
    later: 'Позже',
  },
  kk: {
    title: 'Қатыстың ба?',
    held: (date) => `Іс-шара өткен күн: ${date}`,
    yes: 'Қатыстым',
    no: 'Жоқ',
    done: 'Қатысқаныңды белгіледік',
    ask: 'Диплом не сертификат бар ма? Тексерілген соң қалада ғимарат өседі.',
    add: 'Нәтиже қосу',
    later: 'Кейін',
  },
  en: {
    title: 'Did you take part?',
    held: (date) => `The event was on ${date}`,
    yes: 'Yes, I did',
    no: 'No',
    done: 'Marked as took part',
    ask: 'Got a diploma or a certificate? Once confirmed, a building rises in your city.',
    add: 'Add my result',
    later: 'Later',
  },
};

/** Спрашиваем месяц после события: дальше вопрос уже ни о чём не напомнит. */
const ASK_DAYS = 30;

/* Ответ «Нет» живёт на устройстве: в списке ученика событие остаётся как было. */
const KEY = 'aj-not-attended';
const listeners = new Set<() => void>();
const subscribe = (listener: () => void) => {
  listeners.add(listener);
  return () => listeners.delete(listener);
};
function readMissed(): string {
  try {
    return window.localStorage.getItem(KEY) ?? '';
  } catch {
    return '';
  }
}
function addMissed(id: string) {
  try {
    window.localStorage.setItem(KEY, [...readMissed().split(' ').filter(Boolean).slice(-30), id].join(' '));
  } catch {
    // Хранилище закрыто: спросим ещё раз в следующий раз.
  }
  listeners.forEach((listener) => listener());
}

export function AskTookPart({
  events,
  statusOf,
  onYes,
  className = '',
}: {
  /** События ученика. */
  events: SchoolEvent[];
  statusOf: (event: SchoolEvent) => SaveStatus;
  onYes: (id: string) => void;
  className?: string;
}) {
  const lang = useLang();
  const t = TEXT[lang];
  const missed = useSyncExternalStore(subscribe, readMissed, () => '').split(' ');
  // После «Да» событие уходит из вопроса, а карточка ещё предлагает добавить результат.
  const [marked, setMarked] = useState<SchoolEvent | null>(null);
  const asked = events
    .filter((event) => {
      const { days } = keyDate(event, true);
      return statusOf(event) === 'applied' && days < 0 && days >= -ASK_DAYS && !missed.includes(event.id);
    })
    .sort((a, b) => b.startsAt.localeCompare(a.startsAt))[0];
  const event = marked ?? asked;

  return (
    <AskCard
      id={event?.id ?? null}
      className={className}
      picture={
        event && (
          <Link href={`/events/${event.id}`} tabIndex={-1} aria-hidden className="block">
            <EventCover event={event} sizes="112px" className="h-[76px] w-full rounded-[18px] sm:h-[84px]" />
          </Link>
        )
      }
      title={marked ? t.done : t.title}
      about={
        event && (
          <Link
            href={`/events/${event.id}`}
            className="line-clamp-2 rounded-[8px] outline-none hover:text-brand-ink focus-visible:ring-2 focus-visible:ring-brand"
          >
            {glue(event.title)}
          </Link>
        )
      }
      text={marked ? t.ask : event && t.held(formatEventDate(event.startsAt, lang))}
    >
      {marked ? (
        <>
          <ButtonLink variant="soft" href={`/city/submit?event=${marked.id}`} className="whitespace-nowrap max-sm:!flex-[2]">
            <Icon name="trophy" size={18} />
            {t.add}
          </ButtonLink>
          <Button variant="ghost" onClick={() => setMarked(null)}>
            {t.later}
          </Button>
        </>
      ) : (
        event && (
          <>
            <Button
              variant="soft"
              onClick={(click) => {
                setMarked(event);
                haptic();
                void celebrate(click.currentTarget);
                onYes(event.id);
              }}
            >
              <Icon name="check" size={18} />
              {t.yes}
            </Button>
            <Button variant="secondary" onClick={() => addMissed(event.id)}>
              {t.no}
            </Button>
          </>
        )
      )}
    </AskCard>
  );
}
