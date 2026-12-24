/**
 * GET /api/cron/deadline-reminders — ежедневные напоминания о дедлайнах.
 *
 * Запускается Vercel Cron (vercel.json, 03:00 UTC = 09:00 по Астане).
 * Кому пишем: тем, у кого событие в «Моих событиях» со статусом «сохранено»
 * (заявку ещё не подал), за 7 дней и за 1 день до конца регистрации, если
 * ученик не выключил учебные напоминания в профиле.
 *
 * Защита: заголовок Authorization: Bearer <CRON_SECRET> — Vercel Cron
 * отправляет его сам, когда переменная задана. Без секрета роут не работает
 * вовсе: иначе любой мог бы рассылать письма нашим ученикам.
 *
 * Повтор безопасен: каждое отправленное напоминание пишется в
 * deadline_reminders, и второй запуск в тот же день его пропустит.
 * Без RESEND_API_KEY письма не уходят и в журнал ничего не пишется —
 * ответ показывает, что было бы отправлено (удобно проверить вручную).
 */

import { NextResponse } from 'next/server';
import { adminClient } from '@/lib/supabase/admin';
import { almatyDateIso, daysBetween } from '@/lib/date';
import {
  addDaysIso,
  buildReminderEmail,
  reminderKindFor,
  type ReminderItem,
} from '@/lib/notifications/deadlineReminder';
import {
  SITE_URL,
  confirmedEmails,
  cronAuthorized,
  emailEnabled,
  sendEmailBatches,
  type OutgoingEmail,
} from '@/lib/notifications/server';

export const dynamic = 'force-dynamic';
export const maxDuration = 60;

export async function GET(request: Request) {
  if (!process.env.CRON_SECRET) {
    console.error('[deadline-reminders] CRON_SECRET не задан');
    return NextResponse.json({ error: 'cron_not_configured' }, { status: 500 });
  }
  if (!cronAuthorized(request)) {
    return NextResponse.json({ error: 'unauthorized' }, { status: 401 });
  }

  const admin = adminClient();
  if (!admin) {
    return NextResponse.json({ error: 'service_role_missing' }, { status: 500 });
  }

  const today = almatyDateIso();
  // Все дедлайны в ближайшую неделю: окно напоминания, а не точный день (см. reminderKindFor).
  const { data: events, error: eventsError } = await admin
    .from('published_events')
    .select('id, title, registration_deadline')
    .eq('status', 'approved')
    .gte('registration_deadline', today)
    .lte('registration_deadline', addDaysIso(today, 7));
  if (eventsError) {
    console.error('[deadline-reminders] события:', eventsError);
    return NextResponse.json({ error: 'events_failed' }, { status: 500 });
  }
  if (!events?.length) return NextResponse.json({ date: today, sent: 0, recipients: 0 });

  const eventById = new Map(events.map((event) => [event.id as string, event]));
  const eventIds = [...eventById.keys()];

  /*
    Постранично: PostgREST отдаёт не больше 1000 строк за раз. Обрезанный
    журнал означал бы повторные письма тем, кому уже отправили, а обрезанные
    сохранения — тихо пропущенных учеников.
  */
  const [saves, alreadySent] = await Promise.all([
    readAll<{ user_id: string; event_id: string }>((from, to) =>
      admin
        .from('event_saves')
        .select('user_id, event_id')
        .in('event_id', eventIds)
        .eq('status', 'saved')
        .order('user_id')
        .order('event_id')
        .range(from, to),
    ),
    readAll<{ user_id: string; event_id: string; kind: string }>((from, to) =>
      admin
        .from('deadline_reminders')
        .select('user_id, event_id, kind')
        .in('event_id', eventIds)
        .order('user_id')
        .order('event_id')
        .order('kind')
        .range(from, to),
    ),
  ]);
  /*
    Без журнала нельзя: пустой список «уже отправлено» значил бы повторную
    рассылку всем. Лучше пропустить запуск — завтра окно ещё открыто.
  */
  if (!saves || !alreadySent) {
    return NextResponse.json({ error: 'journal_failed' }, { status: 500 });
  }

  const sentKey = (userId: string, eventId: string, kind: string) => `${userId}:${eventId}:${kind}`;
  const sent = new Set((alreadySent ?? []).map((row) => sentKey(row.user_id, row.event_id, row.kind)));

  // Ученик → список событий, по которым сегодня положено напоминание.
  const pending = new Map<string, ReminderItem[]>();
  for (const save of saves ?? []) {
    const event = eventById.get(save.event_id);
    if (!event) continue;
    const kind = reminderKindFor(String(event.registration_deadline).slice(0, 10), today);
    if (!kind || sent.has(sentKey(save.user_id, save.event_id, kind))) continue;
    const list = pending.get(save.user_id) ?? [];
    list.push({
      eventId: save.event_id,
      title: String(event.title),
      deadlineIso: String(event.registration_deadline).slice(0, 10),
      kind,
      daysLeft: daysBetween(today, String(event.registration_deadline).slice(0, 10)),
    });
    pending.set(save.user_id, list);
  }
  if (pending.size === 0) return NextResponse.json({ date: today, sent: 0, recipients: 0 });

  // Уважаем выключенные напоминания и берём имя для обращения.
  const { data: profiles } = await admin
    .from('profiles')
    .select('id, name, role, notify_learning')
    .in('id', [...pending.keys()]);
  const profileById = new Map((profiles ?? []).map((row) => [row.id as string, row]));

  const emailById = await confirmedEmails(admin, pending.keys(), '[deadline-reminders]');

  const dryRun = !emailEnabled();
  const outgoing: (OutgoingEmail & { userId: string; items: ReminderItem[] })[] = [];

  for (const [userId, items] of pending) {
    const profile = profileById.get(userId);
    const email = emailById.get(userId);
    if (!profile || profile.notify_learning === false || !email) continue;
    const firstName = String(profile.name ?? '').split(' ')[0];
    outgoing.push({ ...buildReminderEmail(firstName, items, SITE_URL, profile.role === 'student'), to: email, userId, items });
  }

  // Журнал пишется после каждого пакета: оборванный запуск не повторит отправленное.
  const sentCount = dryRun
    ? outgoing.length
    : await sendEmailBatches(outgoing, '[deadline-reminders]', async (batch) => {
        const log = batch.flatMap((item) =>
          item.items.map((reminder) => ({ user_id: item.userId, event_id: reminder.eventId, kind: reminder.kind })),
        );
        const { error } = await admin.from('deadline_reminders').upsert(log, { ignoreDuplicates: true });
        if (error) console.error('[deadline-reminders] журнал:', error);
      });

  console.log(`[deadline-reminders] ${today}: ${dryRun ? 'dry-run, ' : ''}${sentCount} писем`);
  return NextResponse.json({ date: today, dryRun, sent: sentCount, recipients: pending.size });
}

/** Все строки по страницам по 1000; null — если хоть одна страница не прочиталась. */
async function readAll<T>(
  page: (from: number, to: number) => PromiseLike<{ data: unknown[] | null; error: unknown }>,
): Promise<T[] | null> {
  const rows: T[] = [];
  for (let from = 0; from < 50_000; from += 1000) {
    const { data, error } = await page(from, from + 999);
    if (error) {
      console.error('[deadline-reminders] сохранения/журнал:', error);
      return null;
    }
    rows.push(...((data ?? []) as T[]));
    if (!data || data.length < 1000) break;
  }
  return rows;
}
