'use client';

/**
 * Страница материала: условие, черновик и разговор с наставником.
 *
 * Одна на готовые материалы сайта и на материалы учителей. На широком
 * экране условие стоит слева и не уезжает, пока справа идёт разбор. На
 * телефоне оно сверху, а когда уходит за край, остаётся одной строкой
 * под шапкой: к условию возвращаются на каждом шаге.
 */

import { useEffect, useRef, useState, type ReactNode } from 'react';
import type { ArchiveCategory, ArchiveTaskKind } from '@/lib/archive';
import { celebrate } from '@/lib/celebrate';
import type { Dict } from '@/lib/i18n';
import { useSearchParams } from '@/lib/navigation';
import { smooth } from '@/lib/scroll';
import { useSolvedTasks } from '@/lib/solvedTasks';
import { useSchoolAuth } from '@/lib/supabase/useSchoolAuth';
import type { Difficulty } from '@/lib/types';
import { glue } from '@/lib/typo';
import { useKeyboardInset } from '@/lib/useKeyboardInset';
import { DetailBar } from '../DetailParts';
import { Icon } from '../Icon';
import { MathText } from '../MathText';
import { NavPill } from '../NavPill';
import { Scratchpad } from '../Scratchpad';
import { useStore } from '../StoreProvider';
import { SuccessCheck } from '../motion';
import { BackLink, Button, ButtonLink, IconButton } from '../ui';
import { ActionBar } from '../ui/ActionBar';
import { Booklet } from './Booklet';
import { useDialogue } from './dialogue';
import { DifficultyMark, materialAudience } from './MaterialCard';
import { MentorChat } from './MentorChat';

export interface ViewTask {
  /** Ключ для наставника: у материалов из базы он с приставкой «db:». */
  key: string;
  kind?: ArchiveTaskKind;
  options?: string[];
  prompt: string;
  unit?: string;
  opening: string;
  explanation: string;
}

export interface ViewMaterial {
  id: string;
  title: string;
  category: ArchiveCategory;
  year: number | null;
  subject: string;
  grades: number[];
  difficulty: Difficulty;
  /** Откуда материал. */
  source: string;
  description: string;
  tasks: ViewTask[];
}

export const MATERIAL_TEXT: Dict<{
  back: string;
  tasks: string;
  taskOf: (n: number, total: number) => string;
  taskN: (n: number) => string;
  solvedMark: string;
  unit: string;
  toTask: string;
  solved: string;
  solvedText: string;
  allSolved: string;
  allSolvedText: string;
  next: string;
  more: string;
  compare: string;
  restart: string;
}> = {
  ru: {
    back: 'Архив',
    tasks: 'Задания',
    taskOf: (n, total) => `Задание ${n} из ${total}`,
    taskN: (n) => `Задание ${n}`,
    solvedMark: 'решено',
    unit: 'Единица ответа',
    toTask: 'Вернуться к условию',
    solved: 'Задача решена',
    solvedText: 'Ответ нашёл не наставник, а ты.',
    allSolved: 'Все задания решены',
    allSolvedText: 'Этот материал пройден целиком. Можно брать следующий.',
    next: 'Следующее задание',
    more: 'К другим материалам',
    compare: 'Сравнить с разбором',
    restart: 'Решить заново',
  },
  kk: {
    back: 'Мұрағат',
    tasks: 'Тапсырмалар',
    taskOf: (n, total) => `${total} тапсырманың ${n}-і`,
    taskN: (n) => `${n}-тапсырма`,
    solvedMark: 'шешілді',
    unit: 'Жауаптың өлшем бірлігі',
    toTask: 'Шартқа оралу',
    solved: 'Есеп шешілді',
    solvedText: 'Жауапты тәлімгер емес, сен таптың.',
    allSolved: 'Барлық тапсырма шешілді',
    allSolvedText: 'Бұл материал толық өтілді. Келесісін алуға болады.',
    next: 'Келесі тапсырма',
    more: 'Басқа материалдарға',
    compare: 'Шешімімен салыстыру',
    restart: 'Қайта шешу',
  },
  en: {
    back: 'Archive',
    tasks: 'Tasks',
    taskOf: (n, total) => `Task ${n} of ${total}`,
    taskN: (n) => `Task ${n}`,
    solvedMark: 'solved',
    unit: 'Answer in',
    toTask: 'Back to the task',
    solved: 'Solved',
    solvedText: 'It was you who found the answer, not the mentor.',
    allSolved: 'All tasks solved',
    allSolvedText: 'You have finished this material. Time for the next one.',
    next: 'Next task',
    more: 'Other materials',
    compare: 'Compare with the solution',
    restart: 'Solve again',
  },
};

export const MATERIAL_PAGE = 'mx-auto max-w-[1240px] px-4 pt-2 sm:px-6 lg:pb-8 lg:pt-5';

