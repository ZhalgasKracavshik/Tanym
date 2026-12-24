'use client';

/**
 * Календарь сроков: месяц, где дни с закрытием регистрации залиты цветом
 * (коралловый, если осталось до трёх дней, иначе золотой). Нажали на такой
 * день, и список ниже показывает только его. Бирюзовый день — само событие:
 * заявка на него уже подана.
 *
 * Стоит на «Моём пути» ученика, на главной учителя и на странице родителя.
 */

import { useState, type ReactNode } from 'react';
import { almatyDateIso } from '@/lib/date';
import { dateFormat } from '@/lib/dateFormat';
import { daysLeftUntil, formatShortDate, keyDate, type KeyDate, type SchoolEvent } from '@/lib/events';
import { useLang, type Dict } from '@/lib/i18n';
import Link from '@/lib/navigation';
import { IconButton } from './ui';

const TEXT: Dict<{ label: string; prev: string; next: string; timeline: string; eventDay: string; empty: string; weekdays: string[] }> = {
  ru: {
    label: 'Календарь сроков',
    prev: 'Предыдущий месяц',
    next: 'Следующий месяц',
    timeline: 'По порядку',
    eventDay: 'день события',
    empty: 'Сохранённых сроков пока нет.',
    weekdays: ['Пн', 'Вт', 'Ср', 'Чт', 'Пт', 'Сб', 'Вс'],
  },
  kk: {
    label: 'Мерзімдер күнтізбесі',
    prev: 'Алдыңғы ай',
    next: 'Келесі ай',
    timeline: 'Ретімен',
    eventDay: 'іс-шара күні',
    empty: 'Сақталған мерзімдер әзірге жоқ.',
    weekdays: ['Дс', 'Сс', 'Ср', 'Бс', 'Жм', 'Сн', 'Жс'],
  },
  en: {
    label: 'Deadline calendar',
    prev: 'Previous month',
    next: 'Next month',
    timeline: 'In order',
    eventDay: 'event day',
    empty: 'No saved deadlines yet.',
    weekdays: ['Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa', 'Su'],
  },
};

