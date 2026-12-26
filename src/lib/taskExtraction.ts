'use client';

/**
 * Задания из PDF выписывает сервер, и это занимает до минуты.
 *
 * Держать учителя всё это время на форме незачем: форма запускает разбор и
 * уводит на страницу материала, а та узнаёт отсюда, что он ещё идёт, и
 * обновляется сама. Поэтому состояние лежит вне страниц.
 */

import { useSyncExternalStore } from 'react';

export interface Extraction {
  status: 'done' | 'empty' | 'failed' | 'unavailable' | 'too_large' | 'not_pdf' | 'limit';
  count: number;
}

const running = new Set<string>();
const listeners = new Set<() => void>();
const changed = () => listeners.forEach((listener) => listener());

export async function extractTasks(materialId: string): Promise<Extraction> {
  running.add(materialId);
  changed();
  try {
    const response = await fetch('/api/archive/extract', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ materialId }),
    });
    if (response.status === 429) return { status: 'limit', count: 0 };
    const data = (await response.json().catch(() => null)) as Partial<Extraction> | null;
    return { status: response.ok && data?.status ? data.status : 'failed', count: data?.count ?? 0 };
  } catch {
    return { status: 'failed', count: 0 };
  } finally {
    running.delete(materialId);
    changed();
  }
}

/** Идёт ли разбор файла прямо сейчас, в этой вкладке. */
export function useExtracting(materialId: string): boolean {
  return useSyncExternalStore(
    (listener) => {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    () => running.has(materialId),
    () => false,
  );
}