/** Сборник, название и коротко о материале. */
export function MaterialHeader({ material, children }: { material: Omit<ViewMaterial, 'tasks' | 'description'>; children?: ReactNode }) {
  const { state } = useStore();
  const lang = state.language;
  const audience = materialAudience(material, lang);
  return (
    <header className="flex items-center gap-4 sm:gap-6">
      <Booklet category={material.category} year={material.year} lang={lang} morph={`archive-${material.id}`} className="w-[84px] sm:w-[112px]" />
      <div className="min-w-0">
        <h1 className="text-balance text-[25px] leading-[1.1] text-ink [overflow-wrap:anywhere] sm:text-[40px]">{glue(material.title)}</h1>
        <p className="mt-2 flex flex-wrap items-center gap-x-4 gap-y-1 text-[15px] text-ink-2">
          {audience && <span>{audience}</span>}
          <DifficultyMark level={material.difficulty} lang={lang} />
        </p>
        {material.source && <p className="mt-1 text-[14px] leading-snug text-ink-3 [overflow-wrap:anywhere]">{material.source}</p>}
        {children}
      </div>
    </header>
  );
}

export function MaterialView({
  material,
  actions,
  notice,
}: {
  material: ViewMaterial;
  /** Кнопки справа в верхней строке: файл, корзина. */
  actions?: ReactNode;
  /** Плашка над материалом: на проверке. */
  notice?: ReactNode;
}) {
  const { state } = useStore();
  const lang = state.language;
  const t = MATERIAL_TEXT[lang];
  const { profile } = useSchoolAuth();
  const { solved, mark } = useSolvedTasks(profile?.id);
  useKeyboardInset();

  const { tasks } = material;
  const asked = Number(useSearchParams().get('task'));
  const [index, setIndex] = useState(() => (Number.isInteger(asked) && asked >= 1 && asked <= tasks.length ? asked - 1 : 0));
  const task = tasks[index];
  const { dialogue, send, retry, restart, reveal } = useDialogue(`${profile?.id ?? 'me'}:${task.key}`, task.key, lang, state.profile, () => mark(task.key));

  const [scratchOpen, setScratchOpen] = useState(false);
  const topRef = useRef<HTMLDivElement>(null);
  const promptRef = useRef<HTMLDivElement>(null);
  const finaleRef = useRef<HTMLDivElement>(null);
  const scratchRef = useRef<HTMLDivElement>(null);

  // Праздник только за решение прямо сейчас, а не при каждом открытии решённого.
  const before = useRef({ key: task.key, solved: dialogue.solved });
  useEffect(() => {
    const was = before.current;
    before.current = { key: task.key, solved: dialogue.solved };
    if (!dialogue.solved || was.solved || was.key !== task.key || dialogue.turn === 0) return;
    finaleRef.current?.scrollIntoView({ behavior: smooth(), block: 'center' });
    void celebrate(finaleRef.current);
  }, [dialogue.solved, dialogue.turn, task.key]);

  // Условие ушло под шапку: показываем его строкой.
  const [pinned, setPinned] = useState(false);
  useEffect(() => {
    const node = promptRef.current;
    if (!node) return;
    const observer = new IntersectionObserver(([entry]) => setPinned(!entry.isIntersecting && entry.boundingClientRect.top < 0), { rootMargin: '-72px 0px 0px 0px' });
    observer.observe(node);
    return () => observer.disconnect();
  }, [task.key]);

  const open = (next: number) => {
    setIndex(next);
    setScratchOpen(false);
    // Номер задания в адресе: вернулся или обновил страницу — задание то же.
    window.history.replaceState(null, '', `${window.location.pathname}${next ? `?task=${next + 1}` : ''}`);
    topRef.current?.scrollIntoView({ behavior: smooth(), block: 'start' });
  };

  const done = (key: string) => solved.has(key);
  // Следующее нерешённое, а если дальше таких нет — первое из оставшихся.
  const left = tasks.map((_, i) => i).filter((i) => i !== index && !done(tasks[i].key));
  const next = left.find((i) => i > index) ?? left[0];
  const nextButton =
    next !== undefined ? (
      <Button size="lg" className="w-full" onClick={() => open(next)}>
        {t.next}
        <Icon name="arrow-right" size={19} />
      </Button>
    ) : (
      <ButtonLink size="lg" href="/archive" className="w-full">
        {t.more}
      </ButtonLink>
    );

  // Отрывок для чтения набран мельче, чем короткая задача: иначе он не влезает на экран.
  const long = task.prompt.length > 260;

  return (
    <article className={MATERIAL_PAGE}>
      <DetailBar back={<BackLink href="/archive">{t.back}</BackLink>}>{actions}</DetailBar>
      {notice}
      <MaterialHeader material={material} />

      <div ref={topRef} className="mt-6 scroll-mt-0 sm:mt-8 lg:grid lg:grid-cols-[minmax(0,1fr)_minmax(0,1.1fr)] lg:items-start lg:gap-10">
        <div className="lg:sticky lg:top-[92px]">
          {tasks.length > 1 && (
            <nav aria-label={t.tasks} className="mb-3 flex flex-wrap gap-2">
              {tasks.map((item, i) => {
                const active = i === index;
                const ready = done(item.key);
                return (
                  <button
                    key={item.key}
                    type="button"
                    aria-current={active ? 'step' : undefined}
                    aria-label={ready ? `${t.taskN(i + 1)}, ${t.solvedMark}` : t.taskN(i + 1)}
                    onClick={() => open(i)}
                    className={`relative isolate grid h-12 min-w-12 place-items-center rounded-[16px] text-[17px] font-bold outline-none [--press:.9] focus-visible:ring-2 focus-visible:ring-brand focus-visible:ring-offset-2 focus-visible:ring-offset-bg ${
                      active ? 'text-on-marker' : ready ? 'bg-ok-soft text-ok' : 'bg-surface text-ink-2 hover:text-ink'
                    }`}
                  >
                    {active && <NavPill id="archive-task" className="rounded-[16px]" />}
                    {i + 1}
                    {ready && (
                      <span aria-hidden className="aj-pop absolute -right-1 -top-1 grid h-5 w-5 place-items-center rounded-full bg-ok text-surface ring-2 ring-bg">
                        <Icon name="check" size={12} strokeWidth={3.2} />
                      </span>
                    )}
                  </button>
                );
              })}
            </nav>
          )}

          <div key={task.key} ref={promptRef} className="aj-rise rounded-[28px] bg-surface p-5 sm:p-7">
            <h2 className="text-[14px] font-semibold text-ink-3">{tasks.length > 1 ? t.taskOf(index + 1, tasks.length) : t.taskN(1)}</h2>
            <p className={`mt-2 whitespace-pre-line font-semibold text-ink [overflow-wrap:anywhere] ${long ? 'text-[17px] leading-relaxed' : 'text-[20px] leading-[1.42] tracking-[-0.01em] sm:text-[23px]'}`}>
              <MathText>{task.prompt}</MathText>
            </p>
            {task.unit && <p className="mt-3 text-[14px] text-ink-3">{`${t.unit}: ${task.unit}`}</p>}
          </div>

          <div ref={scratchRef} className={`scroll-mb-28 ${scratchOpen ? 'mt-3' : ''}`}>
            <Scratchpad key={task.key} open={scratchOpen} onOpenChange={setScratchOpen} />
          </div>
        </div>

        <div className="relative mt-7 lg:mt-0">
          {/* Строка с условием. Нулевая высота: место она не занимает, даже когда видна. */}
          <div className="sticky top-[60px] z-20 h-0 md:top-[68px] lg:hidden">
            <button
              type="button"
              aria-label={t.toTask}
              data-show={pinned}
              onClick={() => topRef.current?.scrollIntoView({ behavior: smooth(), block: 'start' })}
              className="aj-pinned absolute -inset-x-4 top-0 flex min-h-12 items-center gap-3 rounded-b-[20px] bg-surface px-5 pb-2.5 pt-1.5 text-left shadow-[0_14px_22px_-18px_rgb(0_20_40/0.45)] outline-none [--press:1] focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-brand sm:-inset-x-6"
            >
              <span className="shrink-0 text-[14px] font-extrabold text-brand-ink">{tasks.length > 1 ? index + 1 : <Icon name="file" size={17} />}</span>
              <span className="min-w-0 flex-1 truncate text-[14.5px] font-semibold text-ink">{task.prompt.replace(/\s+/g, ' ')}</span>
              <Icon name="chevron-up" size={18} className="shrink-0 text-ink-3" />
            </button>
          </div>

          <MentorChat
            key={task.key}
            task={task}
            dialogue={dialogue}
            onSend={send}
            onRetry={retry}
            onReveal={reveal}
            scratchOpen={scratchOpen}
            onScratch={() => {
              setScratchOpen((value) => !value);
              if (!scratchOpen) window.setTimeout(() => scratchRef.current?.scrollIntoView({ behavior: smooth(), block: 'nearest' }), 60);
            }}
            finale={
              <div ref={finaleRef} className="aj-pop mt-4 rounded-[28px] bg-ok-soft p-5 sm:p-6">
                <div className="flex items-center gap-4">
                  <span className="grid h-14 w-14 shrink-0 place-items-center rounded-[18px] bg-ok text-surface">
                    <SuccessCheck size={30} />
                  </span>
                  <div className="min-w-0 flex-1">
                    <p className="text-[21px] font-extrabold leading-tight tracking-[-0.02em] text-ink">{next === undefined && tasks.length > 1 ? t.allSolved : t.solved}</p>
                    <p className="mt-1 text-[15px] leading-snug text-ink-2">{next === undefined && tasks.length > 1 ? t.allSolvedText : t.solvedText}</p>
                  </div>
                  <IconButton icon="refresh" label={t.restart} onClick={restart} className="-mr-2 self-start hover:!bg-surface" />
                </div>
                <div className={`mt-5 flex flex-wrap gap-2.5 ${dialogue.revealed ? 'max-lg:hidden' : ''}`}>
                  <span className="max-lg:hidden">{nextButton}</span>
                  {!dialogue.revealed && (
                    <Button size="lg" variant="secondary" className="!bg-surface max-lg:w-full" onClick={reveal}>
                      {t.compare}
                    </Button>
                  )}
                </div>
              </div>
            }
          />
        </div>
      </div>

      {dialogue.solved && <ActionBar>{nextButton}</ActionBar>}
    </article>
  );
}
