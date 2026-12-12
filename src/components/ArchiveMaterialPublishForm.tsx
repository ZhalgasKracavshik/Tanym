'use client';

/**
 * Форма публикации материала архива учителем или админом.
 *
 * Учитель только загружает PDF. Задания для наставника (метод Сократа)
 * выписывает модель на сервере (/api/archive/extract): условие, ответ,
 * первый наводящий вопрос и разбор. Набирать задания вручную больше не
 * нужно — это была главная нагрузка на учителя; ручной ввод остался
 * свёрнутым, для тех, у кого нет файла или кто хочет добавить своё.
 */

import { useRef, useState } from 'react';
import { SUBJECTS } from '@/data';
import { ARCHIVE_CATEGORIES } from '@/lib/archive';
import type { ArchiveCategory } from '@/lib/archive';
import type { Language } from '@/lib/types';
import { createClient } from '@/lib/supabase/client';
import { Button } from './ui';
import { Icon } from './Icon';
import { MathKeys } from './MathKeys';
import type { ArchiveTaskKind } from '@/lib/archive';
import { storageObjectName } from '@/lib/storageKey';

interface DraftTask {
  id: string;
  /** Открытый ответ, выбор варианта или выбор нескольких. */
  kind: ArchiveTaskKind;
  prompt: string;
  answer: string;
  unit: string;
  opening: string;
  explanation: string;
  /** Варианты — только для выбора. */
  options: string[];
  /** Номера верных вариантов. Для одиночного выбора в списке ровно один. */
  correct: number[];
}

function emptyTask(): DraftTask {
  return {
    id: crypto.randomUUID(),
    kind: 'open',
    prompt: '',
    answer: '',
    unit: '',
    opening: '',
    explanation: '',
    options: ['', '', '', ''],
    correct: [0],
  };
}

/**
 * Заполнено ли задание настолько, чтобы его можно было решать.
 *
 * У видов разные требования, и это не придирка: открытому заданию нужен
 * эталонный ответ и первый наводящий вопрос, потому что оно ведётся
 * диалогом. Заданию с вариантами наводящий вопрос не нужен вовсе —
 * подводить там не к чему, ученик выбирает из готового списка.
 */
function taskReady(task: DraftTask): boolean {
  if (!task.prompt.trim() || !task.explanation.trim()) return false;
  if (task.kind === 'open') return Boolean(task.answer.trim() && task.opening.trim());
  const filled = task.options.filter((option) => option.trim() !== '');
  if (filled.length < 2) return false;
  // Верным можно отметить только заполненный вариант.
  return task.correct.length > 0 && task.correct.every((index) => task.options[index]?.trim());
}

const TEXT = {
  ru: {
    title: 'Название материала',
    titlePlaceholder: 'Например: Пробный ЕНТ по физике, вариант 3',
    category: 'Категория',
    subject: 'Предмет',
    difficulty: 'Сложность',
    year: 'Год',
    source: 'Источник',
    sourcePlaceholder: 'Например: составлено учителем школы',
    grades: 'Классы (через запятую)',
    description: 'Описание (необязательно)',
    file: 'PDF-файл (необязательно, для скачивания)',
    tasksTitle: 'Задания для метода Сократа',
    tasksHint: 'Нужно хотя бы одно задание — иначе наставник не сможет вести разбор.',
    addTask: 'Добавить задание',
    removeTask: 'Удалить',
    prompt: 'Условие',
    answer: 'Правильный ответ',
    unit: 'Единица (необязательно)',
    opening: 'Первый наводящий вопрос наставника',
    explanation: 'Полное решение (для кнопки «Показать разбор»)',
    publish: 'Опубликовать',
    publishing: 'Публикуем…',
    done: 'Материал опубликован и виден в архиве.',
    submitted: 'Отправлено на проверку. Материал появится в архиве, когда модератор его одобрит.',
    error: 'Не получилось опубликовать. Проверьте поля.',
    needTask: 'Заполните хотя бы одно задание полностью или приложите файл.',
    withTasks: 'С заданиями',
    fileOnly: 'Только файл',
    modeHint: 'Материал можно выложить и без заданий — одним файлом.',
    fileRequired: 'Приложите файл: без заданий материал состоит только из него.',
    kind: 'Вид задания',
    kindOpen: 'Открытый ответ',
    kindSingle: 'Один верный вариант',
    kindMultiple: 'Несколько верных',
    options: 'Варианты ответа',
    markCorrect: 'верный',
    addOption: 'Ещё вариант',
  },
} as const;

