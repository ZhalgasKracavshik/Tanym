/**
 * POST /api/ai/socratic — диалог с наставником по методу Сократа.
 *
 * Разделение ответственности здесь такое же, как во всех AI-роутах проекта:
 * решил ли ученик задачу, определяет СЕРВЕР детерминированной проверкой
 * (matchesArchiveAnswer), а модель только ведёт разговор. Если бы вердикт
 * выносила модель, она могла бы засчитать неверный ответ из вежливости —
 * а это худшее, что может сделать учебный продукт.
 */

import { NextResponse } from 'next/server';
import { getArchiveTask, getMaterial } from '@/data/archive';
import type { ArchiveTask } from '@/lib/archive';
import { matchesArchiveAnswer } from '@/lib/archive-answer';
import { AiUnavailableError, generateText, isAiConfigured } from '@/lib/ai/gemini';
import {
  socraticPrompt,
  socraticSuccessPrompt,
  socraticSuccessSystem,
  socraticSystem,
} from '@/lib/ai/socratic';
import { checkRateLimit, clientKeyFromRequest } from '@/lib/ai/rate-limit';
import type { SocraticRequest, SocraticResponse } from '@/lib/ai/contracts';
import { LIMITS, clampHistory, clampText, sanitizeProfile } from '@/lib/ai/sanitize';
import { createClient } from '@/lib/supabase/server';

/**
 * Задание либо из статического архива (обычный id), либо из материала,
 * опубликованного учителем/админом в Supabase — тогда taskId имеет вид
 * db:<materialId>:<taskId>. Формат придуман специально, чтобы не искать
 * задание перебором всех материалов в базе — сразу знаем, где искать.
 */
async function resolveTask(taskId: string): Promise<{ task: ArchiveTask; materialTitle: string } | null> {
  if (taskId.startsWith('db:')) {
    const [, materialId, dbTaskId] = taskId.split(':');
    if (!materialId || !dbTaskId) return null;

    const supabase = await createClient();
    const { data: material } = await supabase
      .from('archive_materials')
      .select('title, tasks')
      .eq('id', materialId)
      .maybeSingle();
    if (!material) return null;

    const rawTask = (material.tasks as Array<Record<string, unknown>>).find((item) => item.id === dbTaskId);
    if (!rawTask) return null;

    return {
      task: {
        id: dbTaskId,
        materialId,
        prompt: String(rawTask.prompt ?? ''),
        answer: String(rawTask.answer ?? ''),
        unit: rawTask.unit ? String(rawTask.unit) : undefined,
        explanation: String(rawTask.explanation ?? ''),
        opening: String(rawTask.opening ?? ''),
        /*
          Вид и варианты обязательны: без них задание с выбором проверялось
          как открытое, поиском подстроки, и «2, 3, 4» засчитывалось при
          верном «2, 3».
        */
        kind: rawTask.kind === 'single' || rawTask.kind === 'multiple' ? rawTask.kind : undefined,
        options: Array.isArray(rawTask.options) ? rawTask.options.map(String) : undefined,
        correctIndexes: Array.isArray(rawTask.correctIndexes)
          ? rawTask.correctIndexes.filter((value): value is number => typeof value === 'number')
          : undefined,
      },
      materialTitle: material.title,
    };
  }

  const task = getArchiveTask(taskId);
  if (!task) return null;
  return { task, materialTitle: getMaterial(task.materialId)?.title ?? '' };
}

export async function POST(
  request: Request,
): Promise<NextResponse<SocraticResponse | { error: string }>> {
  const limit = checkRateLimit(clientKeyFromRequest(request));
  if (!limit.allowed) {
    return NextResponse.json(
      { error: `Слишком много запросов. Повторите через ${limit.retryAfterSeconds} с.` },
      { status: 429, headers: { 'Retry-After': String(limit.retryAfterSeconds ?? 60) } },
    );
  }

  let body: SocraticRequest;
  try {
    body = (await request.json()) as SocraticRequest;
  } catch {
    return NextResponse.json({ error: 'Некорректный JSON в теле запроса' }, { status: 400 });
  }

  if (typeof body?.taskId !== 'string' || typeof body?.message !== 'string') {
    return NextResponse.json({ error: 'Нужны поля taskId и message' }, { status: 400 });
  }

  /* Сообщение ученика уходит в промпт: длина ограничивается так же, как в
     чате. Раньше здесь предела не было вовсе. */
  const message = clampText(body.message, LIMITS.message);
  if (message === '') {
    return NextResponse.json({ error: 'Пустое сообщение' }, { status: 400 });
  }

  const resolved = await resolveTask(body.taskId);
  if (!resolved) {
    return NextResponse.json({ error: 'Задание не найдено' }, { status: 404 });
  }
  const { task, materialTitle } = resolved;
  const language = body.language ?? 'ru';
  // Элементы истории тоже проверяем: [null] ронял обращение к message.role
  // строкой ниже, и роут отвечал 500 вместо отказа или запасного текста.
  const history = clampHistory(body.history);

  // Вердикт выносит код, а не модель.
  const solved = matchesArchiveAnswer(task, message);

  // Сколько раз ученик уже отвечал — по этому числу решаем, пора ли
  // делать подсказки конкретнее.
  const studentTurns = history.filter((message) => message.role === 'user').length + 1;

  if (!isAiConfigured()) {
    return NextResponse.json({
      text: solved
        ? `Верно, ответ ${task.answer}${task.unit ? ` ${task.unit}` : ''}. Разбор доступен по кнопке ниже.`
        : 'Пока не сходится. Проверь вычисления и попробуй ещё раз — полный разбор открывается кнопкой ниже.',
      live: false,
      solved,
      fallbackReason: 'Живая модель выключена',
    });
  }

  try {
    const result = await generateText({
      system: solved ? socraticSuccessSystem(language) : socraticSystem(language, studentTurns),
      prompt: solved
        ? socraticSuccessPrompt(task, message)
        : socraticPrompt({
            task,
            materialTitle,
            history,
            studentMessage: message,
            profile: sanitizeProfile(body.profile),
          }),
      // Температура ниже, чем в свободном чате: наводящий вопрос должен быть
      // точным, а не изобретательным.
      temperature: 0.4,
      maxOutputTokens: 2000,
      timeoutMs: 20_000,
    });

    return NextResponse.json({ text: result.text, live: true, solved, model: result.model });
  } catch (error) {
    const reason = error instanceof AiUnavailableError ? error.message : 'Неизвестная ошибка AI';
    return NextResponse.json({
      text: solved
        ? `Верно, ответ ${task.answer}${task.unit ? ` ${task.unit}` : ''}.`
        : 'Связь с наставником прервалась. Попробуй ещё раз или открой разбор кнопкой ниже.',
      live: false,
      solved,
      fallbackReason: reason,
    });
  }
}
