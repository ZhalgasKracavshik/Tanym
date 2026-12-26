/**
 * GET /api/cron/push-reminders — одно уведомление в день на телефон.
 *
 * Vercel Cron, 11:00 UTC = 16:00 по Астане: уроки кончились, до вечера есть
 * время сделать шаг. Что прислать, решает lib/notifications/push.ts.
 *
 * Повтор безопасен: день занимается в push_subscriptions.last_sent_on до
 * отправки. Лучше потерять одно уведомление при сбое, чем прислать два.
 * Без ключей VAPID роут ничего не делает. Защита — CRON_SECRET, как у писем.
 */

import { NextResponse } from 'next/server';
import * as webpush from 'web-push';
import { almatyDateIso } from '@/lib/date';
import { rowToPlan, type EventPlan } from '@/lib/eventPlan';
import type { Language } from '@/lib/types';
import { isQuietHour, pickPush, type PushCandidate, type PushMessage } from '@/lib/notifications/push';
import { cronAuthorized, readAll, SITE_URL } from '@/lib/notifications/server';
import { isPushEndpoint } from '@/lib/pushEndpoint';
import { adminClient } from '@/lib/supabase/admin';

export const dynamic = 'force-dynamic';
export const maxDuration = 60;

const LOG = '[push-reminders]';
/** Сколько людей читаем за запрос: длинный список id не помещается в адрес. */
const CHUNK = 100;
const PARALLEL = 20;

interface Subscription {
  endpoint: string;
  user_id: string;
  p256dh: string;
  auth: string;
  lang: Language;
}

export async function GET(request: Request) {
  if (!process.env.CRON_SECRET) {
    console.error(`${LOG} CRON_SECRET не задан`);
    return NextResponse.json({ error: 'cron_not_configured' }, { status: 500 });
  }
  if (!cronAuthorized(request)) return NextResponse.json({ error: 'unauthorized' }, { status: 401 });

  const publicKey = process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY;
  const privateKey = process.env.VAPID_PRIVATE_KEY;
  if (!publicKey || !privateKey) return NextResponse.json({ skipped: 'vapid_not_configured', sent: 0 });
  if (isQuietHour()) return NextResponse.json({ skipped: 'quiet_hours', sent: 0 });

  const admin = adminClient();
  if (!admin) return NextResponse.json({ error: 'service_role_missing' }, { status: 500 });

  const today = almatyDateIso();
  const subscriptions = await readAll<Subscription>(LOG, (from, to) =>
    admin
      .from('push_subscriptions')
      .select('endpoint, user_id, p256dh, auth, lang')
      .or(`last_sent_on.is.null,last_sent_on.lt.${today}`)
      .order('endpoint')
      .range(from, to),
  );
  if (!subscriptions) return NextResponse.json({ error: 'subscriptions_failed' }, { status: 500 });

  const users = [...new Set(subscriptions.map((row) => row.user_id))];
  const candidates = new Map<string, PushCandidate[]>();
  for (let start = 0; start < users.length; start += CHUNK) {
    const chunk = await loadCandidates(admin, users.slice(start, start + CHUNK), today);
    if (!chunk) return NextResponse.json({ error: 'read_failed' }, { status: 500 });
    chunk.forEach((list, userId) => candidates.set(userId, list));
  }

  const outgoing = subscriptions.flatMap((row) => {
    const message = isPushEndpoint(row.endpoint) ? pickPush(candidates.get(row.user_id) ?? [], today, row.lang) : null;
    return message ? [{ row, message }] : [];
  });

  const send = async ({ row, message }: { row: Subscription; message: PushMessage }): Promise<boolean> => {
    // Занимаем день: параллельный запуск получит ноль строк и пройдёт мимо.
    const { data: claimed, error } = await admin
      .from('push_subscriptions')
      .update({ last_sent_on: today })
      .eq('endpoint', row.endpoint)
      .eq('user_id', row.user_id)
      .or(`last_sent_on.is.null,last_sent_on.lt.${today}`)
      .select('endpoint');
    if (error || !claimed?.length) {
      if (error) console.error(`${LOG} отметка дня:`, error.message);
      return false;
    }
    try {
      await webpush.sendNotification({ endpoint: row.endpoint, keys: { p256dh: row.p256dh, auth: row.auth } }, JSON.stringify(message), {
        vapidDetails: { subject: SITE_URL, publicKey, privateKey },
        // Четыре часа: к ночи недоставленное уже не нужно.
        TTL: 4 * 60 * 60,
        timeout: 8000,
      });
      return true;
    } catch (cause) {
      const status = (cause as { statusCode?: number }).statusCode;
      // Браузер отписался или приложение удалено: адрес больше не оживёт.
      if (status === 404 || status === 410) await admin.from('push_subscriptions').delete().eq('endpoint', row.endpoint);
      else console.error(`${LOG} отправка:`, status ?? (cause as Error).message);
      return false;
    }
  };

  let sent = 0;
  for (let start = 0; start < outgoing.length; start += PARALLEL) {
    const results = await Promise.all(outgoing.slice(start, start + PARALLEL).map(send));
    sent += results.filter(Boolean).length;
  }
  console.log(`${LOG} ${today}: ${sent} из ${outgoing.length}`);
  return NextResponse.json({ date: today, sent, planned: outgoing.length });
}

/** Сохранённые события и планы людей, у которых напоминания не выключены. null — база не ответила. */
async function loadCandidates(admin: NonNullable<ReturnType<typeof adminClient>>, userIds: string[], today: string): Promise<Map<string, PushCandidate[]> | null> {
  const [profiles, saves, plans] = await Promise.all([
    readAll<{ id: string; notify_learning: boolean | null }>(LOG, (from, to) =>
      admin.from('profiles').select('id, notify_learning').in('id', userIds).order('id').range(from, to),
    ),
    readAll<{ user_id: string; status: string; event: { id: string; title: string; type: string; registration_deadline: string; starts_at: string } }>(LOG, (from, to) =>
      admin
        .from('event_saves')
        .select('user_id, status, event:published_events!inner(id, title, type, registration_deadline, starts_at)')
        .in('user_id', userIds)
        .in('status', ['saved', 'applied'])
        .eq('event.status', 'approved')
        .gte('event.starts_at', today)
        .order('user_id')
        .order('event_id')
        .range(from, to),
    ),
    readAll<{ user_id: string; event_id: string; days: number[]; done: string[]; started_on: string }>(LOG, (from, to) =>
      admin
        .from('event_plans')
        .select('user_id, event_id, days, done, started_on')
        .in('user_id', userIds)
        .order('user_id')
        .order('event_id')
        .range(from, to),
    ),
  ]);
  if (!profiles || !saves || !plans) return null;

  const allowed = new Set(profiles.filter((row) => row.notify_learning !== false).map((row) => row.id));
  const planOf = new Map<string, EventPlan>(plans.map((row) => [`${row.user_id}:${row.event_id}`, rowToPlan(row)]));
  const result = new Map<string, PushCandidate[]>();
  for (const { user_id, status, event } of saves) {
    if (!allowed.has(user_id)) continue;
    const list = result.get(user_id) ?? [];
    list.push({
      eventId: event.id,
      title: event.title,
      type: event.type,
      registrationDeadline: event.registration_deadline.slice(0, 10),
      startsAt: event.starts_at.slice(0, 10),
      applied: status === 'applied',
      plan: planOf.get(`${user_id}:${event.id}`) ?? null,
    });
    result.set(user_id, list);
  }
  return result;
}
