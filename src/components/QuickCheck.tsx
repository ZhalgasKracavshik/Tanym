'use client';

/**
 * «Проверь себя за 5 минут»: пять заданий в шторке на странице события.
 *
 * Отвечает на вопрос, который останавливает перед заявкой: «а я потяну?».
 * Вход не нужен. Задания школьные, а не олимпиадные, и экран говорит об этом
 * прямо. Верно или нет, решает сервер; ответы видны только в конце.
 */

import { useCallback, useEffect, useRef, useState, type FormEvent, type ReactNode } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import type { Dict, Language } from '@/lib/i18n';
import { ENTER } from '@/lib/motion-config';
import type { QuickAnswer, QuickQuestion, QuickResult } from '@/lib/quickCheck';
import { Icon } from './Icon';
import { LoadFailed } from './LoadFailed';
import { MathText } from './MathText';
import { Button, Skeleton } from './ui';
import { TextField } from './ui/fields';
import { Sheet } from './ui/Sheet';

const TEXT: Dict<{
  title: string;
  lead: (subject: string) => string;
  start: string;
  of: (n: number, total: number) => string;
  answer: string;
  next: string;
  finish: string;
  back: string;
  skip: string;
  score: (n: number, total: number) => string;
  /** Подпись под счётом: от «всё верно» до «ничего». */
  verdict: (n: number, total: number) => string;
  strong: string;
  begin: string;
  allRight: string;
  review: string;
  yours: string;
  none: string;
  right: string;
  correct: string;
  wrong: string;
  again: string;
  russian: string | null;
}> = {
  ru: {
    title: 'Проверь себя за 5 минут',
    lead: (subject) => `Пять школьных заданий, предмет: ${subject.toLocaleLowerCase('ru')}. Это не вариант олимпиады, но сразу видно, что уже получается и с чего начать. Вход не нужен.`,
    start: 'Начать',
    of: (n, total) => `Задание ${n} из ${total}`,
    answer: 'Твой ответ',
    next: 'Дальше',
    finish: 'Узнать результат',
    back: 'Назад',
    skip: 'Не знаю',
    score: (n, total) => `${n} из ${total}`,
    verdict: (n, total) => (n === total ? 'Всё верно. База крепкая, можно браться за задания сложнее.' : n >= 3 ? 'Хорошая база. Осталось подтянуть пару мест.' : n > 0 ? 'Есть с чего начать. До старта ещё можно успеть.' : 'Пока трудно, и это нормально. Начни с одной темы.'),
    strong: 'Уже получается',
    begin: 'Начни с темы',
    allRight: 'Ошибок нет',
    review: 'Разбор заданий',
    yours: 'Твой ответ',
    none: 'не знаю',
    right: 'Верный ответ',
    correct: 'Верно',
    wrong: 'Ошибка',
    again: 'Ещё пять заданий',
    russian: null,
  },
  kk: {
    title: '5 минутта өзіңді тексер',
    lead: (subject) => `Мектеп бағдарламасынан бес тапсырма, пән: ${subject.toLocaleLowerCase('kk')}. Бұл олимпиада нұсқасы емес, бірақ не білетінің және неден бастау керегі бірден көрінеді. Кіру қажет емес.`,
    start: 'Бастау',
    of: (n, total) => `${total} тапсырманың ${n}-і`,
    answer: 'Сенің жауабың',
    next: 'Келесі',
    finish: 'Нәтижені көру',
    back: 'Артқа',
    skip: 'Білмеймін',
    score: (n, total) => `${n} / ${total}`,
    verdict: (n, total) => (n === total ? 'Бәрі дұрыс. Негізің берік, күрделірек тапсырмаларға кірісуге болады.' : n >= 3 ? 'Негізің жақсы. Бірер жерін пысықтау қалды.' : n > 0 ? 'Бастайтын жерің бар. Басталғанша үлгеруге болады.' : 'Әзірге қиын, бұл қалыпты жағдай. Бір тақырыптан баста.'),
    strong: 'Қазірдің өзінде шығады',
    begin: 'Мына тақырыптан баста',
    allRight: 'Қате жоқ',
    review: 'Тапсырмаларды талдау',
    yours: 'Сенің жауабың',
    none: 'білмеймін',
    right: 'Дұрыс жауап',
    correct: 'Дұрыс',
    wrong: 'Қате',
    again: 'Тағы бес тапсырма',
    russian: 'Тапсырмалар мен талдаулар әзірге орыс тілінде.',
  },
  en: {
    title: 'Test yourself in 5 minutes',
    lead: (subject) => `Five school-level tasks, subject: ${subject}. This is not an olympiad paper, but it shows what you already know and where to begin. No login needed.`,
    start: 'Start',
    of: (n, total) => `Task ${n} of ${total}`,
    answer: 'Your answer',
    next: 'Next',
    finish: 'See the result',
    back: 'Back',
    skip: 'I don’t know',
    score: (n, total) => `${n} out of ${total}`,
    verdict: (n, total) => (n === total ? 'All correct. Your basics are solid, so try something harder.' : n >= 3 ? 'Good basics. Just a couple of gaps left.' : n > 0 ? 'You have something to build on, and there is still time.' : 'Hard for now, and that is fine. Begin with one topic.'),
    strong: 'You already know',
    begin: 'Begin with',
    allRight: 'No mistakes',
    review: 'Task by task',
    yours: 'Your answer',
    none: 'I don’t know',
    right: 'Correct answer',
    correct: 'Correct',
    wrong: 'Mistake',
    again: 'Five more tasks',
    russian: 'Tasks and explanations are in Russian for now.',
  },
};

