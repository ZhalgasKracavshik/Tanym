/**
 * POST /api/archive/extract — выписать задания из файла материала.
 *
 * Вызывается формой сразу после загрузки PDF. Учитель больше не набирает
 * задания вручную: модель читает файл один раз, задания сохраняются в
 * archive_materials.tasks, и дальше наставник ведёт разбор по ним так же,
 * как по набранным руками (см. /api/ai/socratic, resolveTask «db:…»).
 *
 * Кто может: автор материала или модератор/админ — проверяется по сессии.
 * Файл читается и задания пишутся ключом сервиса: у учителя нет прав
 * менять поля разбора, и подделать «задания из файла» он не может.
 * Модель выключена — материал остаётся файлом (extraction_status=unavailable).
 */

import { NextResponse } from 'next/server';
import { createClient } from '@/lib/supabase/server';
import { adminClient } from '@/lib/supabase/admin';
import { isStaff } from '@/lib/roles';
import { AiUnavailableError, generateText, isAiConfigured } from '@/lib/ai/gemini';
import { EXTRACT_PROMPT, EXTRACT_SYSTEM, parseExtractedTasks } from '@/lib/ai/extractTasks';
import { chargeAiQuota } from '@/lib/security/aiGuard';
import { ExtractBody, parseBody } from '@/lib/security/schemas';

export const dynamic = 'force-dynamic';
export const maxDuration = 60;

/** Inline-запрос к модели — до 20 МБ целиком; PDF берём с запасом. */
const MAX_FILE_BYTES = 15 * 1024 * 1024;

export async function POST(request: Request) {
  const parsed = await parseBody(request, ExtractBody);
  if (!parsed.ok) return NextResponse.json({ error: 'bad_request' }, { status: 400 });
  const { materialId } = parsed.data;

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: 'unauthenticated' }, { status: 401 });

  const admin = adminClient();
  if (!admin) return NextResponse.json({ error: 'service_role_missing' }, { status: 500 });

  const [{ data: me }, { data: material }] = await Promise.all([
    admin.from('profiles').select('role').eq('id', user.id).maybeSingle(),
    admin.from('archive_materials').select('id, teacher_id, file_path, tasks').eq('id', materialId).maybeSingle(),
  ]);
  if (!material) return NextResponse.json({ error: 'not_found' }, { status: 404 });
  if (material.teacher_id !== user.id && !isStaff(me?.role)) {
    return NextResponse.json({ error: 'forbidden' }, { status: 403 });
  }
  if (!material.file_path) return NextResponse.json({ error: 'no_file' }, { status: 400 });

  const setStatus = (extraction_status: string, extra: Record<string, unknown> = {}) =>
    admin.from('archive_materials').update({ extraction_status, ...extra }).eq('id', materialId);

  if (!isAiConfigured()) {
    await setStatus('unavailable');
    return NextResponse.json({ status: 'unavailable', count: 0 });
  }

  // Разбор PDF — самый дорогой запрос к модели: отдельная суточная квота на человека.
  const refusal = await chargeAiQuota(user.id, 'extract');
  if (refusal) return refusal;

  const { data: file, error: downloadError } = await admin.storage.from('archive-materials').download(material.file_path);
  if (downloadError || !file) {
    await setStatus('failed');
    return NextResponse.json({ status: 'failed', count: 0 });
  }
  if (file.size > MAX_FILE_BYTES) {
    await setStatus('failed');
    return NextResponse.json({ status: 'too_large', count: 0 });
  }

  /*
    Модели уходит только настоящий PDF: проверяем сигнатуру «%PDF-», а не
    расширение и не MIME, который прислал браузер при загрузке. Бакет
    принимает и картинки — их извлечение не поддерживает.
  */
  const head = new Uint8Array(await file.slice(0, 5).arrayBuffer());
  if (String.fromCharCode(...head) !== '%PDF-') {
    await setStatus('failed');
    return NextResponse.json({ status: 'not_pdf', count: 0 });
  }

  await setStatus('pending');
  try {
    const data = Buffer.from(await file.arrayBuffer()).toString('base64');
    const result = await generateText({
      system: EXTRACT_SYSTEM,
      prompt: EXTRACT_PROMPT,
      files: [{ mimeType: 'application/pdf', data }],
      json: true,
      temperature: 0.1,
      maxOutputTokens: 16_000,
      timeoutMs: 50_000,
      budgetMs: 55_000,
    });
    const tasks = parseExtractedTasks(result.text);
    /*
      Ручные задания учителя, если были, не трогаем: извлечённые идут после них.
      Прежние извлечённые (id вида f1, f2…) при повторном разборе заменяются,
      а не дублируются.
    */
    const manual = (Array.isArray(material.tasks) ? material.tasks : []).filter(
      (task: { id?: unknown }) => !/^f\d+$/.test(String(task?.id ?? '')),
    );
    if (tasks.length === 0) {
      await setStatus('empty');
      return NextResponse.json({ status: 'empty', count: 0, total: manual.length });
    }
    await setStatus('done', { tasks: [...manual, ...tasks], tasks_source: manual.length ? 'manual' : 'file' });
    return NextResponse.json({ status: 'done', count: tasks.length, total: manual.length + tasks.length });
  } catch (error) {
    console.error('[archive/extract]', error instanceof AiUnavailableError ? error.message : error);
    await setStatus('failed');
    return NextResponse.json({ status: 'failed', count: 0 });
  }
}