export function DeadlineCalendar({
  events,
  dateOf = keyDate,
  timeline = true,
  note,
}: {
  /** По порядку дат, каждое событие один раз. */
  events: SchoolEvent[];
  /** Какой день отметить. У ученика после заявки это день события, у остальных всегда срок. */
  dateOf?: (event: SchoolEvent) => KeyDate;
  /** Лента «По порядку» под месяцем. Без неё список появляется, когда нажали на день. */
  timeline?: boolean;
  /** Строка под названием события: у родителя это чей срок. */
  note?: (event: SchoolEvent) => ReactNode;
}) {
  const lang = useLang();
  const t = TEXT[lang];
  const today = almatyDateIso();
  const [offset, setOffset] = useState(0);
  const [turn, setTurn] = useState(0);
  // Нажали на день со сроком — лента ниже показывает только его.
  const [choice, setPicked] = useState<string | null>(null);
  const base = new Date(`${today.slice(0, 7)}-01T00:00:00Z`);
  base.setUTCMonth(base.getUTCMonth() + offset);
  const year = base.getUTCFullYear();
  const month = base.getUTCMonth();
  const title = dateFormat(lang, { month: 'long', year: 'numeric', timeZone: 'UTC' }).format(base);
  const lead = (base.getUTCDay() + 6) % 7; // понедельник — первый
  const cells = Array.from({ length: 42 }, (_, i) => new Date(Date.UTC(year, month, 1 - lead + i)).toISOString().slice(0, 10));
  const rows = cells.slice(35).every((day) => Number(day.slice(5, 7)) !== month + 1) ? cells.slice(0, 35) : cells;
  const byDay = new Map<string, SchoolEvent[]>();
  for (const event of events) byDay.set(dateOf(event).date, [...(byDay.get(dateOf(event).date) ?? []), event]);
  // Срок убрали из сохранённых, пока был открыт его день: выбор снимаем.
  const picked = choice && byDay.has(choice) ? choice : null;
  const listed = picked ? (byDay.get(picked) ?? []) : events.slice(0, 5);
  const fmtDay = dateFormat(lang, { weekday: 'long', day: 'numeric', month: 'long', timeZone: 'UTC' });
  const go = (step: number) => {
    setOffset((value) => value + step);
    setTurn(step);
    setPicked(null);
  };

  return (
    <section aria-label={t.label} className="rounded-[var(--radius-card)] bg-surface p-5">
      <div className="-mr-2 flex items-center justify-between">
        <h2 className="text-[17px] font-bold text-ink first-letter:uppercase">{title}</h2>
        <div className="flex">
          <IconButton icon="chevron-left" label={t.prev} size={40} onClick={() => go(-1)} />
          <IconButton icon="chevron-right" label={t.next} size={40} data-tip-align="end" onClick={() => go(1)} />
        </div>
      </div>
      <div className="mt-2 grid grid-cols-7 text-center text-[12px] font-semibold text-ink-3">
        {t.weekdays.map((day) => (
          <span key={day} className="pb-1">
            {day}
          </span>
        ))}
      </div>
      <div key={offset} className={`grid grid-cols-7 gap-y-1 text-center text-[14px] ${turn ? 'aj-slide' : ''}`} style={{ ['--from' as string]: turn > 0 ? '24px' : '-24px' }}>
        {rows.map((day) => {
          const inMonth = Number(day.slice(5, 7)) === month + 1;
          const list = byDay.get(day) ?? [];
          const number = Number(day.slice(8));
          if (!list.length) {
            return (
              <span
                key={day}
                className={`mx-auto grid h-9 w-9 place-items-center rounded-full ${
                  day === today ? 'bg-brand-soft font-bold text-brand-ink' : inMonth ? 'text-ink-2' : 'text-ink-3/50'
                }`}
              >
                {number}
              </span>
            );
          }
          const due = list.some((event) => dateOf(event).kind === 'deadline');
          const hot = due && daysLeftUntil(day, today) <= 3;
          return (
            <button
              key={day}
              type="button"
              aria-pressed={picked === day}
              aria-label={`${fmtDay.format(new Date(`${day}T00:00:00Z`))}: ${list.map((event) => event.title).join(', ')}`}
              onClick={() => setPicked(picked === day ? null : day)}
              className={`mx-auto grid h-9 w-9 place-items-center rounded-full font-bold outline-none [--press:.86] focus-visible:ring-2 focus-visible:ring-brand focus-visible:ring-offset-2 focus-visible:ring-offset-surface ${
                hot ? 'bg-hot text-on-hot' : due ? 'bg-gold text-[#3a2500]' : 'bg-brand text-on-brand'
              } ${picked && picked !== day ? 'opacity-45' : ''}`}
            >
              {number}
            </button>
          );
        })}
      </div>

      {(timeline || picked) && (
        <div key={picked ?? 'all'} className={picked ? 'aj-rise' : ''}>
          <h3 className="mt-5 text-[15px] font-bold text-ink first-letter:uppercase">{picked ? fmtDay.format(new Date(`${picked}T00:00:00Z`)) : t.timeline}</h3>
          {listed.length === 0 ? (
            <p className="mt-1.5 text-[14px] text-ink-3">{t.empty}</p>
          ) : (
            <ol className="-mx-2 mt-1">
              {listed.map((event, index) => {
                const { kind, date, days } = dateOf(event);
                const line = [note?.(event) ?? (picked ? null : formatShortDate(date, lang, true)), kind === 'start' ? t.eventDay : null].filter(Boolean).join(', ');
                return (
                  <li key={event.id} className="aj-rise" style={{ '--i': index } as React.CSSProperties}>
                    <Link href={`/events/${event.id}`} data-press className="flex items-start gap-2.5 rounded-[14px] px-2 py-2 outline-none hover:bg-surface-2 focus-visible:ring-2 focus-visible:ring-brand">
                      <span aria-hidden className={`mt-[7px] h-2 w-2 shrink-0 rounded-full ${kind === 'start' ? 'bg-brand' : days <= 3 ? 'bg-hot' : days <= 14 ? 'bg-gold' : 'bg-line-2'}`} />
                      <span className="min-w-0">
                        <span className="block truncate text-[14px] font-semibold text-ink">{event.title}</span>
                        {line && <span className="block truncate text-[13px] text-ink-3">{line}</span>}
                      </span>
                    </Link>
                  </li>
                );
              })}
            </ol>
          )}
        </div>
      )}
    </section>
  );
}
