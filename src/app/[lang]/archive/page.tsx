'use client';

/**
 * Архив заданий: материалы ЕНТ, олимпиад, IELTS, SAT и суммативных работ.
 *
 * Здесь нет ни рекомендаций, ни адаптации — это сознательно. Ученик приходит
 * сюда с конкретным намерением («мне нужен SAT»), и подстраивать под него
 * выдачу значило бы мешать. Персонализация живёт на странице плана.
 */

import { useEffect, useState } from 'react';
import { ARCHIVE } from '@/data/archive';
import { ARCHIVE_CATEGORIES } from '@/lib/archive';
import type { ArchiveCategory } from '@/lib/archive';
import type { Difficulty } from '@/lib/types';
import type { Dict } from '@/lib/i18n';
import { createClient } from '@/lib/supabase/client';
import { useStore } from '@/components/StoreProvider';
import { Icon } from '@/components/Icon';
import Link from '@/lib/navigation';
import { EmptyState } from '@/components/ui';
import { useSchoolAuth } from '@/lib/supabase/useSchoolAuth';
import { isStaff } from '@/lib/roles';
import { eventSubjectTitle, gradesLabel } from '@/lib/events';
import { pluralRu } from '@/lib/plural';

const TEXT: Dict<{
  kicker: string;
  title: string;
  subtitle: string;
  all: string;
  tasks: (n: number) => string;
  open: string;
  empty: string;
  socratic: string;
  socraticHint: string;
  year: string;
  fromTeacher: string;
  withFile: string;
  publish: string;
  difficulty: Record<Difficulty, string>;
  search: string;
  subject: string;
  grade: string;
  note: string;
}> = {
  ru: {
    kicker: 'Материалы',
    title: 'Архив заданий',
    subtitle: 'Задания прошлых лет и подготовка к экзаменам с наставником, который не даёт ответ.',
    all: 'Все',
    tasks: (n) => `${n} ${pluralRu(n, 'задание', 'задания', 'заданий')}`,
    open: 'Разобрать',
    empty: 'В этой категории пока нет материалов.',
    socratic: 'Метод Сократа',
    socraticHint:
      'Наставник не выдаёт ответ, а задаёт наводящие вопросы — метод Сократа. Решение откроется, если сдашься.',
    year: 'год',
    fromTeacher: 'От учителя',
    withFile: 'С файлом',
    publish: 'Материал',
    search: 'Название, предмет, год',
    subject: 'Предмет',
    grade: 'Класс',
    note: 'Задания сформулированы заново по образцу реальных экзаменов — это учебные аналоги, а не копии официальных материалов.',
    difficulty: { 1: 'Базовый', 2: 'Простой', 3: 'Средний', 4: 'Продвинутый', 5: 'Олимпиадный' },
  },
  kk: {
    kicker: 'Материалдар',
    title: 'Тапсырмалар мұрағаты',
    subtitle: 'Өткен жылдардың тапсырмалары және емтиханға дайындық, жауап бермейтін тәлімгермен.',
    all: 'Барлығы',
    tasks: (n) => `${n} тапсырма`,
    open: 'Талдау',
    empty: 'Бұл санатта әзірге материал жоқ.',
    socratic: 'Сократ әдісі',
    socraticHint:
      'Мұндағы тәлімгер басқаша жұмыс істейді: ол шешімді бермейді, сен өзің жауапқа жеткенше сұрақ қояды.',
    year: 'жыл',
    fromTeacher: 'Мұғалімнен',
    withFile: 'Файлмен',
    publish: 'Материал',
    search: 'Атауы, пән, жыл',
    subject: 'Пән',
    grade: 'Сынып',
    note: 'Тапсырмалар нақты емтихандар үлгісімен қайта құрастырылған — бұл ресми материалдардың көшірмесі емес.',
    difficulty: { 1: 'Бастапқы', 2: 'Жеңіл', 3: 'Орташа', 4: 'Күрделі', 5: 'Олимпиадалық' },
  },
  en: {
    kicker: 'Materials',
    title: 'Task archive',
    subtitle: 'Past papers and exam prep with a mentor that refuses to hand you the answer.',
    all: 'All',
    tasks: (n) => `${n} ${n === 1 ? 'task' : 'tasks'}`,
    open: 'Work through it',
    empty: 'No materials in this category yet.',
    socratic: 'Socratic method',
    socraticHint:
      'The mentor works differently here: instead of giving the solution, it asks questions until you reach the answer yourself.',
    year: 'year',
    fromTeacher: 'From a teacher',
    withFile: 'With a file',
    publish: 'Material',
    search: 'Title, subject, year',
    subject: 'Subject',
    grade: 'Grade',
    note: 'Tasks are rewritten after real exams — study analogues, not copies of official papers.',
    difficulty: { 1: 'Basic', 2: 'Easy', 3: 'Medium', 4: 'Advanced', 5: 'Olympiad' },
  },
};

