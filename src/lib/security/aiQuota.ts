/**
 * Квота на обращения к модели — на ПОЛЬЗОВАТЕЛЯ, а не только на адрес.
 *
 * Зачем поверх lib/ai/rate-limit.ts. Тот счётчик считает запросы с одного
 * IP за минуту и живёт в памяти инстанса. Этого мало по двум причинам:
 * - за школьным NAT сидит целый класс, и лимит по адресу либо душит всех,
 *   либо слишком щедр к одному;
 * - суточного потолка не было вовсе: скрипт, укладывающийся в минутный
 *   лимит, за сутки выжигал бы всю платную квоту ключа.
 *
 * Здесь два окна на каждого вошедшего: минута и сутки. Идентификатор берётся
 * только из серверной сессии (вызывающий передаёт user.id после getUser()),
 * никогда из тела запроса. С Upstash счётчик общий для всех инстансов, без
 * него — в памяти (для локальной разработки).
 *
 * Fail closed по суткам не делаем: если Upstash недоступен, пропускаем, как
 * и общий ограничитель. Модель на пилоте выключена (AI_LIVE), а включённая
 * стоит за минутным лимитом по IP — полная остановка продукта из-за сбоя
 * Redis хуже, чем несколько лишних запросов.
 */

import { Ratelimit } from '@upstash/ratelimit';
import { Redis } from '@upstash/redis';

export type AiQuotaKind = 'chat' | 'extract';

interface Window {
  limit: number;
  windowMs: number;
}

function envInt(name: string, fallback: number): number {
  const value = Number(process.env[name]);
  return Number.isInteger(value) && value > 0 ? value : fallback;
}

/** Пределы. Сутки по умолчанию: 150 реплик наставнику и 20 разборов PDF. */
export function aiQuotaWindows(kind: AiQuotaKind): { minute: Window; day: Window } {
  if (kind === 'extract') {
    return {
      minute: { limit: 3, windowMs: 60_000 },
      day: { limit: envInt('AI_EXTRACT_DAILY_LIMIT', 20), windowMs: 86_400_000 },
    };
  }
  return {
    minute: { limit: envInt('AI_MINUTE_LIMIT', 10), windowMs: 60_000 },
    day: { limit: envInt('AI_DAILY_LIMIT', 150), windowMs: 86_400_000 },
  };
}

export interface AiQuotaVerdict {
  allowed: boolean;
  retryAfterSeconds: number;
  /** Какое окно исчерпано: для понятного сообщения пользователю. */
  window?: 'minute' | 'day';
}

/* ---------- Счётчик в памяти (fallback и тесты) ---------- */

const memory = new Map<string, number[]>();

export function checkMemoryWindow(key: string, window: Window, now = Date.now()): AiQuotaVerdict {
  const start = now - window.windowMs;
  const recent = (memory.get(key) ?? []).filter((t) => t > start);
  if (recent.length >= window.limit) {
    memory.set(key, recent);
    return { allowed: false, retryAfterSeconds: Math.max(1, Math.ceil((recent[0] + window.windowMs - now) / 1000)) };
  }
  recent.push(now);
  memory.set(key, recent);
  if (memory.size > 5_000) {
    for (const [k, list] of memory) if (list.every((t) => t <= start)) memory.delete(k);
  }
  return { allowed: true, retryAfterSeconds: 0 };
}

/** Только для тестов. */
export function resetAiQuotaMemory(): void {
  memory.clear();
}

/* ---------- Upstash ---------- */

const url = process.env.UPSTASH_REDIS_REST_URL;
const token = process.env.UPSTASH_REDIS_REST_TOKEN;
const redis = url && token ? new Redis({ url, token }) : null;
const limiters = new Map<string, Ratelimit>();

function upstashLimiter(kind: AiQuotaKind, name: 'minute' | 'day', window: Window): Ratelimit | null {
  if (!redis) return null;
  const id = `${kind}:${name}`;
  let limiter = limiters.get(id);
  if (!limiter) {
    limiter = new Ratelimit({
      redis,
      limiter: Ratelimit.fixedWindow(window.limit, `${Math.round(window.windowMs / 1000)} s`),
      prefix: `tanym:ai:${id}`,
    });
    limiters.set(id, limiter);
  }
  return limiter;
}

/**
 * Проверить и списать одну единицу квоты пользователя.
 * userId — строго из серверной сессии.
 */
export async function checkAiQuota(userId: string, kind: AiQuotaKind): Promise<AiQuotaVerdict> {
  const windows = aiQuotaWindows(kind);
  for (const name of ['minute', 'day'] as const) {
    const window = windows[name];
    const limiter = upstashLimiter(kind, name, window);
    if (!limiter) {
      const verdict = checkMemoryWindow(`${kind}:${name}:${userId}`, window);
      if (!verdict.allowed) return { ...verdict, window: name };
      continue;
    }
    try {
      const { success, reset } = await limiter.limit(userId);
      if (!success) {
        return { allowed: false, retryAfterSeconds: Math.max(1, Math.ceil((reset - Date.now()) / 1000)), window: name };
      }
    } catch (error) {
      console.error('[ai-quota] Upstash недоступен, запрос пропущен:', error);
    }
  }
  return { allowed: true, retryAfterSeconds: 0 };
}
