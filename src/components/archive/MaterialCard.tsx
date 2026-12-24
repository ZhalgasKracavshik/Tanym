'use client';

/** Карточка материала в списке: сборник слева, что внутри справа. */

import { gradesLabel, eventSubjectTitle } from '@/lib/events';
import { DIFFICULTY_TITLE, ARCHIVE_CATEGORIES } from '@/lib/archive';
import type { Dict, Language } from '@/lib/i18n';
import Link from '@/lib/navigation';
import { pluralRu } from '@/lib/plural';
import type { ArchiveEntry } from '@/lib/supabase/archive';
import type { Difficulty } from '@/lib/types';
import { glue } from '@/lib/typo';
import { Icon } from '../Icon';
import { Booklet } from './Booklet';

const TEXT: Dict<{ tasks: (n: number) => string; solved: (done: number, all: number) => string; grade: string; file: string; teacher: (name: string) => string }> = {
  ru: {
    tasks: (n) => `${n} ${pluralRu(n, 'задание', 'задания', 'заданий')}`,
    solved: (done, all) => (done === all ? 'Всё решено' : `Решено ${done} из ${all}`),
    grade: 'класс',
    file: 'Файл PDF',
    teacher: (name) => (name ? `От учителя: ${name}` : 'От учителя'),
  },
  kk: {
    tasks: (n) => `${n} тапсырма`,
    solved: (done, all) => (done === all ? 'Бәрі шешілді' : `${all} ішінен ${done} шешілді`),
    grade: 'сынып',
    file: 'PDF файлы',
    teacher: (name) => (name ? `Мұғалімнен: ${name}` : 'Мұғалімнен'),
  },
  en: {
    tasks: (n) => `${n} ${n === 1 ? 'task' : 'tasks'}`,
    solved: (done, all) => (done === all ? 'All solved' : `${done} of ${all} solved`),
    grade: 'grade',
    file: 'PDF file',
    teacher: (name) => (name ? `From a teacher: ${name}` : 'From a teacher'),
  },
};

/** Сложность: пять делений и слово рядом. */
export function DifficultyMark({ level, lang, className = '' }: { level: Difficulty; lang: Language; className?: string }) {
  return (
    <span className={`inline-flex items-center gap-2 ${className}`}>
      <span aria-hidden className="flex gap-[3px]">
        {[1, 2, 3, 4, 5].map((step) => (
          <span key={step} className={`h-[7px] w-[7px] rounded-full ${step <= level ? 'bg-gold' : 'bg-line-2'}`} />
        ))}
      </span>
      {DIFFICULTY_TITLE[lang][level]}
    </span>
  );
}

/** «Математика, 10–11 класс». */
export function materialAudience(entry: Pick<ArchiveEntry, 'subject' | 'grades'>, lang: Language): string {
  const subject = eventSubjectTitle(entry.subject, lang) ?? entry.subject;
  const grades = gradesLabel(entry.grades, TEXT[lang].grade);
  return [subject, grades].filter(Boolean).join(', ');
}

export function MaterialCard({ entry, solved, lang }: { entry: ArchiveEntry; solved: ReadonlySet<string>; lang: Language }) {
  const t = TEXT[lang];
  const category = ARCHIVE_CATEGORIES.find(({ id }) => id === entry.category)?.title[lang] ?? '';
  const audience = materialAudience(entry, lang);
  const total = entry.taskKeys.length;
  const done = entry.taskKeys.filter((key) => solved.has(key)).length;

  return (
    <article className="aj-card group relative flex h-full gap-4 rounded-[var(--radius-card)] bg-surface p-4 sm:gap-5 sm:p-5">
      <Booklet
        category={entry.category}
        year={entry.year}
        lang={lang}
        morph={`archive-${entry.id}`}
        className="w-[88px] self-start transition-[rotate,translate] duration-500 ease-(--ease-spring) group-hover:-translate-y-1 group-hover:-rotate-3 sm:w-[104px]"
      />
      <div className="flex min-w-0 flex-1 flex-col">
        <h2 className="line-clamp-3 text-[17px] font-bold leading-[1.25] tracking-[-0.01em] text-ink">
          <Link
            href={entry.href}
            className="outline-none after:absolute after:inset-0 after:z-[1] after:rounded-[var(--radius-card)] focus-visible:after:ring-2 focus-visible:after:ring-brand"
          >
            <span className="sr-only">{`${[category, entry.year].filter(Boolean).join(' ')}. `}</span>
            {glue(entry.title)}
          </Link>
        </h2>
        {audience && <p className="mt-1.5 text-[14px] leading-snug text-ink-2">{audience}</p>}
        <DifficultyMark level={entry.difficulty} lang={lang} className="mt-1.5 text-[14px] text-ink-2" />
        <p className="mt-auto flex flex-wrap items-center gap-x-4 gap-y-1 pt-3 text-[13.5px] font-semibold text-ink-3">
          {done > 0 ? (
            <span className="inline-flex items-center gap-1.5 text-ok">
              <Icon name="check" size={15} strokeWidth={2.6} />
              {t.solved(done, total)}
            </span>
          ) : (
            total > 0 && <span>{t.tasks(total)}</span>
          )}
          {entry.hasFile && (
            <span className="inline-flex items-center gap-1.5">
              <Icon name="file" size={15} />
              {t.file}
            </span>
          )}
        </p>
        {entry.teacher !== null && <p className="mt-1 truncate text-[13.5px] text-ink-3">{t.teacher(entry.teacher)}</p>}
      </div>
    </article>
  );
}