/**
 * Цвет рейки кодирует категорию материала.
 *
 * Категорий пять и оттенков ровно пять, так что соответствие однозначное:
 * список читается сканированием по левому краю. Цвет при этом ничего не решает
 * сам по себе: название категории стоит словами в первой же строке.
 */

/** Строка материала учителя из базы. */
interface PublishedRow {
  id: string;
  title: string;
  subject: string;
  category: string | null;
  description: string | null;
  file_path: string | null;
  tasks: unknown;
  created_at: string;
  teacher_id: string;
  difficulty: number | null;
  year: number | null;
  grades: number[] | null;
  source: string | null;
}

/** Готовый материал и материал учителя, приведённые к одному виду. */
interface ListItem {
  id: string;
  title: string;
  category: ArchiveCategory;
  description: string;
  difficulty: Difficulty;
  year: number;
  /** Кто автор: составитель готового архива или имя учителя. */
  source: string;
  taskCount: number;
  hasFile: boolean;
  fromTeacher: boolean;
  subject: string;
  grades: number[];
}

type PublishedMaterial = ListItem;

export default function ArchivePage() {
  const { state } = useStore();
  const t = TEXT[state.language];

  const [category, setCategory] = useState<ArchiveCategory | 'all'>('all');
  const [query, setQuery] = useState('');
  const [subject, setSubject] = useState<string>('all');
  const [grade, setGrade] = useState<number | null>(null);
  const { profile } = useSchoolAuth();
  const canPublish = profile?.role === 'teacher' || isStaff(profile?.role);

  /*
    Материалы учителей лежат в одном списке с готовыми, а не в отдельной
    вкладке.

    Разделение было продиктовано разницей в доверии: готовый архив собран
    заранее, учительский появляется постоянно. Но ученику, который ищет
    задачи по теме, эта разница не помогает выбрать — она заставляет его
    открыть две вкладки и сравнить. Происхождение материала честнее
    показать плашкой на самой строке: видно сразу и не делит поиск надвое.
  */
  const [published, setPublished] = useState<PublishedMaterial[]>([]);

  useEffect(() => {
    let cancelled = false;
    const supabase = createClient();

    async function load() {
      const { data } = await supabase
        .from('archive_materials')
        .select('id, title, subject, category, description, file_path, tasks, created_at, teacher_id, difficulty, year, grades, source')
        .eq('status', 'approved')
        .order('created_at', { ascending: false })
        .limit(100);
      if (cancelled) return;

      const rows = (data ?? []) as PublishedRow[];
      const ids = [...new Set(rows.map((row) => row.teacher_id))];
      const names: Record<string, string> = {};
      if (ids.length > 0) {
        const { data: profiles } = await supabase.from('profiles').select('id, name').in('id', ids);
        for (const profile of (profiles ?? []) as { id: string; name: string }[]) {
          names[profile.id] = profile.name;
        }
      }
      if (cancelled) return;

      setPublished(
        rows.map((row) => ({
          id: row.id,
          title: row.title,
          category: (row.category ?? 'ent') as ArchiveCategory,
          description: row.description ?? '',
          difficulty: (row.difficulty ?? 3) as Difficulty,
          year: row.year ?? new Date().getFullYear(),
          source: names[row.teacher_id] ?? '—',
          taskCount: Array.isArray(row.tasks) ? row.tasks.length : 0,
          hasFile: Boolean(row.file_path),
          fromTeacher: true,
          // В базе хранится id предмета (math) — показываем его название, как у встроенных материалов.
          subject: eventSubjectTitle(row.subject ?? undefined, 'ru') ?? row.subject ?? '',
          grades: row.grades ?? [],
        })),
      );
    }

    load();
    return () => {
      cancelled = true;
    };
  }, []);

  const all: ListItem[] = [
    ...ARCHIVE.map((item) => ({
      id: item.id,
      title: item.title,
      category: item.category,
      description: item.description,
      difficulty: item.difficulty,
      year: item.year,
      source: item.source,
      taskCount: item.tasks.length,
      hasFile: Boolean(item.filePath),
      fromTeacher: false,
      subject: eventSubjectTitle(item.subjectId, 'ru') ?? '',
      grades: item.grades,
    })),
    ...published,
  ];

  const q = query.trim().toLocaleLowerCase();
  const materials = all.filter((item) => {
    if (category !== 'all' && item.category !== category) return false;
    if (subject !== 'all' && item.subject !== subject) return false;
    if (grade && item.grades.length > 0 && !item.grades.includes(grade)) return false;
    if (q && !`${item.title} ${item.subject} ${item.year} ${item.source}`.toLocaleLowerCase().includes(q)) return false;
    return true;
  });
  const subjects = [...new Set(all.map((item) => item.subject).filter(Boolean))].sort();

  return (
    <div className="mx-auto max-w-6xl px-4 py-5 sm:px-6 lg:py-8">
      <header className="flex flex-col gap-3 lg:flex-row lg:items-end lg:justify-between">
        <div className="min-w-0">
          <h1 className="text-[28px] font-bold tracking-[-0.02em] text-ink-900 sm:text-[32px]">{t.title}</h1>
          <p className="mt-1 max-w-xl text-sm text-ink-3">{t.socraticHint}</p>
        </div>
        <div className="flex gap-2">
          <label className="relative flex min-w-0 flex-1 items-center lg:w-72 lg:flex-none">
            <Icon name="search" size={17} className="pointer-events-none absolute left-3 text-ink-3" />
            <input
              type="search"
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              placeholder={t.search}
              aria-label={t.search}
              className="h-10 w-full rounded-[var(--radius-control)] border border-line bg-surface pl-9 pr-3 text-sm text-ink-900 outline-none placeholder:text-ink-3 focus:border-brand"
            />
          </label>
          {canPublish && (
            <Link
              href="/archive/community/new"
              className="inline-flex h-10 shrink-0 items-center gap-1.5 rounded-[var(--radius-control)] border border-line-2 bg-raised px-3 text-sm font-semibold text-ink hover:bg-surface-2"
            >
              <Icon name="plus" size={16} />
              {t.publish}
            </Link>
          )}
        </div>
      </header>

      <div className="mt-4 flex flex-wrap items-center gap-2">
        <div className="-mx-4 flex min-w-0 flex-1 gap-2 overflow-x-auto px-4 [scrollbar-width:none] sm:mx-0 sm:px-0 [&::-webkit-scrollbar]:hidden">
          {[{ id: 'all' as const, label: t.all }, ...ARCHIVE_CATEGORIES.map((item) => ({ id: item.id, label: item.title[state.language] }))].map(
            (item) => (
              <button
                key={item.id}
                type="button"
                onClick={() => setCategory(item.id)}
                aria-pressed={category === item.id}
                className={`h-9 shrink-0 rounded-full px-3.5 text-sm font-semibold transition-colors ${
                  category === item.id ? 'bg-ink-900 text-bg' : 'bg-surface text-ink-2 ring-1 ring-inset ring-line hover:text-ink-900'
                }`}
              >
                {item.label}
              </button>
            ),
          )}
        </div>
        <div className="hidden gap-2 lg:flex">
          <select
            value={subject}
            onChange={(event) => setSubject(event.target.value)}
            aria-label={t.subject}
            className="h-9 rounded-[10px] border border-line bg-surface px-2.5 text-sm font-semibold text-ink-2 outline-none"
          >
            <option value="all">{t.subject}</option>
            {subjects.map((item) => (
              <option key={item} value={item}>
                {item}
              </option>
            ))}
          </select>
          <select
            value={grade ?? ''}
            onChange={(event) => setGrade(event.target.value ? Number(event.target.value) : null)}
            aria-label={t.grade}
            className="h-9 rounded-[10px] border border-line bg-surface px-2.5 text-sm font-semibold text-ink-2 outline-none"
          >
            <option value="">{t.grade}</option>
            {[7, 8, 9, 10, 11].map((item) => (
              <option key={item} value={item}>
                {item}
              </option>
            ))}
          </select>
        </div>
      </div>

      {materials.length === 0 ? (
        <div className="mt-8">
          <EmptyState title={t.empty} description="" />
        </div>
      ) : (
        <ul className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-3">
          {materials.map((material) => {
            const meta = ARCHIVE_CATEGORIES.find((item) => item.id === material.category);
            const color = ARCHIVE_COLOR[material.category];
            const href = material.fromTeacher ? `/archive/community/${material.id}` : `/archive/${material.id}`;
            return (
              <li key={material.id}>
                <article className="t-lift group relative flex h-full flex-col rounded-[var(--radius-card)] border border-line bg-surface p-4 transition-colors hover:border-ink-3/40">
                  <div className="flex gap-3">
                    <span
                      className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl"
                      style={{ background: `color-mix(in srgb, ${color} 14%, transparent)`, color }}
                    >
                      {meta && <Icon name={meta.icon} size={20} />}
                    </span>
                    <div className="min-w-0">
                      <p className="text-[12px] font-medium text-ink-3">
                        {meta?.title[state.language]} · {material.year}
                      </p>
                      <h2 className="mt-0.5 line-clamp-2 text-[15px] font-semibold leading-snug text-ink-900">
                        <Link href={href} className="outline-none after:absolute after:inset-0 after:rounded-[var(--radius-card)] focus-visible:after:ring-2 focus-visible:after:ring-brand-500">
                          {material.title}
                        </Link>
                      </h2>
                    </div>
                  </div>
                  <p className="mt-2 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-ink-3">
                    {material.subject && <span>{material.subject}</span>}
                    {material.grades.length > 0 && <span>· {gradesLabel(material.grades, state.language === 'kk' ? 'сын' : state.language === 'en' ? 'gr.' : 'кл')}</span>}
                    <span className="inline-flex items-center gap-0.5" title={t.difficulty[material.difficulty]} aria-label={t.difficulty[material.difficulty]}>
                      ·
                      {[1, 2, 3, 4, 5].map((dot) => (
                        <span key={dot} className={`ml-0.5 h-1.5 w-1.5 rounded-full ${dot <= material.difficulty ? 'bg-gold' : 'bg-line-2'}`} />
                      ))}
                    </span>
                  </p>
                  <div className="mt-2 flex flex-wrap gap-1.5 text-[11px] font-semibold">
                    {material.fromTeacher && (
                      <span className="inline-flex items-center gap-1 rounded-md bg-ok-soft px-1.5 py-0.5 text-ok">
                        <Icon name="school" size={11} />
                        {t.fromTeacher}
                      </span>
                    )}
                    {material.hasFile && (
                      <span className="inline-flex items-center gap-1 rounded-md bg-surface-2 px-1.5 py-0.5 text-ink-2">
                        <Icon name="file" size={11} />
                        PDF
                      </span>
                    )}
                  </div>
                  <div className="mt-auto pt-4">
                  <div className="flex items-center justify-between gap-3 border-t border-line pt-3">
                    <p className="min-w-0 truncate text-xs text-ink-3">{t.tasks(material.taskCount)} · {material.source}</p>
                    <span className="inline-flex shrink-0 items-center gap-1 text-[13px] font-semibold text-ink-900">
                      {t.open}
                      <Icon name="arrowRight" size={14} className="transition-transform group-hover:translate-x-0.5" />
                    </span>
                  </div>
                  </div>
                </article>
              </li>
            );
          })}
        </ul>
      )}

      <p className="mt-5 flex gap-2 rounded-[var(--radius-card)] bg-surface p-3 text-xs text-ink-3">
        <Icon name="info" size={14} className="mt-px shrink-0" />
        {t.note}
      </p>
    </div>
  );
}

const ARCHIVE_COLOR: Record<ArchiveCategory, string> = {
  ent: 'var(--color-kind-olymp)',
  olympiad: 'var(--color-kind-contest)',
  ielts: 'var(--color-kind-school)',
  sat: 'var(--color-kind-course)',
  'sor-soch': '#8f5c0b',
};