type Phase = 'idle' | 'uploading' | 'reading' | 'done' | 'error' | 'need-file';

interface Outcome {
  /** Что получилось с разбором файла. */
  extraction: 'done' | 'empty' | 'failed' | 'unavailable' | 'too_large' | 'none';
  count: number;
}

const GRADE_CHOICES = [5, 6, 7, 8, 9, 10, 11];

/** «Пробный_ЕНТ-физика v3.pdf» → «Пробный ЕНТ физика v3». */
function titleFromFile(name: string): string {
  return name.replace(/\.[a-z0-9]+$/i, '').replace(/[_-]+/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 120);
}

export function ArchiveMaterialPublishForm({
  language,
  userId,
  needsReview = false,
  onPublished,
}: {
  language: Language;
  userId: string;
  /** Учитель отправляет на проверку модератору; модератор и админ публикуют сразу. */
  needsReview?: boolean;
  onPublished: () => void;
}) {
  const t = TEXT.ru;
  const [file, setFile] = useState<File | null>(null);
  const [dragging, setDragging] = useState(false);
  const [title, setTitle] = useState('');
  const [category, setCategory] = useState<ArchiveCategory>('ent');
  const [subjectId, setSubjectId] = useState(SUBJECTS[0]?.id ?? '');
  const [grades, setGrades] = useState<number[]>([9, 10, 11]);
  const [year, setYear] = useState(new Date().getFullYear());
  const [moreOpen, setMoreOpen] = useState(false);
  const [difficulty, setDifficulty] = useState(3);
  const [source, setSource] = useState('');
  const [description, setDescription] = useState('');
  const [manualOpen, setManualOpen] = useState(false);
  const [tasks, setTasks] = useState<DraftTask[]>([emptyTask()]);
  const [phase, setPhase] = useState<Phase>('idle');
  const [outcome, setOutcome] = useState<Outcome | null>(null);
  const fileInput = useRef<HTMLInputElement>(null);

  function updateTask(id: string, patch: Partial<DraftTask>) {
    setTasks((current) => current.map((task) => (task.id === id ? { ...task, ...patch } : task)));
  }

  function pickFile(next: File | null) {
    if (next && next.type !== 'application/pdf' && !next.name.toLowerCase().endsWith('.pdf')) return;
    setFile(next);
    setPhase('idle');
    if (next && !title.trim()) setTitle(titleFromFile(next.name));
  }

  async function submit() {
    const manual = manualOpen ? tasks.filter(taskReady) : [];
    // Нужен файл или хотя бы одно полностью заполненное задание.
    if (!title.trim() || (!file && manual.length === 0)) {
      setPhase('need-file');
      return;
    }
    setPhase('uploading');
    setOutcome(null);

    const supabase = createClient();
    let filePath: string | null = null;
    if (file) {
      const path = `${userId}/${storageObjectName(file.name)}`;
      const { error: uploadError } = await supabase.storage.from('archive-materials').upload(path, file);
      if (uploadError) {
        setPhase('error');
        return;
      }
      filePath = path;
    }

    const { data: inserted, error } = await supabase
      .from('archive_materials')
      .insert({
        teacher_id: userId,
        status: needsReview ? 'pending' : 'approved',
        title: title.trim(),
        category,
        subject: subjectId,
        difficulty,
        year,
        source,
        grades,
        description,
        file_path: filePath,
        tasks: manual.map((task) => {
          /*
            Номера верных вариантов — в исходном списке, вместе с пустыми
            полями. Пересчитываем их на список без пустых: иначе при пустом
            поле перед верным вариантом эталоном сохранялся соседний.
          */
          const trimmed = task.options.map((option) => option.trim());
          const filled = trimmed.filter(Boolean);
          const correct = task.correct
            .filter((index) => trimmed[index])
            .map((index) => trimmed.slice(0, index).filter(Boolean).length);
          return {
            id: task.id,
            kind: task.kind,
            prompt: task.prompt,
            // У задания с вариантами эталон — текст верного варианта: разбор работает одинаково для всех видов.
            answer: task.kind === 'open' ? task.answer : correct.map((i) => filled[i]).join(', '),
            options: task.kind === 'open' ? undefined : filled,
            correctIndexes: task.kind === 'open' ? undefined : correct,
            unit: task.unit || undefined,
            opening: task.opening,
            explanation: task.explanation,
          };
        }),
      })
      .select('id')
      .single();

    if (error || !inserted) {
      setPhase('error');
      return;
    }

    // Задания из файла — на сервере, одним запросом к модели. Учителю ничего набирать не нужно.
    let result: Outcome = { extraction: 'none', count: manual.length };
    if (filePath) {
      setPhase('reading');
      try {
        const res = await fetch('/api/archive/extract', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ materialId: inserted.id }),
        });
        const data = (await res.json().catch(() => null)) as { status?: Outcome['extraction']; count?: number } | null;
        result = { extraction: data?.status ?? 'failed', count: manual.length + (data?.count ?? 0) };
      } catch {
        result = { extraction: 'failed', count: manual.length };
      }
    }

    setOutcome(result);
    setPhase('done');
    setFile(null);
    setTitle('');
    setDescription('');
    setTasks([emptyTask()]);
    setManualOpen(false);
    onPublished();
  }

  const busy = phase === 'uploading' || phase === 'reading';
  const label = 'mb-1.5 block text-sm font-semibold text-ink-900';
  const chip = (active: boolean) =>
    `h-9 rounded-[10px] px-3 text-sm font-semibold transition-colors ${
      active ? 'bg-brand-soft text-brand-ink ring-1 ring-inset ring-brand' : 'bg-surface text-ink-2 ring-1 ring-inset ring-line hover:text-ink-900'
    }`;

  return (
    <div className="space-y-5">
      {/* --- Файл: главное и единственное обязательное --- */}
      <div>
        <button
          type="button"
          onClick={() => fileInput.current?.click()}
          onDragOver={(event) => {
            event.preventDefault();
            setDragging(true);
          }}
          onDragLeave={() => setDragging(false)}
          onDrop={(event) => {
            event.preventDefault();
            setDragging(false);
            pickFile(event.dataTransfer.files?.[0] ?? null);
          }}
          className={`flex w-full flex-col items-center justify-center gap-2 rounded-[var(--radius-card)] border-2 border-dashed px-4 py-8 text-center transition-colors ${
            dragging ? 'border-brand bg-brand-soft/50' : file ? 'border-ok bg-ok-soft/40' : 'border-line-2 bg-surface hover:border-brand'
          }`}
        >
          <span className={`flex h-12 w-12 items-center justify-center rounded-2xl ${file ? 'bg-ok-soft text-ok' : 'bg-brand-soft text-brand-ink'}`}>
            <Icon name={file ? 'check' : 'file'} size={22} />
          </span>
          {file ? (
            <>
              <span className="max-w-full truncate font-semibold text-ink-900">{file.name}</span>
              <span className="text-xs text-ink-3">{(file.size / 1024 / 1024).toFixed(1)} МБ · нажми, чтобы заменить</span>
            </>
          ) : (
            <>
              <span className="font-semibold text-ink-900">Перетащи PDF сюда или нажми, чтобы выбрать</span>
              <span className="text-xs text-ink-3">Сборник, вариант экзамена, олимпиада — до 15 МБ</span>
            </>
          )}
        </button>
        <input
          ref={fileInput}
          type="file"
          accept="application/pdf"
          className="sr-only"
          onChange={(event) => {
            pickFile(event.target.files?.[0] ?? null);
            event.target.value = '';
          }}
        />
        <p className="mt-2 flex gap-2 rounded-[var(--radius-control)] bg-brand-soft/60 px-3 py-2.5 text-sm text-brand-ink">
          <Icon name="sparkles" size={16} className="mt-0.5 shrink-0" />
          Задания для наставника мы найдём в файле сами: условие, ответ, наводящий вопрос и разбор. Набирать их вручную не нужно.
        </p>
      </div>

      {/* --- Основное --- */}
      <div>
        <label htmlFor="material-title" className={label}>
          Название
        </label>
        <input id="material-title" value={title} onChange={(e) => setTitle(e.target.value)} placeholder={t.titlePlaceholder} className={inputCls} />
      </div>

      <div>
        <p className={label}>{t.category}</p>
        <div className="flex flex-wrap gap-2">
          {ARCHIVE_CATEGORIES.map((item) => (
            <button key={item.id} type="button" onClick={() => setCategory(item.id)} className={chip(category === item.id)}>
              {item.title[language]}
            </button>
          ))}
        </div>
      </div>

      <div className="grid gap-4 sm:grid-cols-[minmax(0,1fr)_120px]">
        <div>
          <label htmlFor="material-subject" className={label}>
            {t.subject}
          </label>
          <select id="material-subject" value={subjectId} onChange={(e) => setSubjectId(e.target.value)} className={inputCls}>
            {SUBJECTS.map((subject) => (
              <option key={subject.id} value={subject.id}>
                {subject.title}
              </option>
            ))}
          </select>
        </div>
        <div>
          <label htmlFor="material-year" className={label}>
            {t.year}
          </label>
          <input id="material-year" type="number" value={year} onChange={(e) => setYear(Number(e.target.value))} className={inputCls} />
        </div>
      </div>

      <div>
        <p className={label}>Классы</p>
        <div className="flex flex-wrap gap-1.5">
          {GRADE_CHOICES.map((grade) => {
            const on = grades.includes(grade);
            return (
              <button
                key={grade}
                type="button"
                aria-pressed={on}
                onClick={() => setGrades((list) => (on ? list.filter((item) => item !== grade) : [...list, grade].sort((x, y) => x - y)))}
                className={`${chip(on)} w-11 px-0 tabular-nums`}
              >
                {grade}
              </button>
            );
          })}
        </div>
      </div>

      {/* --- Необязательное — свёрнуто --- */}
      <div className="rounded-[var(--radius-card)] border border-line">
        <button type="button" onClick={() => setMoreOpen((v) => !v)} className="flex w-full items-center justify-between px-4 py-3 text-sm font-semibold text-ink-900">
          Подробнее: сложность, источник, описание
          <Icon name={moreOpen ? 'chevron-up' : 'chevron-down'} size={16} className="text-ink-3" />
        </button>
        {moreOpen && (
          <div className="space-y-3 border-t border-line p-4">
            <div>
              <p className={label}>{t.difficulty}</p>
              <div className="flex gap-1.5">
                {[1, 2, 3, 4, 5].map((level) => (
                  <button key={level} type="button" onClick={() => setDifficulty(level)} className={`${chip(difficulty === level)} w-10 px-0`}>
                    {level}
                  </button>
                ))}
              </div>
            </div>
            <input value={source} onChange={(e) => setSource(e.target.value)} placeholder={t.sourcePlaceholder} className={inputCls} />
            <textarea value={description} onChange={(e) => setDescription(e.target.value)} placeholder={t.description} rows={2} className={inputCls} />
          </div>
        )}
      </div>

      <div className="rounded-[var(--radius-card)] border border-line">
        <button type="button" onClick={() => setManualOpen((v) => !v)} className="flex w-full items-center justify-between px-4 py-3 text-left text-sm font-semibold text-ink-900">
          <span>
            Добавить задания вручную <span className="font-normal text-ink-3">— необязательно, если есть файл</span>
          </span>
          <Icon name={manualOpen ? 'chevron-up' : 'chevron-down'} size={16} className="shrink-0 text-ink-3" />
        </button>
        {manualOpen && (
          <div className="border-t border-line p-4">
            <div className="space-y-4">
              {tasks.map((task, index) => (
                <TaskFields
                  key={task.id}
                  task={task}
                  index={index}
                  removable={tasks.length > 1}
                  t={t}
                  inputCls={inputCls}
                  onChange={(patch) => updateTask(task.id, patch)}
                  onRemove={() => setTasks((current) => current.filter((item) => item.id !== task.id))}
                />
              ))}
            </div>
            <Button variant="ghost" size="sm" className="mt-3" onClick={() => setTasks((current) => [...current, emptyTask()])}>
              <Icon name="plus" size={16} />
              {t.addTask}
            </Button>
          </div>
        )}
      </div>

      {phase === 'need-file' && <p className="text-sm font-semibold text-hot">Приложи PDF — или заполни хотя бы одно задание вручную — и укажи название.</p>}
      {phase === 'error' && <p className="text-sm font-semibold text-hot">{t.error}</p>}
      {phase === 'done' && outcome && <OutcomeNote outcome={outcome} needsReview={needsReview} />}

      <Button onClick={submit} disabled={busy} className="w-full sm:w-auto">
        {phase === 'uploading' ? 'Загружаем файл…' : phase === 'reading' ? 'Ищем задания в файле… до минуты' : t.publish}
      </Button>
    </div>
  );
}

