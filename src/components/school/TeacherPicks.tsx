'use client';

/**
 * «От учителя» на «Моём пути»: события, которые учитель школы рекомендовал
 * классу ученика. Пусто — блока нет вовсе: ученику без школы или без
 * рекомендаций незачем видеть пустую рамку.
 */

import Link from '@/lib/navigation';
import { useEffect, useState } from 'react';
import { useSchoolAuth } from '@/lib/supabase/useSchoolAuth';
import { fetchMyRecommendations, type StudentRecommendation } from '@/lib/supabase/schools';
import { daysLeftUntil, formatEventDate, type SchoolEvent } from '@/lib/events';
import type { Language } from '@/lib/types';
import { Icon } from '@/components/Icon';

export function TeacherPicks({ events, lang }: { events: SchoolEvent[]; lang: Language }) {
  const { profile } = useSchoolAuth();
  const studentId = profile?.role === 'student' ? profile.id : null;
  const [picks, setPicks] = useState<StudentRecommendation[]>([]);

  useEffect(() => {
    if (!studentId) return;
    let cancelled = false;
    fetchMyRecommendations().then((rows) => {
      if (!cancelled) setPicks(rows);
    });
    return () => {
      cancelled = true;
    };
  }, [studentId]);

  // Одно событие могли рекомендовать и классу, и параллели — показываем один раз.
  const seen = new Set<string>();
  const rows = picks
    .map((pick) => ({ pick, event: events.find((event) => event.id === pick.eventId) }))
    .filter((row): row is { pick: StudentRecommendation; event: SchoolEvent } => {
      if (!row.event || seen.has(row.pick.eventId)) return false;
      seen.add(row.pick.eventId);
      return true;
    })
    .slice(0, 4);

  if (!studentId || rows.length === 0) return null;

  return (
    <section>
      <div className="mb-3 flex items-baseline justify-between gap-3">
        <h2 className="text-lg font-bold text-ink-900">От учителя</h2>
        <span className="text-xs text-ink-3">рекомендовано вашему классу</span>
      </div>
      <ul className="space-y-2">
        {rows.map(({ pick, event }) => {
          const days = daysLeftUntil(event.registrationDeadline);
          return (
            <li key={pick.id}>
              <Link
                href={`/events/${event.id}`}
                className="flex items-start gap-3 rounded-[var(--radius-card)] border border-line bg-surface p-3 transition-colors hover:border-line-2"
              >
                <span className="mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-[10px] bg-brand-soft text-brand-ink">
                  <Icon name="megaphone" size={16} />
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-[15px] font-semibold text-ink-900">{event.title}</span>
                  <span className="block text-xs text-ink-3">
                    до {formatEventDate(event.registrationDeadline, lang)}
                    {pick.teacherName ? ` · ${pick.teacherName}` : ''}
                  </span>
                  {pick.note && <span className="mt-1 block text-sm text-ink-2">«{pick.note}»</span>}
                </span>
                <span
                  className={`shrink-0 rounded-full px-2 py-0.5 text-xs font-semibold tabular-nums ${
                    days <= 3 ? 'bg-hot-soft text-hot' : 'bg-surface-2 text-ink-2'
                  }`}
                >
                  {days} дн.
                </span>
              </Link>
            </li>
          );
        })}
      </ul>
    </section>
  );
}
