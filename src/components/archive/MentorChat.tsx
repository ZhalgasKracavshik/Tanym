'use client';

/**
 * Разговор с наставником об одном задании.
 *
 * Экран устроен как переписка, а не как поле «введите ответ»: ученик пишет
 * ход мысли, и наставник отвечает именно на мысль. Поле ввода на телефоне
 * лежит у нижнего края, как в мессенджере, и не блокируется, пока
 * наставник печатает: клавиатура остаётся на месте.
 *
 * Решена ли задача, определяет сервер (/api/ai/socratic), а не модель и
 * не этот экран.
 */

import { useEffect, useRef, useState, type KeyboardEvent, type ReactNode } from 'react';
import { archiveTaskKind } from '@/lib/archive';
import { haptic } from '@/lib/haptics';
import type { Dict } from '@/lib/i18n';
import { usePathname } from '@/lib/navigation';
import type { ChatMessage } from '@/lib/types';
import { AiAnswer, AiTextScaleControl, useAiTextScale } from '../AiAnswer';
import { AiBadge } from '../AiBadge';
import { Icon, type IconName } from '../Icon';
import { MathText } from '../MathText';
import { useStore } from '../StoreProvider';
import { Button, ButtonLink } from '../ui';
import { confirmAction } from '../ui/Confirm';
import type { Dialogue, Failure } from './dialogue';
import type { ViewTask } from './MaterialView';

const TEXT: Dict<{
  mentor: string;
  mentorHint: string;
  openingChoice: string;
  openingOpen: string;
  you: string;
  placeholder: string;
  send: string;
  hint: string;
  hintMessage: string;
  scratch: string;
  reveal: string;
  revealTitle: string;
  revealText: string;
  revealYes: string;
  revealNo: string;
  solution: string;
  chooseOne: string;
  chooseMany: string;
  answer: string;
  typing: string;
  retry: string;
  login: string;
  network: string;
  soon: (seconds: number) => string;
  tomorrow: string;
  session: string;
}> = {
  ru: {
    mentor: 'Наставник',
    mentorHint: 'Задаёт вопросы, а ответ находишь ты',
    openingChoice: 'Выбери ответ. Если сомневаешься, спроси меня, разберёмся вместе.',
    openingOpen: 'С чего начнёшь? Напиши первую мысль, даже если она кажется неверной.',
    you: 'Ты',
    placeholder: 'Твоя мысль или ответ',
    send: 'Отправить',
    hint: 'Подсказка',
    hintMessage: 'Дай подсказку: я не знаю, что делать дальше.',
    scratch: 'Черновик',
    reveal: 'Показать разбор',
    revealTitle: 'Открыть разбор?',
    revealText: 'В нём решение и ответ целиком. Если задача почти поддалась, попробуй ещё пару шагов.',
    revealYes: 'Открыть разбор',
    revealNo: 'Ещё подумаю',
    solution: 'Разбор',
    chooseOne: 'Выбери один ответ',
    chooseMany: 'Выбери все верные ответы',
    answer: 'Ответить',
    typing: 'Наставник печатает',
    retry: 'Повторить',
    login: 'Войти',
    network: 'Сообщение не дошло до наставника. Проверь интернет и повтори.',
    soon: (seconds) => `Слишком много сообщений подряд. Повтори через ${seconds < 60 ? `${seconds} с` : `${Math.ceil(seconds / 60)} мин`}.`,
    tomorrow: 'На сегодня вопросы к наставнику закончились, завтра он ответит снова. Разбор открывается и без него.',
    session: 'Вход устарел. Войди снова, переписка останется на месте.',
  },
  kk: {
    mentor: 'Тәлімгер',
    mentorHint: 'Ол сұрақ қояды, жауабын өзің табасың',
    openingChoice: 'Жауапты таңда. Күмәндансаң, менен сұра, бірге талдаймыз.',
    openingOpen: 'Неден бастайсың? Сенімді болмасаң да, алғашқы ойыңды жаз.',
    you: 'Сен',
    placeholder: 'Ойың немесе жауабың',
    send: 'Жіберу',
    hint: 'Кеңес',
    hintMessage: 'Кеңес берші: әрі қарай не істерімді білмеймін.',
    scratch: 'Жобалама',
    reveal: 'Шешімін көрсету',
    revealTitle: 'Шешімін ашу керек пе?',
    revealText: 'Онда шешімі мен жауабы толық жазылған. Есеп шығып қалса, тағы бірер қадам жасап көр.',
    revealYes: 'Шешімін ашу',
    revealNo: 'Тағы ойланамын',
    solution: 'Шешімі',
    chooseOne: 'Бір жауапты таңда',
    chooseMany: 'Дұрыс жауаптың бәрін таңда',
    answer: 'Жауап беру',
    typing: 'Тәлімгер жазып жатыр',
    retry: 'Қайталау',
    login: 'Кіру',
    network: 'Хабарлама тәлімгерге жетпеді. Интернетті тексеріп, қайтала.',
    soon: (seconds) => `Хабарлама тым жиі жіберілді. ${seconds < 60 ? `${seconds} секундтан` : `${Math.ceil(seconds / 60)} минуттан`} кейін қайтала.`,
    tomorrow: 'Бүгінге тәлімгерге қоятын сұрақтар бітті, ертең ол қайта жауап береді. Шешімін онсыз да ашуға болады.',
    session: 'Кіру мерзімі өтті. Қайта кір, жазысқаның орнында қалады.',
  },
  en: {
    mentor: 'Mentor',
    mentorHint: 'Asks questions, and you find the answer',
    openingChoice: 'Pick an answer. If you are not sure, ask me and we will work it out together.',
    openingOpen: 'Where would you start? Write your first thought, even if you are not sure about it.',
    you: 'You',
    placeholder: 'Your thought or answer',
    send: 'Send',
    hint: 'Hint',
    hintMessage: 'Give me a hint: I do not know what to do next.',
    scratch: 'Scratchpad',
    reveal: 'Show the solution',
    revealTitle: 'Open the solution?',
    revealText: 'It has the full solution and the answer. If you are almost there, try a couple more steps first.',
    revealYes: 'Open the solution',
    revealNo: 'Let me think',
    solution: 'Solution',
    chooseOne: 'Choose one answer',
    chooseMany: 'Choose all correct answers',
    answer: 'Answer',
    typing: 'The mentor is typing',
    retry: 'Try again',
    login: 'Log in',
    network: 'The message did not reach the mentor. Check your internet and try again.',
    soon: (seconds) => `Too many messages in a row. Try again in ${seconds < 60 ? `${seconds} s` : `${Math.ceil(seconds / 60)} min`}.`,
    tomorrow: 'You have used up today’s questions, the mentor is back tomorrow. The solution opens without it.',
    session: 'Your session has expired. Log in again, the conversation will stay here.',
  },
};

