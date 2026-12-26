'use client';

/**
 * Черновик формы: набранное не пропадает, если уйти со страницы и вернуться.
 *
 * Текст лежит в sessionStorage: переживает перезагрузку, но не закрытие
 * вкладки, поэтому на школьном компьютере его не увидит следующий. Файлы
 * остаются только в памяти. В ключ входит id человека. Без ключа (правка
 * готовой записи) черновик никуда не пишется.
 */

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';

const PREFIX = 'altynjol:draft:';
const memory = new Map<string, object>();

function read<T extends object>(key: string): Partial<T> | null {
  const kept = memory.get(key);
  if (kept) return kept as Partial<T>;
  try {
    const raw = sessionStorage.getItem(PREFIX + key);
    const parsed: unknown = raw ? JSON.parse(raw) : null;
    return parsed && typeof parsed === 'object' && !Array.isArray(parsed) ? (parsed as Partial<T>) : null;
  } catch {
    return null;
  }
}

function drop(key: string) {
  memory.delete(key);
  try {
    sessionStorage.removeItem(PREFIX + key);
  } catch {
    // Хранилище закрыто настройками браузера: черновик жил только в памяти.
  }
}

export function useDraft<T extends object>(
  key: string | null,
  initial: T,
  /** Поля, которые нельзя записать текстом: файлы. */
  files: readonly (keyof T)[] = [],
) {
  // Исходные значения запоминаются один раз: с ними сравнивается, менялось ли что-то.
  const [base] = useState(initial);
  const [saved] = useState(() => (key ? read<T>(key) : null));
  const [draft, setDraft] = useState<T>({ ...base, ...saved });
  const [restored, setRestored] = useState(saved !== null);
  const closed = useRef(false);

  const dirty = useMemo(
    () => (Object.keys(base) as (keyof T)[]).some((name) => JSON.stringify(base[name]) !== JSON.stringify(draft[name])),
    [base, draft],
  );

  useEffect(() => {
    if (!key || closed.current) return;
    if (!dirty) {
      drop(key);
      return;
    }
    memory.set(key, draft);
    const text = { ...draft };
    for (const name of files) delete text[name];
    try {
      sessionStorage.setItem(PREFIX + key, JSON.stringify(text));
    } catch {
      // Места нет или хранилище закрыто: остаётся память.
    }
  }, [key, draft, dirty, files]);

  // Перезагрузка и закрытие вкладки: браузер переспросит сам.
  useEffect(() => {
    if (!dirty) return;
    const warn = (event: BeforeUnloadEvent) => {
      if (!closed.current) event.preventDefault();
    };
    window.addEventListener('beforeunload', warn);
    return () => window.removeEventListener('beforeunload', warn);
  }, [dirty]);

  const patch = useCallback((change: Partial<T>) => setDraft((current) => ({ ...current, ...change })), []);

  /** Начать заново. */
  const reset = useCallback(() => {
    if (key) drop(key);
    setDraft(base);
    setRestored(false);
  }, [key, base]);

  /** Отправлено: черновик больше не нужен, форма уходит с экрана. */
  const finish = useCallback(() => {
    closed.current = true;
    if (key) drop(key);
  }, [key]);

  return { draft, patch, dirty, restored, reset, finish };
}
