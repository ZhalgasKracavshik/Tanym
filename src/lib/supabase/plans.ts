'use client';

/**
 * Планы ученика (таблица event_plans, логика дат — lib/eventPlan.ts).
 *
 * Пока миграция event_plans_and_push не применена, план живёт в этом
 * браузере: функция работает, а экран честно говорит, что на другом
 * устройстве плана не будет. Появилась таблица — планы переезжают в неё.
 */

import { useCallback, useEffect, useState } from 'react';
import { toast } from '@/components/ui/Toast';
import { useStore } from '@/components/StoreProvider';
import { almatyDateIso } from '@/lib/date';
import { rowToPlan, type EventPlan, type StepId } from '@/lib/eventPlan';
import type { Dict } from '@/lib/i18n';
import { createClient } from './client';
import { useSchoolAuth } from './useSchoolAuth';

const FAILED: Dict<string> = {
  ru: 'План не сохранился. Проверь связь и попробуй ещё раз.',
  kk: 'Жоспар сақталмады. Байланысты тексеріп, қайталап көр.',
  en: 'The plan was not saved. Check your connection and try again.',
};

const localKey = (userId: string) => `aj-plans:${userId}`;
const toRow = (plan: EventPlan) => ({ event_id: plan.eventId, days: plan.days, done: plan.done, started_on: plan.startedOn });

function readLocal(userId: string): EventPlan[] {
  try {
    const rows = JSON.parse(window.localStorage.getItem(localKey(userId)) ?? '[]');
    return Array.isArray(rows) ? rows.map(rowToPlan) : [];
  } catch {
    return [];
  }
}

function writeLocal(userId: string, plans: EventPlan[]): boolean {
  try {
    if (plans.length) window.localStorage.setItem(localKey(userId), JSON.stringify(plans.map(toRow)));
    else window.localStorage.removeItem(localKey(userId));
    return true;
  } catch {
    return false;
  }
}

/** Таблицы ещё нет: PostgREST не нашёл её в схеме. */
const noTable = (error: { code?: string }) => error.code === 'PGRST205' || error.code === '42P01';

interface Loaded {
  userId: string;
  plans: Map<string, EventPlan>;
  /** План хранится только в этом браузере. */
  local: boolean;
}

export function usePlans() {
  const { profile } = useSchoolAuth();
  const failed = FAILED[useStore().state.language];
  // Шаги и слова рассчитаны на ученика; у остальных ролей плана нет.
  const userId = profile?.role === 'student' ? profile.id : null;
  const [loaded, setLoaded] = useState<Loaded | null>(null);

  useEffect(() => {
    if (!userId) return;
    let cancelled = false;
    async function load(id: string) {
      const db = createClient();
      const { data, error } = await db.from('event_plans').select('event_id, days, done, started_on').eq('user_id', id);
      if (cancelled) return;
      if (error && !noTable(error)) {
        console.error('event_plans:', error.message);
        return;
      }
      const kept = readLocal(id);
      const plans = new Map((data ?? []).map((row) => [row.event_id as string, rowToPlan(row)]));
      if (!error && kept.length) {
        const left: EventPlan[] = [];
        for (const plan of kept) {
          if (plans.has(plan.eventId)) continue;
          const { error: moveError } = await db.from('event_plans').insert({ user_id: id, ...toRow(plan) });
          // 42501 — событие больше не сохранено: такой план не нужен. Остальное попробуем в другой раз.
          if (!moveError) plans.set(plan.eventId, plan);
          else if (moveError.code !== '42501') left.push(plan);
        }
        writeLocal(id, left);
        if (cancelled) return;
      }
      setLoaded({ userId: id, local: Boolean(error), plans: error ? new Map(kept.map((plan) => [plan.eventId, plan])) : plans });
    }
    void load(userId);
    return () => {
      cancelled = true;
    };
  }, [userId]);

  const state = loaded && loaded.userId === userId ? loaded : null;

  /** Меняет план на экране сразу, при отказе базы возвращает прежний. */
  const put = useCallback(
    async (eventId: string, next: EventPlan | null): Promise<boolean> => {
      if (!state) return false;
      const before = state.plans.get(eventId);
      const place = (plan: EventPlan | null | undefined) =>
        setLoaded((now) => {
          if (!now) return now;
          const plans = new Map(now.plans);
          if (plan) plans.set(eventId, plan);
          else plans.delete(eventId);
          return { ...now, plans };
        });
      place(next);

      let ok: boolean;
      if (state.local) {
        const plans = new Map(state.plans);
        if (next) plans.set(eventId, next);
        else plans.delete(eventId);
        ok = writeLocal(state.userId, [...plans.values()]);
      } else {
        const table = createClient().from('event_plans');
        const { error } = !next
          ? await table.delete().eq('user_id', state.userId).eq('event_id', eventId)
          : before
            ? await table.update({ days: next.days, done: next.done, started_on: next.startedOn }).eq('user_id', state.userId).eq('event_id', eventId)
            : await table.insert({ user_id: state.userId, ...toRow(next) });
        if (error) console.error('event_plans:', error.message);
        ok = !error;
      }
      if (!ok) {
        place(before);
        toast.error(failed);
      }
      return ok;
    },
    [state, failed],
  );

  /** Новые дни недели: даты считаются заново от сегодня, отмеченное остаётся. */
  const setDays = useCallback(
    (eventId: string, days: number[]) => {
      const before = state?.plans.get(eventId);
      return put(eventId, { eventId, days: [...days].sort(), done: before?.done ?? [], startedOn: almatyDateIso() });
    },
    [state, put],
  );

  const setDone = useCallback(
    (eventId: string, step: StepId, done: boolean) => {
      const plan = state?.plans.get(eventId);
      if (!plan) return Promise.resolve(false);
      const rest = plan.done.filter((id) => id !== step);
      return put(eventId, { ...plan, done: done ? [...rest, step] : rest });
    },
    [state, put],
  );

  const remove = useCallback((eventId: string) => put(eventId, null), [put]);

  return { plans: state?.plans ?? null, local: state?.local ?? false, setDays, setDone, remove };
}

export type Plans = ReturnType<typeof usePlans>;