/** Приглашение на странице события. */
export function QuickCheckCard({ subject, lang, onStart }: { subject: string; lang: Language; onStart: () => void }) {
  const t = TEXT[lang];
  return (
    <section className="mt-10 flex flex-col gap-4 rounded-[28px] bg-surface p-5 sm:flex-row sm:items-center sm:gap-6 sm:p-6">
      <span className="grid h-14 w-14 shrink-0 place-items-center rounded-[18px] bg-brand-soft text-brand-ink">
        <Icon name="target" size={26} />
      </span>
      <div className="min-w-0 flex-1">
        <h2 className="text-[19px] font-extrabold leading-tight tracking-[-0.02em] text-ink">{t.title}</h2>
        <p className="mt-1.5 text-pretty text-[15px] leading-relaxed text-ink-2">
          {t.lead(subject)} {t.russian}
        </p>
      </div>
      <Button variant="soft" size="lg" onClick={onStart} className="shrink-0 max-sm:w-full">
        {t.start}
      </Button>
    </section>
  );
}

export function QuickCheckSheet({
  open,
  onClose,
  eventId,
  lang,
  action,
}: {
  open: boolean;
  onClose: () => void;
  eventId: string;
  lang: Language;
  /** Главное действие после результата: сохранить событие, войти или составить план. */
  action: ReactNode;
}) {
  const t = TEXT[lang];
  return (
    <Sheet open={open} onClose={onClose} title={t.title} description={t.russian} width={600}>
      {/* Содержимое исчезает вместе с окном: следующее открытие начинает с новых заданий. */}
      <Check eventId={eventId} lang={lang} action={action} />
    </Sheet>
  );
}

type Phase =
  | { name: 'loading' }
  | { name: 'failed'; retry: 'load' | 'send' }
  | { name: 'ask'; index: number; sending?: boolean }
  | { name: 'result'; result: QuickResult };

