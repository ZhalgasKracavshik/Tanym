'use client';

/**
 * Переписка с наставником: своя у каждого задания.
 *
 * Лежит вне страницы, поэтому переключение между заданиями ничего не
 * стирает, а ответ, пришедший после переключения, попадает в свою
 * переписку, а не в чужую. Текст хранится в sessionStorage: переживает
 * перезагрузку, но на школьном компьютере его не увидит следующий.
 */

import { useCallback, useSyncExternalStore } from 'react';
import type { SocraticRequest, SocraticResponse } from '@/lib/ai/contracts';
import type { Language } from '@/lib/i18n';
import type { ChatMessage, Profile } from '@/lib/types';

/** Почему сообщение не дошло. Для `limit` известно, через сколько секунд повторить. */
export interface Failure {
  text: string;
  reason: 'network' | 'limit' | 'session';
  wait: number;
}

export interface Dialogue {
  messages: ChatMessage[];
  solved: boolean;
  /** Ученик открыл полное решение. */
  revealed: boolean;
  waiting: boolean;
  failure: Failure | null;
  /** Растёт с каждым запросом и сбросом: по нему узнаётся опоздавший ответ. */
  turn: number;
}

const EMPTY: Dialogue = { messages: [], solved: false, revealed: false, waiting: false, failure: null, turn: 0 };
const PREFIX = 'altynjol:talk:';
const memory = new Map<string, Dialogue>();
const listeners = new Set<() => void>();

function read(key: string): Dialogue {
  const kept = memory.get(key);
  if (kept) return kept;
  let dialogue = EMPTY;
  try {
    const saved = JSON.parse(sessionStorage.getItem(PREFIX + key) ?? 'null') as Partial<Dialogue> | null;
    if (saved && Array.isArray(saved.messages)) {
      dialogue = { ...EMPTY, messages: saved.messages, solved: saved.solved === true, revealed: saved.revealed === true };
    }
  } catch {
    // Запись испорчена или хранилище закрыто: начинаем разговор заново.
  }
  memory.set(key, dialogue);
  return dialogue;
}

function write(key: string, patch: Partial<Dialogue>) {
  const next = { ...read(key), ...patch };
  memory.set(key, next);
  try {
    const { messages, solved, revealed } = next;
    if (messages.length || revealed) sessionStorage.setItem(PREFIX + key, JSON.stringify({ messages, solved, revealed }));
    else sessionStorage.removeItem(PREFIX + key);
  } catch {
    // Места нет: переписка доживёт до закрытия вкладки.
  }
  listeners.forEach((listener) => listener());
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

async function ask(key: string, taskId: string, text: string, history: ChatMessage[], language: Language, profile: Profile | null, onSolved: () => void) {
  const turn = read(key).turn + 1;
  write(key, { waiting: true, failure: null, turn });
  const fail = (reason: Failure['reason'], wait = 0) => {
    if (read(key).turn === turn) write(key, { waiting: false, failure: { text, reason, wait } });
  };
  try {
    const body: SocraticRequest = { taskId, language, message: text, history, profile };
    const response = await fetch('/api/ai/socratic', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
    if (response.status === 429) return fail('limit', Number(response.headers.get('Retry-After')) || 60);
    if (response.status === 401) return fail('session');
    if (!response.ok) return fail('network');
    const data = (await response.json()) as SocraticResponse;
    // Пока ответ ехал, разговор начали заново.
    if (read(key).turn !== turn) return;
    write(key, {
      waiting: false,
      solved: data.solved || read(key).solved,
      messages: [...read(key).messages, { role: 'assistant', content: data.text, at: new Date().toISOString(), live: data.live }],
    });
    if (data.solved) onSolved();
  } catch {
    fail('network');
  }
}

export function useDialogue(key: string, taskId: string, language: Language, profile: Profile | null, onSolved: () => void) {
  const dialogue = useSyncExternalStore(
    subscribe,
    () => read(key),
    () => EMPTY,
  );

  const send = useCallback(
    (text: string) => {
      const trimmed = text.trim();
      const { messages, waiting, solved } = read(key);
      if (!trimmed || waiting || solved) return;
      write(key, { messages: [...messages, { role: 'user', content: trimmed, at: new Date().toISOString() }] });
      void ask(key, taskId, trimmed, messages, language, profile, onSolved);
    },
    [key, taskId, language, profile, onSolved],
  );

  /** Сообщение уже в переписке: уходит то же самое ещё раз. */
  const retry = useCallback(() => {
    const { messages, failure } = read(key);
    if (!failure) return;
    void ask(key, taskId, failure.text, messages.slice(0, -1), language, profile, onSolved);
  }, [key, taskId, language, profile, onSolved]);

  const restart = useCallback(() => write(key, { ...EMPTY, turn: read(key).turn + 1 }), [key]);
  const reveal = useCallback(() => write(key, { revealed: true }), [key]);

  return { dialogue, send, retry, restart, reveal };
}
