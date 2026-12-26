'use client';

/**
 * «От учителя»: события, которые учитель школы рекомендовал классу ученика.
 *
 * На «Моём пути» пустого блока нет вовсе: ученику без школы или без
 * рекомендаций незачем видеть пустую рамку. На странице школы вместо него
 * показывают `empty`.
 */

import Link from '@/lib/navigation';
import { useEffect, useMemo, useState, type ReactNode } from 'react';
import { useSchoolAuth } from '@/lib/supabase/useSchoolAuth';
import { fetchMyRecommendations, type StudentRecommendation } from '@/lib/supabase/schools';
import { daysLeftUntil, formatEventDate, kkUntil, type SchoolEvent } from '@/lib/events';
import type { Dict, Language } from '@/lib/i18n';
import { glue } from '@/lib/typo';
import { DaysChip } from '@/components/EventCard';
import { EventCover } from '@/components/EventCover';
import { Icon } from '@/components/Icon';

const TEXT: Dict<{ title: string; sub: string; until: (date: string) => string; by: (name: string) => string }> = {
  ru: { title: 'От учителя', sub: 'Рекомендовано твоему классу', until: (date) => `до ${date}`, by: (name) => `Советует ${name}` },
  kk: { title: 'Мұғалімнен', sub: 'Сыныбыңа ұсынылған', until: (date) => kkUntil(date), by: (name) => `${name} ұсынады` },
  en: { title: 'From your teacher', sub: 'Recommended to your class', until: (date) => `by ${date}`, by: (name) => `Recommended by ${name}` },
};

export type TeacherPick = StudentRecommendation & { event: SchoolEvent };

/** Советы учителя вместе с событиями. null, пока грузятся; без связи, без школы и не ученику список пуст. */
export function useTeacherPicks(events: SchoolEvent[] | null): TeacherPick[] | null {
  const { profile } = useSchoolAuth();
  const studentId = profile?.role === 'student' ? profile.id : null;
  const adult = Boolean(profile) && !studentId;
  const [rows, setRows] = useState<StudentRecommendation[] | null>(null);

  useEffect(() => {
    if (!studentId) return;
    let cancelled = false;
    fetchMyRecommendations().then((list) => {
      if (!cancelled) setRows(list ?? []);
    });
    return () => {
      cancelled = true;
    };
  }, [studentId]);

  return useMemo(() => {
    if (adult) return [];
    if (!rows || !events) return null;
    // Одно событие могли рекомендовать и классу, и параллели: показываем один раз.
    const seen = new Set<string>();
    return rows.flatMap((row) => {
      const event = events.find((one) => one.id === row.eventId);
      if (!event || seen.has(event.id)) return [];
      seen.add(event.id);
      return [{ ...row, event }];
    });
  }, [adult, rows, events]);
}

/** Кто советует и что написал классу. */
export function TeacherNote({ pick, lang, className = '' }: { pick: TeacherPick; lang: Language; className?: string }) {
  const t = TEXT[lang];
  return (
    <span className={`flex gap-1.5 leading-snug text-ink-2 ${className}`}>
      <Icon name="megaphone" size={16} className="mt-0.5 shrink-0 text-brand-ink" />
      <span className="min-w-0">{[pick.teacherName ? t.by(pick.teacherName) : t.sub, pick.note && `«${pick.note}»`].filter(Boolean).join(': ')}</span>
    </span>
  );
}

export function TeacherPicks({
  picks,
  lang,
  empty = null,
  className = '',
}: {
  picks: TeacherPick[] | null;
  lang: Language;
  empty?: ReactNode;
  className?: string;
}) {
  if (!picks) return null;
  if (picks.length === 0) return empty;

  const t = TEXT[lang];
  return (
    <section className={className}>
      <h2 className="mb-3 text-[22px] font-extrabold tracking-[-0.02em] text-ink sm:text-[26px]">
        {t.title}
        <span className="mt-1 block text-[15px] font-medium tracking-normal text-ink-3">{t.sub}</span>
      </h2>
      <ul className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
        {picks.slice(0, 4).map((pick) => (
          <li key={pick.id}>
            <Link
              href={`/events/${pick.event.id}`}
              data-press
              className="flex h-full items-start gap-3 rounded-[18px] bg-surface p-2 pr-3 outline-none hover:bg-brand-soft focus-visible:ring-2 focus-visible:ring-brand"
            >
              <EventCover event={pick.event} sizes="96px" className="h-14 w-[68px] shrink-0 rounded-[14px]" />
              <span className="min-w-0 flex-1 py-0.5">
                <span className="line-clamp-2 text-[15px] font-bold leading-[1.25] text-ink">{glue(pick.event.title)}</span>
                <span className="mt-1 flex items-center gap-2 text-[13px] text-ink-3">
                  {t.until(formatEventDate(pick.event.registrationDeadline, lang))}
                  <DaysChip days={daysLeftUntil(pick.event.registrationDeadline)} lang={lang} />
                </span>
                {(pick.note || pick.teacherName) && <TeacherNote pick={pick} lang={lang} className="mt-1.5 text-[14px]" />}
              </span>
            </Link>
          </li>
        ))}
      </ul>
    </section>
  );
}