function OutcomeNote({ outcome, needsReview }: { outcome: Outcome; needsReview: boolean }) {
  const where = needsReview ? 'Материал ушёл на проверку модератору.' : 'Материал опубликован в архиве.';
  const text: Record<Outcome['extraction'], string> = {
    done: `Нашли заданий: ${outcome.count}. Наставник готов вести по ним разбор.`,
    empty: 'В файле не нашлось заданий с коротким ответом — ученики смогут скачать файл, а наставник по нему не работает.',
    failed: 'Файл загружен, но разобрать задания не получилось. Ученики смогут его скачать.',
    too_large: 'Файл больше 15 МБ — для разбора заданий он слишком большой, но скачать его можно.',
    unavailable: 'Файл загружен. Автоматический разбор заданий сейчас выключен — ученики смогут скачать файл.',
    none: outcome.count ? `Заданий: ${outcome.count}.` : '',
  };
  const good = outcome.extraction === 'done' || (outcome.extraction === 'none' && outcome.count > 0);
  return (
    <p className={`rounded-[var(--radius-control)] px-3 py-2.5 text-sm font-semibold ${good ? 'bg-ok-soft text-ok' : 'bg-gold-soft text-gold-ink'}`}>
      {where} {text[outcome.extraction]}
    </p>
  );
}