function Check({ eventId, lang, action }: { eventId: string; lang: Language; action: ReactNode }) {
  const t = TEXT[lang];
  const [questions, setQuestions] = useState<QuickQuestion[]>([]);
  const [answers, setAnswers] = useState<Record<string, string>>({});
  const [phase, setPhase] = useState<Phase>({ name: 'loading' });
  const [round, setRound] = useState(0);
  const top = useRef<HTMLDivElement>(null);
  const url = `/api/events/${eventId}/check`;

  useEffect(() => {
    const abort = new AbortController();
    fetch(url, { signal: abort.signal })
      .then((response) => (response.ok ? response.json() : Promise.reject(new Error(String(response.status)))))
      .then((data: { questions: QuickQuestion[] }) => {
        setQuestions(data.questions);
        setAnswers({});
        setPhase({ name: 'ask', index: 0 });
      })
      .catch(() => {
        if (!abort.signal.aborted) setPhase({ name: 'failed', retry: 'load' });
      });
    return () => abort.abort();
  }, [url, round]);

  const reload = useCallback(() => {
    setPhase({ name: 'loading' });
    setRound((value) => value + 1);
  }, []);

  // Новое задание и результат читаются сверху, и программа чтения узнаёт о смене.
  const place = phase.name === 'ask' ? phase.index : phase.name;
  useEffect(() => {
    if (place === 'loading' || place === 0) return;
    top.current?.focus({ preventScroll: true });
    top.current?.closest('.aj-sheet-body')?.scrollTo({ top: 0 });
  }, [place]);

  async function send(all: Record<string, string>) {
    const body: { answers: QuickAnswer[] } = { answers: questions.map(({ id }) => ({ taskId: id, answer: all[id] ?? '' })) };
    setPhase({ name: 'ask', index: questions.length - 1, sending: true });
    try {
      const response = await fetch(url, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
      if (!response.ok) throw new Error(String(response.status));
      setPhase({ name: 'result', result: await response.json() });
    } catch {
      setPhase({ name: 'failed', retry: 'send' });
    }
  }

  if (phase.name === 'loading') {
    return (
      <div className="space-y-3">
        <Skeleton className="h-2 w-full" />
        <Skeleton className="h-16 w-full" />
        {[0, 1, 2, 3].map((row) => (
          <Skeleton key={row} className="h-14 w-full" />
        ))}
      </div>
    );
  }
  if (phase.name === 'failed') return <LoadFailed onRetry={phase.retry === 'load' ? reload : () => void send(answers)} guestCasual />;

  if (phase.name === 'result') {
    return (
      <div ref={top} tabIndex={-1} className="outline-none">
        <Result result={phase.result} lang={lang} action={action} onAgain={reload} />
      </div>
    );
  }

  const { index, sending } = phase;
  const question = questions[index];
  const value = answers[question.id] ?? '';
  const last = index === questions.length - 1;

  function go(answer: string) {
    const all = { ...answers, [question.id]: answer };
    setAnswers(all);
    if (last) void send(all);
    else setPhase({ name: 'ask', index: index + 1 });
  }

  return (
    <form
      onSubmit={(event: FormEvent) => {
        event.preventDefault();
        if (value.trim() && !sending) go(value);
      }}
    >
      <div aria-hidden className="mb-5 grid grid-cols-5 gap-1.5">
        {questions.map((item, i) => (
          <span key={item.id} className={`h-1.5 rounded-full transition-colors duration-300 ${i < index ? 'bg-brand' : i === index ? 'bg-gold' : 'bg-surface-2'}`} />
        ))}
      </div>
      <AnimatePresence mode="wait" initial={false}>
        <motion.div key={question.id} initial={{ opacity: 0, x: 18 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0, x: -14, transition: { duration: 0.14 } }} transition={ENTER}>
          <div ref={top} tabIndex={-1} className="outline-none">
            <p className="text-[14px] font-semibold text-ink-3">{t.of(index + 1, questions.length)}</p>
            <p id={`q-${question.id}`} className="mt-1.5 text-pretty text-[19px] font-bold leading-snug text-ink">
              <MathText>{question.prompt}</MathText>
            </p>
          </div>
          {question.options ? (
            <div role="radiogroup" aria-labelledby={`q-${question.id}`} className="mt-5 grid gap-2">
              {question.options.map((option) => {
                const active = option === value;
                return (
                  <label
                    key={option}
                    className={`flex min-h-[52px] cursor-pointer items-center gap-3 rounded-[18px] px-4 py-3 text-[16px] font-semibold leading-snug transition-colors duration-150 has-focus-visible:ring-2 has-focus-visible:ring-brand ${
                      active ? 'bg-brand-soft text-brand-ink' : 'bg-surface-2 text-ink hover:bg-line'
                    }`}
                  >
                    <input type="radio" name={question.id} value={option} checked={active} onChange={() => setAnswers({ ...answers, [question.id]: option })} className="sr-only" />
                    <span aria-hidden className={`grid h-6 w-6 shrink-0 place-items-center rounded-full ${active ? 'bg-brand text-on-brand' : 'bg-surface'}`}>
                      {active && <Icon name="check" size={14} strokeWidth={3} />}
                    </span>
                    <span className="min-w-0 [overflow-wrap:anywhere]">
                      <MathText>{option}</MathText>
                    </span>
                  </label>
                );
              })}
            </div>
          ) : (
            <TextField
              className="mt-5"
              label={t.answer}
              value={value}
              onChange={(next) => setAnswers({ ...answers, [question.id]: next })}
              autoComplete="off"
              autoCapitalize="none"
              spellCheck={false}
              maxLength={300}
            />
          )}
        </motion.div>
      </AnimatePresence>
      <div className="mt-6 flex items-center gap-2.5">
        {index > 0 && (
          <Button type="button" size="lg" variant="ghost" disabled={sending} onClick={() => setPhase({ name: 'ask', index: index - 1 })} aria-label={t.back} className="!px-3.5">
            <Icon name="arrow-left" size={18} />
          </Button>
        )}
        <Button type="button" size="lg" variant="secondary" disabled={sending} onClick={() => go('')} className="flex-1 whitespace-nowrap !px-3">
          {t.skip}
        </Button>
        <Button type="submit" size="lg" loading={sending} disabled={!value.trim()} className="flex-[1.5] whitespace-nowrap !px-3">
          {last ? t.finish : t.next}
        </Button>
      </div>
    </form>
  );
}

function Result({ result, lang, action, onAgain }: { result: QuickResult; lang: Language; action: ReactNode; onAgain: () => void }) {
  const t = TEXT[lang];
  const total = result.items.length;
  return (
    <>
      <p className="text-[52px] font-extrabold leading-none tracking-[-0.04em] text-ink">{t.score(result.correct, total)}</p>
      <p className="mt-3 text-pretty text-[16px] leading-relaxed text-ink-2">{t.verdict(result.correct, total)}</p>

      <div className="mt-5 grid gap-2.5 sm:grid-cols-2">
        {result.strong.length > 0 && (
          <div className="rounded-[20px] bg-ok-soft p-4">
            <h3 className="flex items-center gap-2 text-[15px] font-bold text-ok">
              <Icon name="check" size={17} strokeWidth={2.6} />
              {t.strong}
            </h3>
            <ul className="mt-2 space-y-1 text-[15px] leading-snug text-ink">
              {result.strong.map((topic) => (
                <li key={topic}>{topic}</li>
              ))}
            </ul>
          </div>
        )}
        <div className={`rounded-[20px] bg-gold-soft p-4 ${result.strong.length ? '' : 'sm:col-span-2'}`}>
          <h3 className="flex items-center gap-2 text-[15px] font-bold text-gold-ink">
            <Icon name="flag" size={17} />
            {result.start ? t.begin : t.allRight}
          </h3>
          {result.start && <p className="mt-2 text-[15px] leading-snug text-ink">{result.start}</p>}
        </div>
      </div>

      <div className="mt-5 flex flex-wrap gap-2.5 *:grow">
        {action}
        <Button size="lg" variant="secondary" onClick={onAgain}>
          {t.again}
        </Button>
      </div>

      <h3 className="mt-8 text-[17px] font-bold text-ink">{t.review}</h3>
      <ul className="mt-2.5 space-y-2">
        {result.items.map((item) => (
          <li key={item.id}>
            <details className="group rounded-[18px] bg-surface-2">
              <summary className="flex min-h-[52px] cursor-pointer list-none items-start gap-3 rounded-[18px] px-4 py-3.5 text-[15px] font-semibold leading-snug text-ink outline-none focus-visible:ring-2 focus-visible:ring-brand [&::-webkit-details-marker]:hidden">
                <Icon name={item.correct ? 'check' : 'close'} size={18} strokeWidth={2.6} className={`mt-px shrink-0 ${item.correct ? 'text-ok' : 'text-hot'}`} />
                <span className="sr-only">{item.correct ? t.correct : t.wrong}</span>
                <span className="min-w-0 flex-1">
                  <MathText>{item.prompt}</MathText>
                </span>
                <Icon name="chevron-down" size={18} className="mt-px shrink-0 text-ink-3 transition-transform duration-200 group-open:rotate-180" />
              </summary>
              <div className="px-4 pb-4 pl-[46px] text-[15px] leading-relaxed text-ink-2">
                {!item.correct && (
                  <p>
                    {t.yours}: <MathText>{item.yours || t.none}</MathText>
                  </p>
                )}
                <p className="font-semibold text-ink">
                  {t.right}: <MathText>{item.right}</MathText>
                </p>
                <p className="mt-2 whitespace-pre-line">
                  <MathText>{item.explanation}</MathText>
                </p>
              </div>
            </details>
          </li>
        ))}
      </ul>
    </>
  );
}
