/**
 * Уведомления на телефон: браузер добавляет (POST) и убирает (DELETE) свой адрес.
 *
 * Пишут функции базы под сессией человека, владельца берут из auth.uid().
 * Отправляет уведомления крон: api/cron/push-reminders.
 */

import { NextResponse } from 'next/server';
import { parseBody, PushSubscribeBody, PushUnsubscribeBody } from '@/lib/security/schemas';
import { createClient } from '@/lib/supabase/server';

async function session() {
  const db = await createClient();
  const { data } = await db.auth.getUser();
  return data.user ? db : null;
}

function answer(error: { message: string } | null) {
  if (!error) return NextResponse.json({ ok: true });
  console.error('[push] подписка:', error.message);
  return NextResponse.json({ error: 'unavailable' }, { status: 503 });
}

export async function POST(request: Request) {
  const db = await session();
  if (!db) return NextResponse.json({ error: 'unauthenticated' }, { status: 401 });
  const body = await parseBody(request, PushSubscribeBody);
  if (!body.ok) return NextResponse.json({ error: body.error }, { status: 400 });
  const { endpoint, p256dh, auth, lang } = body.data;
  const { error } = await db.rpc('save_push_subscription', { p_endpoint: endpoint, p_p256dh: p256dh, p_auth: auth, p_lang: lang });
  return answer(error);
}

export async function DELETE(request: Request) {
  const db = await session();
  if (!db) return NextResponse.json({ error: 'unauthenticated' }, { status: 401 });
  const body = await parseBody(request, PushUnsubscribeBody);
  if (!body.ok) return NextResponse.json({ error: body.error }, { status: 400 });
  const { error } = await db.rpc('remove_push_subscription', { p_endpoint: body.data.endpoint });
  return answer(error);
}
