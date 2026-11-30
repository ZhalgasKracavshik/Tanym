/**
 * Задания из файла материала — чтобы учитель только загружал PDF.
 *
 * Раньше наставник (метод Сократа) работал только с заданиями, которые
 * учитель набирал вручную: условие, ответ, наводящий вопрос и разбор —
 * на каждое задание. Это и было главной нагрузкой. Теперь модель один раз
 * читает файл и выписывает задания в том же виде, а дальше всё работает
 * как с ручными: проверка ответа детерминированная, разбор ведёт наставник.
 *
 * Модели здесь не доверяем на слово: всё, что она вернула, проходит через
 * parseExtractedTasks — обрезка длины, обязательные поля, не больше 30
 * заданий. Задание без ответа отбрасывается: без эталона нельзя проверить
 * решение ученика, и наставник вёл бы разбор вслепую.
 */

export interface ExtractedTask {
  id: string;
  kind: 'open';
  prompt: string;
  answer: string;
  unit?: string;
  opening: string;
  explanation: string;
}

export const EXTRACT_LIMITS = { tasks: 30, prompt: 2000, answer: 200, unit: 30, opening: 400, explanation: 3000 };

export const EXTRACT_SYSTEM = `Ты помогаешь учителю из Казахстана: из присланного файла (сборник заданий, вариант экзамена, олимпиада) выпиши задания для тренажёра.
Правила:
- Бери только задания с однозначным коротким ответом (число, слово, буква варианта, короткое выражение). Задания, где ответ — сочинение или доказательство, пропускай.
- prompt — условие целиком, своими словами не пересказывай; если есть варианты ответа, перечисли их в условии как «A) … B) …».
- answer — только итоговый ответ, без пояснений. Если в файле есть ключ ответов, бери ответ из ключа. Если ключа нет — реши задание сам и дай ответ, только если уверен.
- unit — единица измерения, если ответ числовой и она есть (например «тенге», «см»); иначе пусто.
- opening — первый наводящий вопрос наставника: с чего начать, не раскрывая ответ.
- explanation — краткое полное решение для кнопки «Показать разбор».
- Язык полей — язык самого задания.
- Не больше ${EXTRACT_LIMITS.tasks} заданий. Если подходящих заданий нет — верни пустой список.
Ответ — только JSON: {"tasks":[{"prompt":"…","answer":"…","unit":"…","opening":"…","explanation":"…"}]}`;

export const EXTRACT_PROMPT = 'Выпиши задания из этого файла по правилам.';

function clip(value: unknown, max: number): string {
  return typeof value === 'string' ? value.trim().slice(0, max) : '';
}

/** Разбор ответа модели. Битый JSON или пустота — пустой список, а не исключение. */
export function parseExtractedTasks(text: string, idPrefix = 'f'): ExtractedTask[] {
  let data: unknown;
  try {
    // Модель иногда оборачивает JSON в ```json … ``` — снимаем обёртку.
    data = JSON.parse(text.replace(/^\s*```(?:json)?\s*/i, '').replace(/\s*```\s*$/, ''));
  } catch {
    return [];
  }
  const list = Array.isArray(data) ? data : Array.isArray((data as { tasks?: unknown })?.tasks) ? (data as { tasks: unknown[] }).tasks : [];
  const tasks: ExtractedTask[] = [];
  for (const raw of list) {
    if (tasks.length >= EXTRACT_LIMITS.tasks) break;
    const item = (raw ?? {}) as Record<string, unknown>;
    const prompt = clip(item.prompt, EXTRACT_LIMITS.prompt);
    const answer = clip(item.answer, EXTRACT_LIMITS.answer);
    if (prompt.length < 5 || !answer) continue;
    const unit = clip(item.unit, EXTRACT_LIMITS.unit);
    tasks.push({
      id: `${idPrefix}${tasks.length + 1}`,
      kind: 'open',
      prompt,
      answer,
      ...(unit ? { unit } : {}),
      opening: clip(item.opening, EXTRACT_LIMITS.opening) || 'С чего бы ты начал(а)? Что в условии главное?',
      explanation: clip(item.explanation, EXTRACT_LIMITS.explanation),
    });
  }
  return tasks;
}
