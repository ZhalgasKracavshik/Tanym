'use client';

/**
 * Какие задания архива уже решены: галочки у номеров и «Решено 2 из 3».
 *
 * Отметки лежат в браузере, у каждого человека свои: на школьном
 * компьютере следующий не увидит чужих. Засчитывает задание сервер
 * (/api/ai/socratic), а здесь только память о его ответе. Баллов за неё
 * нет, поэтому подделывать её незачем.
 */

import { useCallback, useSyncExternalStore } from 'react';

const PREFIX = 'altynjol:solved:';
const EMPTY: ReadonlySet<string> = new Set();
const cache = new Map<string, ReadonlySet<string>>();
const listeners = new Set<() => void>();

function read(userId: string): ReadonlySet<string> {
  const kept = cache.get(userId);
  if (kept) return kept;
  let solved: ReadonlySet<string> = EMPTY;
  try {
    const parsed: unknown = JSON.parse(localStorage.getItem(PREFIX + userId) ?? '[]');
    if (Array.isArray(parsed)) solved = new Set(parsed.filter((item): item is string => typeof item === 'string'));
  } catch {
    // Хранилище закрыто или запись испорчена: начинаем с чистого листа.
  }
  cache.set(userId, solved);
  return solved;
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

/** Ключ задания: тот же, что уходит наставнику. */
export function useSolvedTasks(userId: string | undefined) {
  const solved = useSyncExternalStore(
    subscribe,
    () => (userId ? read(userId) : EMPTY),
    () => EMPTY,
  );
  const mark = useCallback(
    (taskKey: string) => {
      if (!userId || read(userId).has(taskKey)) return;
      const next = new Set(read(userId)).add(taskKey);
      cache.set(userId, next);
      try {
        localStorage.setItem(PREFIX + userId, JSON.stringify([...next]));
      } catch {
        // Не записалось: отметка доживёт до закрытия вкладки.
      }
      listeners.forEach((listener) => listener());
    },
    [userId],
  );
  return { solved, mark };
}