/** Наставник задаёт вопросы: знак вопроса вместо робота или звёздочек. */
function MentorSign({ size }: { size: number }) {
  return (
    <span aria-hidden className="grid shrink-0 place-items-center rounded-[34%] bg-marker font-extrabold text-on-marker" style={{ width: size, height: size, fontSize: size * 0.58, lineHeight: 1 }}>
      ?
    </span>
  );
}

const BUBBLE = 'w-fit max-w-[92%] scroll-mb-[calc(4.5rem+var(--keyboard,0px))] rounded-[24px] px-4 py-3 sm:px-5 sm:py-3.5';

function Bubble({ message, badge, scale }: { message: ChatMessage; badge: boolean; scale: ReturnType<typeof useAiTextScale>[0] }) {
  const { state } = useStore();
  const t = TEXT[state.language];
  if (message.role === 'user') {
    return (
      <div data-own className={`aj-bubble ml-auto rounded-br-[8px] bg-marker text-[16px] leading-relaxed text-on-marker ${BUBBLE} !max-w-[84%]`}>
        <span className="sr-only">{t.you}: </span>
        <p className="whitespace-pre-line [overflow-wrap:anywhere]">
          <MathText>{message.content}</MathText>
        </p>
      </div>
    );
  }
  return (
    <div className={`aj-bubble rounded-bl-[8px] bg-surface ${BUBBLE}`}>
      <AiAnswer text={message.content} scale={scale} />
      {badge && <AiBadge live={message.live ?? false} className="mt-2.5" />}
    </div>
  );
}

