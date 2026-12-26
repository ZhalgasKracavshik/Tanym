/**
 * «Проверь себя за 5 минут» на странице события.
 *
 * GET — пять заданий без ответов и разборов, POST — проверка. Вход не нужен.
 * Предмет берётся из события, класс из профиля вошедшего: ни то ни другое
 * клиент не присылает. Результат не хранится и баллов не даёт.
 */

import { NextResponse } from 'next/server';
import { getSubject } from '@/data';
import { checkGrade, gradeAnswers, hasQuickCheck, pickTasks, toQuestion } from '@/lib/quickCheck';
import { parseBody, QuickCheckBody } from '@/lib/security/schemas';
import { createClient } from '@/lib/supabase/server';
import type { Subject } from '@/lib/types';
import { isUuid } from '@/lib/uuid';

const HEADERS = { 'Cache-Control': 'private, no-store' };
const fail = (error: string, status: number) => NextResponse.json({ error }, { status, headers: HEADERS });

/** Предмет события, которое этому человеку можно видеть: решает RLS. */
async function load(id: string): Promise<{ db: Awaited<ReturnType<typeof createClient>>; subject: Subject; grades: number[] | null } | Response> {
  if (!isUuid(id)) return fail('not_found', 404);
  const db = await createClient();
  const { data, error } = await db.from('published_events').select('subject_id, grades').eq('id', id).maybeSingle();
  if (error) {
    console.error('[quick-check] событие:', error.message);
    return fail('unavailable', 503);
  }
  const subject = hasQuickCheck(data?.subject_id) ? getSubject(data?.subject_id) : undefined;
  return subject ? { db, subject, grades: data?.grades ?? null } : fail('not_found', 404);
}

export async function GET(_request: Request, { params }: RouteContext<'/api/events/[id]/check'>) {
  const found = await load((await params).id);
  if (found instanceof Response) return found;
  const { db, subject, grades } = found;

  const { data: auth } = await db.auth.getUser();
  const own = auth.user ? (await db.from('profiles').select('grade').eq('id', auth.user.id).maybeSingle()).data?.grade : null;
  const tasks = pickTasks(subject, checkGrade(own, grades));
  return NextResponse.json({ questions: tasks.map((task) => toQuestion(task)) }, { headers: HEADERS });
}

export async function POST(request: Request, { params }: RouteContext<'/api/events/[id]/check'>) {
  const found = await load((await params).id);
  if (found instanceof Response) return found;

  const body = await parseBody(request, QuickCheckBody);
  if (!body.ok) return fail(body.error, 400);
  const result = gradeAnswers(found.subject, body.data.answers);
  return result ? NextResponse.json(result, { headers: HEADERS }) : fail('invalid_body', 400);
}
