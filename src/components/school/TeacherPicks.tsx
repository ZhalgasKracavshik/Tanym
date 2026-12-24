'use client';

/**
 * «От учителя»: события, которые учитель школы рекомендовал классу ученика.
 *
 * На «Моём пути» пустого блока нет вовсе: ученику без школы или без
 * рекомендаций незачем видеть пустую рамку. На странице школы вместо него
 * показывают `empty`.
 */

import Link from '@/lib/navigation';
import { useEffect, useState, type ReactNode } from 'react';
import { useSchoolAuth } from '@/lib/supabase/useSchoolAuth';
import { fetchMyRecommendations, type StudentRecommendation } from '@/lib/supabase/schools';
import { daysLeftUntil, formatEventDate, kkUntil, type SchoolEvent } from '@/lib/events';
import type { Dict, Language } from '@/lib/i18n';
import { DaysChip } from '@/components/EventCard';
import { EventCover } from '@/components/EventCover';
import { Icon } from '@/components/Icon';

const TEXT: Dict<{ title: string; sub: string; until: (date: string) => string }> = {
  ru: { title: 'От учителя', sub: 'Рекомендовано твоему классу', until: (date) => `до ${date}` },
  kk: { title: 'Мұғалімнен', sub: 'Сыныбыңа ұсынылған', until: (date) => kkUntil(date) },
  en: { title: 'From your teacher', sub: 'Recommended to your class', until: (date) => `by ${date}` },
};

export function TeacherPicks({ events, lang, empty = null }: { events: SchoolEvent[] | null; lang: Language; empty?: ReactNode }) {
  const { profile } = useSchoolAuth();
  const studentId = profile?.role === 'student' ? profile.id : null;
  const [picks, setPicks] = useState<StudentRecommendation[] | null>(null);

  useEffect(() => {
    if (!studentId) return;
    let cancelled = false;
    fetchMyRecommendations().then((rows) => {
      if (!cancelled && rows) setPicks(rows);
    });
    return () => {
      cancelled = true;
    };
  }, [studentId]);

  // Одно событие могли рекомендовать и классу, и параллели — показываем один раз.
  const seen = new Set<string>();
  const rows = (picks ?? [])
    .map((pick) => ({ pick, event: events?.find((event) => event.id === pick.eventId) }))
    .filter((row): row is { pick: StudentRecommendation; event: SchoolEvent } => {
      if (!row.event || seen.has(row.pick.eventId)) return false;
      seen.add(row.pick.eventId);
      return true;
    })
    .slice(0, 4);

  if (!studentId || !picks || !events) return null;
  if (rows.length === 0) return empty;

  const t = TEXT[lang];
  return (
    <section>
      <h2 className="mb-3 text-[22px] font-extrabold tracking-[-0.02em] text-ink sm:text-[26px]">
        {t.title}
        <span className="mt-1 block text-[15px] font-medium tracking-normal text-ink-3">{t.sub}</span>
      </h2>
      <ul className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
        {rows.map(({ pick, event }) => (
          <li key={pick.id}>
            <Link
              href={`/events/${event.id}`}
              data-press
              className="flex h-full items-start gap-3 rounded-[18px] bg-surface p-2 pr-3 outline-none hover:bg-brand-soft focus-visible:ring-2 focus-visible:ring-brand"
            >
              <EventCover event={event} sizes="96px" className="h-14 w-[68px] shrink-0 rounded-[14px]" />
              <span className="min-w-0 flex-1 py-0.5">
                <span className="line-clamp-2 text-[15px] font-bold leading-[1.25] text-ink">{event.title}</span>
                <span className="mt-1 flex items-center gap-2 text-[13px] text-ink-3">
                  {t.until(formatEventDate(event.registrationDeadline, lang))}
                  <DaysChip days={daysLeftUntil(event.registrationDeadline)} lang={lang} />
                </span>
                {(pick.note || pick.teacherName) && (
                  <span className="mt-1.5 flex gap-1.5 text-[14px] leading-snug text-ink-2">
                    <Icon name="megaphone" size={16} className="mt-0.5 shrink-0 text-brand-ink" />
                    <span>{[pick.teacherName, pick.note && `«${pick.note}»`].filter(Boolean).join(': ')}</span>
                  </span>
                )}
              </span>
            </Link>
          </li>
        ))}
      </ul>
    </section>
  );
}