/** Кто отвечает, ИИ или программа, пишем один раз: под первым ответом и там, где это сменилось. */
function firstOfItsKind(messages: ChatMessage[], index: number): boolean {
  const before = messages.slice(0, index).findLast((message) => message.role === 'assistant');
  return !before || Boolean(before.live) !== Boolean(messages[index].live);
}

function FailureNote({ failure, onRetry }: { failure: Failure; onRetry: () => void }) {
  const { state } = useStore();
  const t = TEXT[state.language];
  const pathname = usePathname();
  const daily = failure.reason === 'limit' && failure.wait > 3600;
  const text = failure.reason === 'session' ? t.session : failure.reason === 'network' ? t.network : daily ? t.tomorrow : t.soon(failure.wait);
  return (
    <div role="alert" className="aj-rise ml-auto flex max-w-[92%] scroll-mb-[calc(4.5rem+var(--keyboard,0px))] flex-wrap items-center justify-end gap-x-3 gap-y-2 text-right">
      <p className="min-w-0 flex-1 basis-52 text-[15px] font-semibold leading-snug text-hot">{text}</p>
      {failure.reason === 'session' ? (
        <ButtonLink href={`/login?next=${encodeURIComponent(pathname)}`} variant="secondary">
          {t.login}
        </ButtonLink>
      ) : (
        !daily && (
          <Button variant="secondary" onClick={onRetry} className="!bg-surface">
            <Icon name="refresh" size={17} />
            {t.retry}
          </Button>
        )
      )}
    </div>
  );
}

/** Задание с вариантами решается выбором: печатать текст варианта незачем. */
function Options({ task, disabled, onAnswer }: { task: ViewTask; disabled: boolean; onAnswer: (text: string) => void }) {
  const { state } = useStore();
  const t = TEXT[state.language];
  const single = archiveTaskKind(task) === 'single';
  const [chosen, setChosen] = useState<number[]>([]);
  const toggle = (index: number) => {
    haptic();
    setChosen((current) => (single ? [index] : current.includes(index) ? current.filter((item) => item !== index) : [...current, index].sort((a, b) => a - b)));
  };
  return (
    <fieldset className="aj-rise rounded-[28px] bg-surface p-4 sm:p-5">
      <legend className="float-left mb-2 w-full px-1 text-[15px] font-bold text-ink">{single ? t.chooseOne : t.chooseMany}</legend>
      <div className="clear-both grid gap-1.5">
        {(task.options ?? []).map((option, index) => (
          <label
            key={index}
            data-press
            className={`flex min-h-12 cursor-pointer items-center gap-3 rounded-[16px] px-3.5 py-2.5 text-[16px] leading-snug [--press:.985] ${
              chosen.includes(index) ? 'bg-brand-soft text-brand-ink' : 'bg-surface-2 text-ink hover:bg-line'
            }`}
          >
            <input type={single ? 'radio' : 'checkbox'} name={`option-${task.key}`} checked={chosen.includes(index)} onChange={() => toggle(index)} className="aj-check" />
            <span className="min-w-0 [overflow-wrap:anywhere]">
              <MathText>{option}</MathText>
            </span>
          </label>
        ))}
      </div>
      <Button size="lg" className="mt-3.5 w-full sm:w-auto" disabled={chosen.length === 0 || disabled} onClick={() => onAnswer(chosen.map((index) => task.options?.[index] ?? '').join(', '))}>
        {t.answer}
      </Button>
    </fieldset>
  );
}

function ToolChip({ icon, pressed, onClick, children }: { icon: IconName; pressed?: boolean; onClick: () => void; children: ReactNode }) {
  return (
    <button
      type="button"
      aria-pressed={pressed}
      onClick={onClick}
      className={`inline-flex h-11 shrink-0 items-center gap-2 whitespace-nowrap rounded-full px-4 text-[14.5px] font-bold outline-none focus-visible:ring-2 focus-visible:ring-brand ${
        pressed ? 'bg-marker text-on-marker' : 'bg-surface text-ink-2 shadow-[var(--shadow-1)] hover:text-ink'
      }`}
    >
      <Icon name={icon} size={17} />
      {children}
    </button>
  );
}

