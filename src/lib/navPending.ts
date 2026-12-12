'use client';

/**
 * Состояние «переход начат, но ещё не завершён».
 *
 * Зачем. В App Router после нажатия на ссылку страница остаётся прежней,
 * пока сервер не отдаст новую: меню не меняется, ничего не движется, и
 * кажется, что нажатие не сработало. Здесь запоминается, КУДА человек
 * нажал, — и меню сразу подсвечивает новую вкладку, на ней крутится
 * кольцо, а сверху идёт полоска прогресса. Как только адрес поменялся
 * (RouteProgress), состояние сбрасывается.
 *
 * Хранилище вне React: нажатие ловится одним слушателем на документе
 * (RouteProgress), а читают его меню, полоска и шторка — разные ветки дерева.
 */

import { useSyncExternalStore } from 'react';

export interface NavState {
  /** Куда нажали (путь с query), пока переход не завершён. */
  pending: string | null;
  /** Номер перехода: по нему полоска прогресса запускается заново. */
  id: number;
  /** Переход завершён — полоска дорисовывается и гаснет. */
  done: boolean;
}

const IDLE: NavState = { pending: null, id: 0, done: true };

let state: NavState = IDLE;
const listeners = new Set<() => void>();

function emit(next: NavState) {
  state = next;
  listeners.forEach((listener) => listener());
}

/** Не дольше этого ждём смены адреса: нажатие могло ничего не открыть. */
const FAILSAFE_MS = 12_000;

export function startNav(href: string) {
  const id = state.id + 1;
  emit({ pending: href, id, done: false });
  setTimeout(() => {
    if (state.id === id) finishNav();
  }, FAILSAFE_MS);
}

export function finishNav() {
  if (state.done) return;
  emit({ pending: null, id: state.id, done: true });
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

export function useNavState(): NavState {
  return useSyncExternalStore(
    subscribe,
    () => state,
    () => IDLE,
  );
}

/** Путь (без query), в который идёт переход, или null. */
export function usePendingPath(): string | null {
  const { pending } = useNavState();
  return pending ? pending.split('?')[0] : null;
}
