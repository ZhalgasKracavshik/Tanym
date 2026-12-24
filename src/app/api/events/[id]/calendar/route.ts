/**
 * Срок события файлом календаря, с ?day=start — день самого события.
 *
 * Отдельный адрес, а не файл из браузера: iPhone на ответ text/calendar
 * сразу показывает «Добавить в календарь», а собранный на странице файл
 * уходит в «Загрузки», и его ещё нужно найти. Право видеть событие решает
 * база: гостю отдаются только одобренные.
 */

import { deadlineIcs, startIcs } from '@/lib/events';
import { DEFAULT_LOCALE, isUrlLocale, languageFromLocale } from '@/lib/locale';
import { SITE_URL } from '@/lib/site';
import { createClient } from '@/lib/supabase/server';
import { isUuid } from '@/lib/uuid';

export async function GET(request: Request, { params }: RouteContext<'/api/events/[id]/calendar'>) {
  const { id } = await params;
  const missing = () => new Response(null, { status: 404, headers: { 'Cache-Control': 'private, no-store' } });
  if (!isUuid(id)) return missing();

  const query = new URL(request.url).searchParams;
  const asked = query.get('lang');
  const locale = isUrlLocale(asked) ? asked : DEFAULT_LOCALE;
  const start = query.get('day') === 'start';

  const db = await createClient();
  const { data, error } = await db.from('published_events').select('id,title,starts_at,registration_deadline').eq('id', id).maybeSingle();
  if (error) {
    console.error('calendar:', error.message);
    return new Response(null, { status: 503, headers: { 'Cache-Control': 'private, no-store' } });
  }
  if (!data) return missing();

  const event = { id: data.id, title: data.title, startsAt: data.starts_at, registrationDeadline: data.registration_deadline };
  const body = (start ? startIcs : deadlineIcs)(event, `${SITE_URL}/${locale}/events/${data.id}`, languageFromLocale(locale));
  return new Response(body, {
    headers: {
      'Content-Type': 'text/calendar; charset=utf-8',
      'Content-Disposition': 'inline; filename="altynjol-event.ics"',
      'Cache-Control': 'private, no-store',
      'X-Content-Type-Options': 'nosniff',
    },
  });
}
