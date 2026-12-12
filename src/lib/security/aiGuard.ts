/**
 * Общий вход для всех роутов, которые могут обратиться к модели.
 *
 * Порядок проверок намеренно один и тот же везде:
 * 1. частота по IP (дешёвая, до похода в Supabase Auth);
 * 2. пользователь — только из серверной сессии (getUser проверяет токен
 *    у Supabase, а не верит куке);
 * 3. квота этого пользователя на минуту и сутки.
 *
 * Возвращает либо пользователя, либо готовый ответ-отказ.
 */

import { NextResponse } from 'next/server';
import type { User } from '@supabase/supabase-js';
import { createClient } from '@/lib/supabase/server';
import { checkRateLimit, clientKeyFromRequest } from '@/lib/ai/rate-limit';
import { checkAiQuota, type AiQuotaKind } from './aiQuota';

type Guarded = { ok: true; user: User } | { ok: false; response: NextResponse<{ error: string }> };

function tooMany(retryAfter: number, message: string): NextResponse<{ error: string }> {
  return NextResponse.json(
    { error: message },
    { status: 429, headers: { 'Retry-After': String(Math.max(1, retryAfter)) } },
  );
}

export async function guardAiRequest(
  request: Request,
  kind: AiQuotaKind = 'chat',
  options: { chargeQuota?: boolean } = {},
): Promise<Guarded> {
  const ip = checkRateLimit(clientKeyFromRequest(request));
  if (!ip.allowed) {
    const wait = ip.retryAfterSeconds ?? 60;
    return { ok: false, response: tooMany(wait, `Слишком много запросов. Повторите через ${wait} с.`) };
  }

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) {
    return { ok: false, response: NextResponse.json({ error: 'unauthenticated' }, { status: 401 }) };
  }

  if (options.chargeQuota !== false) {
    const refusal = await chargeAiQuota(user.id, kind);
    if (refusal) return { ok: false, response: refusal };
  }

  return { ok: true, user };
}

/** Списать единицу квоты отдельно — когда модель нужна не на каждом запросе роута. */
export async function chargeAiQuota(userId: string, kind: AiQuotaKind): Promise<NextResponse<{ error: string }> | null> {
  const quota = await checkAiQuota(userId, kind);
  if (quota.allowed) return null;
  const message =
    quota.window === 'day'
      ? 'Дневной лимит запросов к наставнику исчерпан. Попробуйте завтра.'
      : `Слишком много запросов. Повторите через ${quota.retryAfterSeconds} с.`;
  return tooMany(quota.retryAfterSeconds, message);
}
