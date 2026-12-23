/**
 * Срок события файлом календаря.
 *
 * Отдельный адрес, а не файл из браузера: iPhone на ответ text/calendar
 * сразу показывает «Добавить в календарь», а собранный на странице файл
 * уходит в «Загрузки», и его ещё нужно найти. Право видеть событие решает
 * база: гостю отдаются только одобренные.
 */

import { deadlineIcs } from '@/lib/events';
import { DEFAULT_LOCALE, isUrlLocale, languageFromLocale } from '@/lib/locale';
import { SITE_URL } from '@/lib/site';
import { createClient } from '@/lib/supabase/server';

const UUID = /^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/i;

export async function GET(request: Request, { params }: RouteContext<'/api/events/[id]/calendar'>) {
  const { id } = await params;
  const missing = () => new Response(null, { status: 404, headers: { 'Cache-Control': 'private, no-store' } });
  if (!UUID.test(id)) return missing();

  const asked = new URL(request.url).searchParams.get('lang');
  const locale = isUrlLocale(asked) ? asked : DEFAULT_LOCALE;

  const db = await createClient();
  const { data, error } = await db.from('published_events').select('id,title,registration_deadline').eq('id', id).maybeSingle();
  if (error) {
    console.error('calendar:', error.message);
    return new Response(null, { status: 503, headers: { 'Cache-Control': 'private, no-store' } });
  }
  if (!data) return missing();

  const body = deadlineIcs(
    { id: data.id, title: data.title, registrationDeadline: data.registration_deadline },
    `${SITE_URL}/${locale}/events/${data.id}`,
    languageFromLocale(locale),
  );
  return new Response(body, {
    headers: {
      'Content-Type': 'text/calendar; charset=utf-8',
      'Content-Disposition': 'inline; filename="altynjol-deadline.ics"',
      'Cache-Control': 'private, no-store',
      'X-Content-Type-Options': 'nosniff',
    },
  });
}
