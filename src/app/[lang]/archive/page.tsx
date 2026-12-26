'use client';

/**
 * Архив заданий: материалы ЕНТ, олимпиад, IELTS, SAT и суммативных работ.
 *
 * Здесь нет ни рекомендаций, ни адаптации, и это сознательно. Ученик
 * приходит с конкретным намерением («мне нужен SAT»), и подстраивать под
 * него выдачу значило бы мешать.
 */

import { Suspense, useEffect, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { MaterialCard } from '@/components/archive/MaterialCard';
import { Icon } from '@/components/Icon';
import { useLoadFailedText } from '@/components/LoadFailed';
import { useStore } from '@/components/StoreProvider';
import { Button, EmptyState, Skeleton } from '@/components/ui';
import { PageHeader } from '@/components/ui/PageHeader';
import { Segmented } from '@/components/ui/Segmented';
import { SearchField, SelectBox } from '@/components/ui/fields';
import { ARCHIVE_CATEGORIES, type ArchiveCategory } from '@/lib/archive';
import { eventSubjectTitle } from '@/lib/events';
import type { Dict } from '@/lib/i18n';
import { ENTER } from '@/lib/motion-config';
import { useSearchParams } from '@/lib/navigation';
import { isStaff } from '@/lib/roles';
import { finder, subjectWords } from '@/lib/search';
import { useSolvedTasks } from '@/lib/solvedTasks';
import { useArchive } from '@/lib/supabase/archive';
import { useSchoolAuth } from '@/lib/supabase/useSchoolAuth';

const TEXT: Dict<{
  title: string;
  subtitle: string;
  /** Для родителя и учителя: решает не читатель, а ученик. */
  subtitleAdult: string;
  add: string;
  search: string;
  categories: string;
  all: string;
  subject: string;
  anySubject: string;
  grade: string;
  anyGrade: string;
  gradeN: (n: number) => string;
  nothing: string;
  nothingText: string;
  reset: string;
  failed: string;
  note: string;
}> = {
  ru: {
    title: 'Архив заданий',
    subtitle: 'Наставник не выдаёт ответ, а подводит к нему вопросами. Решение откроется, если застрянешь.',
    subtitleAdult: 'Наставник не выдаёт ответ, а подводит к нему вопросами. Решение откроется, если ученик застрянет.',
    add: 'Добавить материал',
    search: 'Название, предмет или год',
    categories: 'Экзамен',
    all: 'Все',
    subject: 'Предмет',
    anySubject: 'Все предметы',
    grade: 'Класс',
    anyGrade: 'Все классы',
    gradeN: (n) => `${n} класс`,
    nothing: 'Ничего не нашлось',
    nothingText: 'Попробуй другое слово или убери фильтры.',
    reset: 'Сбросить фильтры',
    failed: 'Материалы учителей не загрузились.',
    note: 'Задания составлены по образцу настоящих экзаменов. Это учебные аналоги, а не копии официальных вариантов.',
  },
  kk: {
    title: 'Тапсырмалар мұрағаты',
    subtitle: 'Тәлімгер жауапты айтпайды, сұрақ қойып соған жетелейді. Тұрып қалсаң, шешімі ашылады.',
    subtitleAdult: 'Тәлімгер жауапты айтпайды, сұрақ қойып соған жетелейді. Оқушы тұрып қалса, шешімі ашылады.',
    add: 'Материал қосу',
    search: 'Атауы, пән немесе жыл',
    categories: 'Емтихан',
    all: 'Барлығы',
    subject: 'Пән',
    anySubject: 'Барлық пән',
    grade: 'Сынып',
    anyGrade: 'Барлық сынып',
    gradeN: (n) => `${n}-сынып`,
    nothing: 'Ештеңе табылмады',
    nothingText: 'Басқа сөзбен іздеп көр немесе сүзгілерді алып таста.',
    reset: 'Сүзгілерді тазарту',
    failed: 'Мұғалімдердің материалдары жүктелмеді.',
    note: 'Тапсырмалар нағыз емтихан үлгісімен құрастырылған. Бұл ресми нұсқалардың көшірмесі емес, оқу баламасы.',
  },
  en: {
    title: 'Task archive',
    subtitle: 'The mentor does not hand you the answer, it asks questions that lead there. The solution opens if you get stuck.',
    subtitleAdult: 'The mentor does not hand over the answer, it asks questions that lead there. The solution opens if the student gets stuck.',
    add: 'Add material',
    search: 'Title, subject or year',
    categories: 'Exam',
    all: 'All',
    subject: 'Subject',
    anySubject: 'All subjects',
    grade: 'Grade',
    anyGrade: 'All grades',
    gradeN: (n) => `Grade ${n}`,
    nothing: 'Nothing found',
    nothingText: 'Try another word or remove the filters.',
    reset: 'Reset filters',
    failed: 'Materials from teachers did not load.',
    note: 'The tasks are modelled on real exams. They are study analogues, not copies of official papers.',
  },
};

/** Как раздел называют в школе на любом из языков: «СОР» и «БЖБ» — одно и то же. */
const CATEGORY_WORDS: Record<ArchiveCategory, string> = {
  ent: 'ЕНТ ҰБТ UNT экзамен',
  olympiad: 'олимпиада olympiad',
  ielts: 'IELTS английский ағылшын',
  sat: 'SAT',
  'sor-soch': 'СОР СОЧ БЖБ ТЖБ четверть тоқсан контрольная',
};

type CategoryFilter = ArchiveCategory | 'all';

interface Filters {
  category: CategoryFilter;
  subject: string;
  grade: string;
  text: string;
}

const NO_FILTERS: Filters = { category: 'all', subject: '', grade: '', text: '' };

/* Фильтры живут в адресе, как в афише: вернулся со страницы материала — подборка на месте. */
function readFilters(params: URLSearchParams): Filters {
  const category = params.get('category');
  const grade = params.get('grade') ?? '';
  return {
    category: ARCHIVE_CATEGORIES.some(({ id }) => id === category) ? (category as ArchiveCategory) : 'all',
    subject: (params.get('subject') ?? '').slice(0, 60),
    grade: /^\d{1,2}$/.test(grade) ? grade : '',
    text: (params.get('q') ?? '').slice(0, 80),
  };
}

function writeFilters({ category, subject, grade, text }: Filters): string {
  const params = new URLSearchParams();
  if (text.trim()) params.set('q', text.trim());
  if (category !== 'all') params.set('category', category);
  if (subject) params.set('subject', subject);
  if (grade) params.set('grade', grade);
  return params.toString();
}

const PAGE = 'mx-auto max-w-[1360px] px-4 py-6 sm:px-6 lg:py-10';
const GRID = 'mt-7 grid gap-3 sm:gap-5 md:grid-cols-2 xl:grid-cols-3';

export default function ArchivePage() {
  // Адрес читает useSearchParams, ему нужна граница Suspense.
  return (
    <Suspense fallback={<div className={PAGE} aria-hidden />}>
      <Archive />
    </Suspense>
  );
}

function Archive() {
  const { state } = useStore();
  const lang = state.language;
  const t = TEXT[lang];
  const { retry: again } = useLoadFailedText();
  const { profile } = useSchoolAuth();
  const { entries, loading, error, retry } = useArchive();
  const { solved } = useSolvedTasks(profile?.id);

  const search = useSearchParams().toString();
  const [filters, setFilters] = useState<Filters>(() => readFilters(new URLSearchParams(search)));
  const update = (patch: Partial<Filters>) => setFilters((current) => ({ ...current, ...patch }));
  const written = writeFilters(filters);
  const [seen, setSeen] = useState(search);
  if (search !== seen) {
    setSeen(search);
    if (search !== written) setFilters(readFilters(new URLSearchParams(search)));
  }
  useEffect(() => {
    if (written === window.location.search.slice(1)) return;
    // Печатают — пишем, когда закончили: Safari ограничивает частоту replaceState.
    const id = window.setTimeout(() => {
      window.history.replaceState(null, '', `${window.location.pathname}${written ? `?${written}` : ''}`);
    }, 250);
    return () => window.clearTimeout(id);
  }, [written]);

  const subjectTitle = (id: string) => eventSubjectTitle(id, lang) ?? id;
  const find = finder(filters.text);
  // Всё, кроме экзамена: по этому списку считаются числа на вкладках.
  const suitable = entries.filter((entry) => {
    if (filters.subject && entry.subject !== filters.subject) return false;
    // Материал без классов подходит всем.
    if (filters.grade && entry.grades.length > 0 && !entry.grades.includes(Number(filters.grade))) return false;
    return find([entry.title, `${subjectTitle(entry.subject)} ${subjectWords(entry.subject)}`, CATEGORY_WORDS[entry.category], entry.year, entry.teacher], entry.description) > 0;
  });
  const visible = suitable.filter((entry) => filters.category === 'all' || entry.category === filters.category);
  const count = (category: CategoryFilter) => (category === 'all' ? suitable.length : suitable.filter((entry) => entry.category === category).length);
  const subjects = [...new Set(entries.map((entry) => entry.subject).filter(Boolean))].map((id) => ({ value: id, label: subjectTitle(id) })).sort((a, b) => a.label.localeCompare(b.label, lang));
  const grades = [...new Set(entries.flatMap((entry) => entry.grades))].sort((a, b) => a - b).map((grade) => ({ value: String(grade), label: t.gradeN(grade) }));
  const canAdd = profile?.role === 'teacher' || isStaff(profile?.role);

  return (
    <div className={PAGE}>
      <PageHeader title={t.title} text={profile && profile.role !== 'student' ? t.subtitleAdult : t.subtitle} action={canAdd ? { href: '/archive/community/new', label: t.add } : undefined} />

      <div className="mt-6 grid grid-cols-2 gap-2.5 sm:mt-7 lg:grid-cols-[minmax(0,1fr)_220px_180px]">
        <SearchField className="col-span-2 lg:col-span-1" label={t.search} value={filters.text} onChange={(text) => update({ text })} maxLength={80} />
        <SelectBox plain label={t.subject} placeholder={t.anySubject} value={filters.subject} onChange={(subject) => update({ subject })} options={subjects} />
        <SelectBox plain label={t.grade} placeholder={t.anyGrade} value={filters.grade} onChange={(grade) => update({ grade })} options={grades} />
      </div>

      <div className="aj-rail -mx-4 mt-3 overflow-x-auto px-4 [scrollbar-width:none] sm:mx-0 sm:px-0 [&::-webkit-scrollbar]:hidden">
        <Segmented
          label={t.categories}
          value={filters.category}
          onChange={(category) => update({ category })}
          options={[
            { value: 'all' as CategoryFilter, label: t.all, count: count('all') },
            ...ARCHIVE_CATEGORIES.map(({ id, title }) => ({ value: id as CategoryFilter, label: title[lang], count: count(id) })),
          ]}
          className="w-max"
        />
      </div>

      {visible.length === 0 && !loading ? (
        <div className="mt-8">
          <EmptyState
            icon="search"
            title={t.nothing}
            description={t.nothingText}
            action={
              <Button variant="secondary" onClick={() => setFilters(NO_FILTERS)}>
                {t.reset}
              </Button>
            }
          />
        </div>
      ) : (
        <motion.div layout="position" className={GRID}>
          <AnimatePresence mode="popLayout" initial={false}>
            {visible.map((entry) => (
              <motion.div
                key={entry.id}
                layout="position"
                initial={{ opacity: 0, scale: 0.96 }}
                animate={{ opacity: 1, scale: 1 }}
                exit={{ opacity: 0, scale: 0.96, transition: { duration: 0.12 } }}
                transition={ENTER}
                className="h-full min-w-0"
              >
                <MaterialCard entry={entry} solved={solved} lang={lang} />
              </motion.div>
            ))}
          </AnimatePresence>
          {loading && <Skeleton className="h-[166px] !rounded-[var(--radius-card)] sm:h-[186px]" />}
        </motion.div>
      )}

      {error && (
        <div role="status" className="aj-rise mt-5 flex flex-wrap items-center gap-x-4 gap-y-2 rounded-[var(--radius-card)] bg-surface py-3 pl-5 pr-3 text-[15px] text-ink-2">
          <span className="min-w-0 flex-1 basis-56">{t.failed}</span>
          <Button variant="secondary" onClick={retry}>
            {again}
          </Button>
        </div>
      )}

      <p className="mt-8 flex max-w-3xl items-start gap-2.5 text-[15px] leading-snug text-ink-2">
        <Icon name="info" size={20} className="mt-px shrink-0 text-ink-3" />
        {t.note}
      </p>
    </div>
  );
}
