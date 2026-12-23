'use client';

/**
 * Состояние города ученика для карточки в кабинете.
 *
 * Правила те же, что на странице /city: подтверждённые достижения строят
 * районы, отмеченное участие попадает в летопись. Читаются только свои
 * строки: id берётся из сессии (профиль), а чужое закрывает RLS.
 */

import { useEffect, useState } from 'react';
import { almatyDateIso } from '@/lib/date';
import { cityHistory, cityProgress, type CityEvent } from '@/lib/city';
import { createClient } from './client';
import { useSchoolAuth } from './useSchoolAuth';

export type MyCity = ReturnType<typeof cityProgress> & { pending: number; self: number };

export function useMyCity(): MyCity | null {
  const { profile } = useSchoolAuth();
  const userId = profile?.role === 'student' ? profile.id : null;
  const [state, setState] = useState<{ userId: string; city: MyCity } | null>(null);

  useEffect(() => {
    if (!userId) return;
    let cancelled = false;
    const db = createClient();
    const today = almatyDateIso();
    void Promise.all([
      db
        .from('portfolio_achievements')
        .select('title,category,happened_on,points,status')
        .eq('student_id', userId)
        .in('status', ['approved', 'pending']),
      db
        .from('event_saves')
        .select('event:published_events!inner(title,subject_id,starts_at)')
        .eq('user_id', userId)
        .eq('status', 'participated')
        .eq('event.status', 'approved')
        .lte('event.starts_at', today)
        .overrideTypes<{ event: CityEvent }[], { merge: false }>(),
    ]).then(([awards, saves]) => {
      if (cancelled || awards.error) return;
      const approved = awards.data.filter((row) => row.status === 'approved' && row.happened_on <= today);
      const history = cityHistory(
        approved,
        (saves.data ?? []).flatMap((row) => row.event ?? []),
        today,
      );
      const progress = cityProgress(history);
      setState({
        userId,
        city: {
          ...progress,
          pending: awards.data.length - awards.data.filter((row) => row.status === 'approved').length,
          self: history.length - progress.awards,
        },
      });
    });
    return () => {
      cancelled = true;
    };
  }, [userId]);

  return state && state.userId === userId ? state.city : null;
}
