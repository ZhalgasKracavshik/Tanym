'use client';

/**
 * Состояние города ученика для карточки в кабинете и ответы администратора,
 * которых он ещё не видел.
 *
 * Правила те же, что на странице /city: подтверждённые достижения строят
 * районы, отмеченное участие попадает в летопись. Читаются только свои
 * строки: id берётся из сессии (профиль), а чужое закрывает RLS.
 *
 * Что уже показано, помнит само устройство: это не данные ученика, а память
 * о том, что здание при нём уже росло.
 */

import { useCallback, useEffect, useState } from 'react';
import { almatyDateIso } from '@/lib/date';
import { cityHistory, cityNews, cityProgress, type CityDecision, type CityEvent } from '@/lib/city';
import { createClient } from './client';
import { useSchoolAuth } from './useSchoolAuth';

export type MyCity = ReturnType<typeof cityProgress> & {
  pending: number;
  self: number;
  /** Подтвердили с прошлого визита: эти здания вырастут на глазах. */
  grown: CityDecision[];
  /** Уровни города до них. */
  before: number[];
};

interface State {
  userId: string;
  city: MyCity | null;
  /** Вернули на исправление, и ученик об этом ещё не знает. */
  returned: CityDecision | null;
}

const seenKey = (userId: string) => `aj-city-seen:${userId}`;

function readSeen(userId: string): Set<string> | null {
  try {
    const saved = window.localStorage.getItem(seenKey(userId));
    return saved === null ? null : new Set(saved.split(' ').filter(Boolean));
  } catch {
    return null;
  }
}

function addSeen(userId: string, ids: string[]) {
  try {
    window.localStorage.setItem(seenKey(userId), [...new Set([...(readSeen(userId) ?? []), ...ids])].join(' '));
  } catch {
    // Хранилище закрыто: новость покажется ещё раз.
  }
}

/** settled: ответ пришёл, даже если это отказ. До него картинку города выбирать рано. */
export function useMyCity(): { city: MyCity | null; returned: CityDecision | null; settled: boolean; markSeen: (ids: string[]) => void } {
  const { profile } = useSchoolAuth();
  const userId = profile?.role === 'student' ? profile.id : null;
  const [state, setState] = useState<State | null>(null);
  const own = state?.userId === userId ? state : null;
  const waiting = (own?.city?.pending ?? 0) > 0;

  useEffect(() => {
    if (!userId) return;
    let cancelled = false;
    void loadCity(userId).then((next) => {
      if (!cancelled) setState((now) => merge(now, next));
    });
    return () => {
      cancelled = true;
    };
  }, [userId]);

  // Заявка на проверке: вернулись на страницу, и ответ мог уже прийти.
  useEffect(() => {
    if (!userId || !waiting) return;
    let cancelled = false;
    const back = () => {
      if (document.visibilityState !== 'visible') return;
      void loadCity(userId).then((next) => {
        if (!cancelled) setState((now) => merge(now, next));
      });
    };
    document.addEventListener('visibilitychange', back);
    return () => {
      cancelled = true;
      document.removeEventListener('visibilitychange', back);
    };
  }, [userId, waiting]);

  const markSeen = useCallback(
    (ids: string[]) => {
      if (!userId) return;
      addSeen(userId, ids);
      setState((now) => (now?.returned && ids.includes(now.returned.id) ? { ...now, returned: null } : now));
    },
    [userId],
  );

  return { city: own?.city ?? null, returned: own?.returned ?? null, settled: own !== null, markSeen };
}

/** Обновление не отнимает показанное: ни город при обрыве сети, ни здание, которое ещё растёт. */
function merge(now: State | null, next: State): State {
  if (now?.userId !== next.userId || !now.city) return next;
  if (!next.city) return now;
  const { grown, before } = now.city;
  return grown.length && !next.city.grown.length ? { ...next, city: { ...next.city, grown, before } } : next;
}

async function loadCity(userId: string): Promise<State> {
  const db = createClient();
  const today = almatyDateIso();
  const [awards, saves] = await Promise.all([
    db
      .from('portfolio_achievements')
      .select('id,title,category,happened_on,points,status,review_note,created_at,reviewed_at')
      .eq('student_id', userId)
      .overrideTypes<CityDecision[], { merge: false }>(),
    db
      .from('event_saves')
      .select('event:published_events!inner(title,subject_id,starts_at)')
      .eq('user_id', userId)
      .eq('status', 'participated')
      .eq('event.status', 'approved')
      .lte('event.starts_at', today)
      .overrideTypes<{ event: CityEvent }[], { merge: false }>(),
  ]);
  if (awards.error) return { userId, city: null, returned: null };

  const seen = readSeen(userId);
  const { grown, returned } = cityNews(awards.data, seen, today);
  // Первый раз на этом устройстве: всё, что показывать не будем, сразу считаем виденным.
  if (!seen) addSeen(userId, awards.data.filter((row) => row.status !== 'pending' && row !== returned && !grown.includes(row)).map((row) => row.id));

  const approved = awards.data.filter((row) => row.status === 'approved' && row.happened_on <= today);
  const visits = (saves.data ?? []).flatMap((row) => row.event ?? []);
  const history = cityHistory(approved, visits, today);
  const progress = cityProgress(history);
  return {
    userId,
    returned,
    city: {
      ...progress,
      pending: awards.data.filter((row) => row.status === 'pending').length,
      self: history.length - progress.awards,
      grown,
      before: cityProgress(cityHistory(approved.filter((row) => !grown.includes(row)), visits, today)).tiers,
    },
  };
}
