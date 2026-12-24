'use client';

/**
 * Что ученик уже отправил в достижения за событие.
 *
 * Событие прошло, участие отмечено, и следующий шаг — результат. Если он уже
 * отправлен, вместо «Добавить результат» показываем, что с заявкой. Читаются
 * только свои строки: id берётся из сессии, а чужое закрывает RLS.
 */

import { useEffect, useMemo, useState } from 'react';
import { awardFor } from '@/lib/city';
import type { SchoolEvent } from '@/lib/events';
import type { AchievementStatus } from '@/lib/portfolio';
import { createClient } from './client';
import { useSchoolAuth } from './useSchoolAuth';

interface ResultRow {
  id: string;
  title: string;
  category: string;
  happened_on: string;
  status: AchievementStatus;
}

/** Функция «событие → отправленный результат»; null, пока не известно. */
export function useEventResults(enabled: boolean): ((event: SchoolEvent) => ResultRow | null) | null {
  const { profile } = useSchoolAuth();
  const userId = enabled && profile?.role === 'student' ? profile.id : null;
  const [loaded, setLoaded] = useState<{ userId: string; rows: ResultRow[] } | null>(null);

  useEffect(() => {
    if (!userId) return;
    let cancelled = false;
    void createClient()
      .from('portfolio_achievements')
      .select('id,title,category,happened_on,status')
      .eq('student_id', userId)
      .order('created_at', { ascending: false })
      .then(({ data, error }) => {
        if (cancelled) return;
        // Не загрузилось: предложим добавить, а повтор всё равно остановит база.
        if (error) console.error('portfolio_achievements:', error.message);
        setLoaded({ userId, rows: (data as ResultRow[] | null) ?? [] });
      });
    return () => {
      cancelled = true;
    };
  }, [userId]);

  const rows = loaded && loaded.userId === userId ? loaded.rows : null;
  return useMemo(() => (rows ? (event) => awardFor(event, rows) ?? null : null), [rows]);
}