const inputCls =
  'w-full rounded-[var(--radius-control)] border border-line-2 bg-raised px-3.5 py-2.5 text-[15px] text-ink-900 outline-none placeholder:text-ink-3 focus:border-brand focus:ring-2 focus:ring-brand/20';

/**
 * Поля одного задания.
 *
 * Вынесено отдельным компонентом ради ссылки на поле условия: клавиша
 * математического знака вставляет символ по месту курсора, а значит ей
 * нужен доступ именно к тому полю, рядом с которым она стоит. Держать
 * массив ссылок в родителе означало бы синхронизировать его с массивом
 * заданий при каждом добавлении и удалении.
 */
function TaskFields({
  task,
  index,
  removable,
  t,
  inputCls,
  onChange,
  onRemove,
}: {
  task: DraftTask;
  index: number;
  removable: boolean;
  t: Record<string, string>;
  inputCls: string;
  onChange: (patch: Partial<DraftTask>) => void;
  onRemove: () => void;
}) {
  const promptRef = useRef<HTMLTextAreaElement>(null);
  const choice = task.kind !== 'open';

  function toggleCorrect(optionIndex: number) {
    if (task.kind === 'single') {
      onChange({ correct: [optionIndex] });
      return;
    }
    const next = task.correct.includes(optionIndex)
      ? task.correct.filter((i) => i !== optionIndex)
      : [...task.correct, optionIndex].sort((a, b) => a - b);
    onChange({ correct: next });
  }

  return (
    <div className="rounded-[var(--radius-card)] border border-ink-200 p-4">
      <div className="mb-3 flex items-center justify-between gap-3">
        <span className="text-xs font-medium tabular-nums text-ink-400">#{index + 1}</span>
        <div className="flex items-center gap-2">
          <select
            value={task.kind}
            onChange={(event) => {
              const kind = event.target.value as ArchiveTaskKind;
              // При переходе к одиночному выбору оставляем ровно один
              // верный вариант: два «единственно верных» — бессмыслица.
              onChange({ kind, correct: kind === 'single' ? task.correct.slice(0, 1) : task.correct });
            }}
            className="rounded-[var(--radius-control)] border border-ink-200 px-2 py-1.5 text-sm text-ink-800"
            aria-label={t.kind}
          >
            <option value="open">{t.kindOpen}</option>
            <option value="single">{t.kindSingle}</option>
            <option value="multiple">{t.kindMultiple}</option>
          </select>
          {removable && (
            <button
              type="button"
              onClick={onRemove}
              className="flex items-center gap-1 text-xs font-medium text-danger-600 hover:underline"
            >
              <Icon name="close" size={12} />
              {t.removeTask}
            </button>
          )}
        </div>
      </div>

      <div className="space-y-2">
        <textarea
          ref={promptRef}
          value={task.prompt}
          onChange={(e) => onChange({ prompt: e.target.value })}
          placeholder={t.prompt}
          rows={2}
          className={inputCls}
        />
        {/* Клавиатура знаков стоит под условием — именно там она нужна. */}
        <MathKeys target={promptRef} onInsert={(value) => onChange({ prompt: value })} />

        {choice ? (
          <div className="pt-1">
            <p className="text-sm font-medium text-ink-800">{t.options}</p>
            <div className="mt-2 space-y-2">
              {task.options.map((option, optionIndex) => (
                <div key={optionIndex} className="flex items-center gap-2">
                  <input
                    type={task.kind === 'single' ? 'radio' : 'checkbox'}
                    name={`correct-${task.id}`}
                    checked={task.correct.includes(optionIndex)}
                    onChange={() => toggleCorrect(optionIndex)}
                    aria-label={`${optionIndex + 1} — ${t.markCorrect}`}
                    className="h-4 w-4 shrink-0 accent-[var(--color-brand-600)]"
                  />
                  <input
                    value={option}
                    onChange={(e) =>
                      onChange({
                        options: task.options.map((item, i) => (i === optionIndex ? e.target.value : item)),
                      })
                    }
                    placeholder={`${optionIndex + 1}`}
                    className={inputCls}
                  />
                </div>
              ))}
            </div>
            {task.options.length < 6 && (
              <Button
                variant="ghost"
                size="sm"
                className="mt-2"
                onClick={() => onChange({ options: [...task.options, ''] })}
              >
                {t.addOption}
              </Button>
            )}
          </div>
        ) : (
          <>
            <div className="grid grid-cols-2 gap-2">
              <input
                value={task.answer}
                onChange={(e) => onChange({ answer: e.target.value })}
                placeholder={t.answer}
                className={inputCls}
              />
              <input
                value={task.unit}
                onChange={(e) => onChange({ unit: e.target.value })}
                placeholder={t.unit}
                className={inputCls}
              />
            </div>
            <textarea
              value={task.opening}
              onChange={(e) => onChange({ opening: e.target.value })}
              placeholder={t.opening}
              rows={2}
              className={inputCls}
            />
          </>
        )}

        <textarea
          value={task.explanation}
          onChange={(e) => onChange({ explanation: e.target.value })}
          placeholder={t.explanation}
          rows={2}
          className={inputCls}
        />
      </div>
    </div>
  );
}