export function MentorChat({
  task,
  dialogue,
  onSend,
  onRetry,
  onReveal,
  scratchOpen,
  onScratch,
  finale,
}: {
  task: ViewTask;
  dialogue: Dialogue;
  onSend: (text: string) => void;
  onRetry: () => void;
  onReveal: () => void;
  scratchOpen: boolean;
  onScratch: () => void;
  /** Карточка «Задача решена»: что дальше, знает страница материала. */
  finale: ReactNode;
}) {
  const { state } = useStore();
  const t = TEXT[state.language];
  const [scale, setScale] = useAiTextScale();
  const [draft, setDraft] = useState('');
  const inputRef = useRef<HTMLTextAreaElement>(null);
  const tailRef = useRef<HTMLDivElement>(null);
  const lastRef = useRef<HTMLDivElement>(null);
  const optionsRef = useRef<HTMLDivElement>(null);
  const solutionRef = useRef<HTMLElement>(null);
  const { messages, waiting, solved, revealed, failure } = dialogue;
  const choice = archiveTaskKind(task) !== 'open' && Boolean(task.options?.length);

  // Поле растёт вместе с текстом.
  useEffect(() => {
    const input = inputRef.current;
    if (!input) return;
    input.style.height = 'auto';
    input.style.height = `${input.scrollHeight}px`;
  }, [draft]);

  /*
    Лента едет к новому сообщению, но только к новому: при открытии
    страницы сверху должно стоять условие. Длинный ответ показывается с
    первой строки, а не с последней.
  */
  const count = useRef(messages.length);
  useEffect(() => {
    const added = messages.length - count.current;
    count.current = messages.length;
    // Решённую задачу показывает страница материала: там карточка с итогом.
    if (added !== 1 || solved) return;
    const own = messages[messages.length - 1].role === 'user';
    // У задания с вариантами после ответа снова нужны варианты.
    const node = own ? tailRef.current : (optionsRef.current ?? lastRef.current);
    const tall = !own && (node?.offsetHeight ?? 0) > window.innerHeight * 0.5;
    node?.scrollIntoView({ behavior: 'smooth', block: tall ? 'start' : 'end' });
  }, [messages, solved]);

  // Разбор открыли только что: показываем его, а не то место, где стояла кнопка.
  const wasRevealed = useRef(revealed);
  useEffect(() => {
    if (revealed && !wasRevealed.current) solutionRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    wasRevealed.current = revealed;
  }, [revealed]);

  function submit() {
    if (!draft.trim() || waiting) return;
    haptic();
    onSend(draft);
    setDraft('');
  }

  function onKeyDown(event: KeyboardEvent<HTMLTextAreaElement>) {
    // isComposing: Enter подтверждает слово в раскладках с подбором, а не отправляет.
    if (event.key !== 'Enter' || event.shiftKey || event.nativeEvent.isComposing) return;
    event.preventDefault();
    submit();
  }

  async function reveal() {
    if (revealed) {
      solutionRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
      return;
    }
    if (await confirmAction({ title: t.revealTitle, text: t.revealText, confirm: t.revealYes, cancel: t.revealNo, tone: 'primary', icon: 'book' })) onReveal();
  }

  return (
    <section aria-label={t.mentor} className={`flex min-w-0 flex-col lg:min-h-[calc(100dvh-190px)] lg:pb-0 ${solved ? 'pb-24' : 'pb-36'}`}>
      <header className="flex items-center gap-3">
        <MentorSign size={44} />
        <div className="min-w-0 flex-1">
          <h2 className="text-[19px] font-extrabold leading-tight tracking-[-0.02em] text-ink">{t.mentor}</h2>
          <p className="text-balance text-[14px] leading-snug text-ink-3">{t.mentorHint}</p>
        </div>
        <AiTextScaleControl scale={scale} onChange={setScale} className="-mr-2" />
      </header>

      <div role="log" aria-live="polite" className="mt-4 flex flex-col gap-2.5">
        {/* Первый вопрос заготовлен заранее: он не ждёт модель и задаёт тон разговору. */}
        <div className={`rounded-bl-[8px] bg-surface ${BUBBLE}`}>
          <AiAnswer text={task.opening || (choice ? t.openingChoice : t.openingOpen)} scale={scale} />
        </div>

        {messages.map((message, index) => (
          <div key={`${message.at}-${index}`} ref={index === messages.length - 1 ? lastRef : undefined} className="scroll-mb-[calc(4.5rem+var(--keyboard,0px))]">
            <Bubble message={message} badge={firstOfItsKind(messages, index)} scale={scale} />
          </div>
        ))}

        {waiting && (
          <div className={`aj-bubble rounded-bl-[8px] bg-surface !py-[18px] ${BUBBLE}`}>
            <span className="aj-typing" aria-hidden>
              <span />
              <span />
              <span />
            </span>
            <span className="sr-only">{t.typing}</span>
          </div>
        )}
        {failure && <FailureNote failure={failure} onRetry={onRetry} />}
        <div ref={tailRef} className="scroll-mb-[calc(4.5rem+var(--keyboard,0px))]" />
      </div>

      {choice && !solved && (
        <div ref={optionsRef} className="mt-3 scroll-mb-[calc(4.5rem+var(--keyboard,0px))]">
          <Options key={`${task.key}-${messages.length === 0}`} task={task} disabled={waiting} onAnswer={onSend} />
        </div>
      )}

      {solved && finale}

      {revealed && (
        <section ref={solutionRef} className="aj-rise mt-4 rounded-[28px] bg-surface p-5 sm:p-6">
          <h2 className="flex items-center gap-2.5 text-[19px] font-extrabold tracking-[-0.02em] text-ink">
            <Icon name="book" size={20} className="text-brand-ink" />
            {t.solution}
          </h2>
          <div className="mt-2.5">
            <AiAnswer text={task.explanation} scale={scale} />
          </div>
        </section>
      )}

      {!solved && (
        <div className="aj-composer aj-actionbar lg:mt-auto lg:pt-6">
          <div className="aj-composer-tools" data-hidden={draft.trim() !== ''}>
            <div>
              <div className="-mx-3 flex gap-2 overflow-x-auto px-3 pb-2.5 [scrollbar-width:none] lg:mx-0 lg:px-0 [&::-webkit-scrollbar]:hidden">
                <ToolChip icon="bulb" onClick={() => onSend(t.hintMessage)}>
                  {t.hint}
                </ToolChip>
                <ToolChip icon="pencil" pressed={scratchOpen} onClick={onScratch}>
                  {t.scratch}
                </ToolChip>
                <ToolChip icon="book" onClick={() => void reveal()}>
                  {t.reveal}
                </ToolChip>
              </div>
            </div>
          </div>
          <div className="flex items-end gap-2 rounded-[28px] bg-surface p-1.5 shadow-[var(--shadow-2)] focus-within:ring-2 focus-within:ring-brand">
            <textarea
              ref={inputRef}
              value={draft}
              rows={1}
              maxLength={4000}
              enterKeyHint="send"
              aria-label={t.placeholder}
              placeholder={t.placeholder}
              onChange={(event) => setDraft(event.target.value)}
              onKeyDown={onKeyDown}
              className="max-h-36 min-h-11 min-w-0 flex-1 resize-none bg-transparent px-4 py-2.5 text-[16px] leading-6 text-ink outline-none placeholder:text-ink-3"
            />
            <button
              type="button"
              aria-label={t.send}
              disabled={!draft.trim() || waiting}
              // Фокус остаётся в поле: клавиатура телефона не прячется после каждого сообщения.
              onPointerDown={(event) => event.preventDefault()}
              onClick={submit}
              className="grid h-11 w-11 shrink-0 place-items-center rounded-full bg-marker text-on-marker outline-none [--press:.86] hover:bg-brand-strong focus-visible:ring-2 focus-visible:ring-brand focus-visible:ring-offset-2 focus-visible:ring-offset-surface disabled:bg-surface-2 disabled:text-ink-3"
            >
              <Icon name="send" size={20} />
            </button>
          </div>
        </div>
      )}
    </section>
  );
}
