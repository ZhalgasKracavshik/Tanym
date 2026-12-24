'use client';

/**
 * Первый вход: класс и интересы, потом первые события.
 *
 * Короткие экраны с крупным выбором читаются как знакомство, а длинная
 * анкета на входе как препятствие. Класс выбирается одним нажатием, дальше
 * мастер идёт сам. Рядом (на телефоне под вопросом и в нижней панели) живой
 * счёт: сколько открытых событий уже подходит. Человек видит, ради чего
 * отвечает, ещё до «Готово».
 *
 * Шаг живёт в адресе: «назад» в браузере и жест на iPhone ведут к прошлому
 * вопросу, а не прочь из мастера. Ответы лежат в sessionStorage: смена языка
 * и перезагрузка собирают страницу заново и без этого стирали бы выбор.
 *
 * Финал: не галочка с автоматическим уходом, а первые события, которые можно
 * сразу сохранить. Сам уводит только того, кто пришёл с ?next= (его прервали
 * посреди другого дела).
 *
 * Учебный модуль на пилоте выключен. С ним возвращаются шаги «код класса»,
 * «предметы», «цель» и мастер учителя: они описаны здесь же.
 */

import { useEffect, useMemo, useRef, useState, type CSSProperties, type ReactNode } from 'react';
import { AuthBar } from '@/components/AuthBar';
import { CityPanel, PanelText, PanelTitle } from '@/components/auth-ui';
import { EventMini } from '@/components/EventMini';
import { Icon, type IconName } from '@/components/Icon';
import { InterestPicker } from '@/components/InterestPicker';
import { PageLoader } from '@/components/Loaders';
import { homeHref } from '@/components/nav';
import { DoneScreen } from '@/components/onboarding/DoneScreen';
import { TEXT, type Step } from '@/components/onboarding/text';
import { useStore } from '@/components/StoreProvider';
import { Alert, Button, IconButton, Skeleton } from '@/components/ui';
import { ActionBar } from '@/components/ui/ActionBar';
import { CodeField } from '@/components/ui/CodeField';
import { revealFirstError, TextField } from '@/components/ui/fields';
import { RollingNumber } from '@/components/ui/RollingNumber';
import { SUBJECTS } from '@/data';
import type { SchoolEvent } from '@/lib/events';
import { haptic } from '@/lib/haptics';
import type { Language } from '@/lib/i18n';
import { matchEvents } from '@/lib/matching';
import { useRouter, useSearchParams } from '@/lib/navigation';
import { startNav } from '@/lib/navPending';
import { LEARNING_ENABLED } from '@/lib/pilot';
import { safeNextPath } from '@/lib/security/redirect';
import { createClient } from '@/lib/supabase/client';
import { usePublishedEvents } from '@/lib/supabase/events';
import { useSchoolAuth, type SchoolProfile } from '@/lib/supabase/useSchoolAuth';
import { CUSTOM_GOAL_MAX, GRADES, LEARNING_GOALS, type Grade, type LearningGoal, type SubjectId } from '@/lib/types';

/** Без этих ответов подборка не считается, поэтому пропустить их нельзя. */
const REQUIRED: Step[] = ['grade', 'subjects', 'teachsubjects'];

/** Имя класса по умолчанию в базе: не подставляем, иначе его подтвердят не глядя. */
const DEFAULT_CLASS = 'Мой класс';

interface Answers {
  classCode: string;
  className: string;
  grade: Grade | null;
  subjectIds: SubjectId[];
  interests: string[];
  goal: LearningGoal | null;
  goalCustom: string;
}

const DRAFT_KEY = 'onboarding-answers';

function readDraft(userId: string | undefined): Partial<Answers> {
  try {
    const saved = JSON.parse(window.sessionStorage.getItem(DRAFT_KEY) ?? 'null');
    return userId && saved?.userId === userId ? saved.answers : {};
  } catch {
    return {};
  }
}

/** answers = null: мастер пройден, черновик больше не нужен. */
function writeDraft(userId: string | undefined, answers: Answers | null) {
  try {
    if (answers && userId) window.sessionStorage.setItem(DRAFT_KEY, JSON.stringify({ userId, answers }));
    else window.sessionStorage.removeItem(DRAFT_KEY);
  } catch {
    // Хранилище закрыто (приватный режим): мастер работает и без черновика.
  }
}

/** Заполненное не переспрашиваем: подставляем профиль, а поверх него начатые ответы. */
function startAnswers(profile: SchoolProfile | null, className: string | undefined): Answers {
  return {
    classCode: '',
    className: className && className !== DEFAULT_CLASS ? className : '',
    grade: (profile?.grade as Grade | null) ?? null,
    subjectIds: (profile?.subject_ids ?? []) as SubjectId[],
    interests: profile?.interests ?? [],
    goal: (profile?.goal as LearningGoal | null) ?? null,
    goalCustom: profile?.goal_custom ?? '',
    ...readDraft(profile?.id),
  };
}

/** Тот же адрес с другим шагом: ?next= остаётся на месте. */
function stepUrl(step: Step | null) {
  const url = new URL(window.location.href);
  if (step) url.searchParams.set('step', step);
  else url.searchParams.delete('step');
  return url.pathname + url.search;
}

export default function OnboardingPage() {
  const router = useRouter();
  const params = useSearchParams();
  const { profile, schoolClass, isSignedIn, loading, refresh, signOut } = useSchoolAuth();
  const { state, updateProfile } = useStore();
  const lang = state.language;
  const t = TEXT[lang];
  const events = usePublishedEvents();

  const [answers, setAnswers] = useState(() => startAnswers(profile, schoolClass?.name));
  const set = (change: Partial<Answers>) => setAnswers((current) => ({ ...current, ...change }));
  const { grade, interests, subjectIds, goal, goalCustom, classCode, className } = answers;
  const [saving, setSaving] = useState(false);
  /** 'leaving': пришёл с ?next=, сейчас вернём обратно. */
  const [done, setDone] = useState<'here' | 'leaving' | null>(null);
  const [error, setError] = useState<string | null>(null);

  const userId = profile?.id;
  useEffect(() => {
    if (!done) writeDraft(userId, answers);
  }, [answers, done, userId]);

  const isTeacher = profile?.role === 'teacher';
  /*
    Что спрашивать, решается один раз при открытии: иначе успешный код класса
    убрал бы текущий шаг из списка прямо под ногами. На пилоте предметы и
    цель ни на что не влияют, остаются класс и интересы.
  */
  const [needsClassCode] = useState(() => profile?.role === 'student' && !profile.class_id);
  const steps = useMemo<Step[]>(() => {
    if (isTeacher) return ['classname', 'teachsubjects'];
    if (!LEARNING_ENABLED) return ['grade', 'interests'];
    return needsClassCode ? ['classcode', 'grade', 'subjects', 'goal'] : ['grade', 'subjects', 'goal'];
  }, [isTeacher, needsClassCode]);

  /** Профиль уже был готов до открытия мастера: спрашивать нечего. */
  const [complete] = useState(() => {
    if (LEARNING_ENABLED) return profile?.role === 'teacher' && Boolean(profile.subject_ids?.length);
    return profile?.role === 'teacher' || (profile?.role === 'student' && profile.grade !== null);
  });
  const stranger = Boolean(profile && profile.role !== 'student' && profile.role !== 'teacher');

  useEffect(() => {
    if (loading || done) return;
    if (!isSignedIn) router.replace('/login');
    else if (complete || stranger) router.replace(homeHref(profile?.role));
  }, [loading, isSignedIn, done, complete, stranger, profile?.role, router]);

  const answered = (step: Step) => {
    if (step === 'grade') return grade !== null;
    if (step === 'interests') return interests.length > 0;
    if (step === 'subjects' || step === 'teachsubjects') return subjectIds.length > 0;
    if (step === 'classcode') return classCode.length > 0;
    if (step === 'classname') return className.trim().length > 0;
    // Выбрать «Свою цель» и не написать её — то же самое, что не выбрать ничего.
    return goal === 'custom' ? goalCustom.trim().length > 0 : goal !== null;
  };

  // Адрес просит шаг, но дальше неотвеченного обязательного вопроса не пускаем.
  const gap = steps.findIndex((item) => REQUIRED.includes(item) && !answered(item));
  const asked = Math.max(0, steps.indexOf(params.get('step') as Step));
  const index = gap < 0 ? asked : Math.min(asked, gap);
  const step = steps[index];
  const last = index === steps.length - 1;

  // С какой стороны въезжает новый вопрос.
  const [shown, setShown] = useState({ index, from: 0 });
  if (shown.index !== index) setShown({ index, from: index > shown.index ? 32 : -32 });

  const matched = useMemo(() => (events ? matchEvents(events, grade, interests) : null), [events, grade, interests]);

  // Новый вопрос читается с начала: и глазами, и программой чтения с экрана.
  const heading = useRef<HTMLHeadingElement>(null);
  const column = useRef<HTMLDivElement>(null);
  const started = useRef(false);
  useEffect(() => {
    if (!started.current) {
      started.current = true;
      return;
    }
    window.scrollTo({ top: 0, behavior: 'instant' });
    column.current?.scrollTo({ top: 0, behavior: 'instant' });
    heading.current?.focus({ preventScroll: true });
  }, [index, done]);

  const timer = useRef<number | undefined>(undefined);
  useEffect(() => () => window.clearTimeout(timer.current), []);

  function open(next: number) {
    setError(null);
    window.history.pushState({ wizard: true }, '', stepUrl(steps[next]));
  }

  function back() {
    setError(null);
    // Шаг открыт кнопкой «Далее»: возвращаемся по истории, а не копим её.
    if ((window.history.state as { wizard?: boolean } | null)?.wizard) window.history.back();
    else window.history.replaceState(null, '', stepUrl(steps[index - 1]));
  }

  /** Класс один, поэтому нажатие и есть ответ: плитка отметилась, и дальше. */
  function pickGrade(next: Grade) {
    haptic();
    set({ grade: next });
    window.clearTimeout(timer.current);
    timer.current = window.setTimeout(() => open(index + 1), 380);
  }

  async function save(patch: Record<string, unknown>): Promise<string | null> {
    try {
      const res = await fetch('/api/profile', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(patch),
      });
      if (res.ok) return null;
      const data = await res.json().catch(() => null);
      return data?.error === 'not_authenticated' ? t.errSession : t.errSave;
    } catch {
      return t.errSave;
    }
  }

  /** false: не сохранилось, остаёмся на шаге. */
  async function persist(): Promise<boolean> {
    const patch: Record<string, unknown> = {};
    if (subjectIds.length) patch.subjectIds = subjectIds;
    if (!isTeacher) {
      if (grade !== null) patch.grade = grade;
      if (interests.length || profile?.interests?.length) patch.interests = interests;
      if (goal !== null) patch.goal = goal;
      if (goal === 'custom') patch.goalCustom = goalCustom.trim();
      // Локальная копия: на ней держится движок персонализации.
      updateProfile({
        ...(grade !== null && { grade }),
        ...(subjectIds.length > 0 && { subjectIds }),
        ...(goal !== null && { goal }),
        ...(goal === 'custom' && { goalCustom: goalCustom.trim() }),
      });
    }
    const failed = Object.keys(patch).length ? await save(patch) : null;
    if (failed) {
      setError(isTeacher ? t.errSubjects : failed);
      return false;
    }
    /*
      Имя класса меняется функцией в базе: у classes нет политики на UPDATE.
      Не вышло — говорим об этом, но не держим человека взаперти из-за
      подписи: её можно поменять в профиле.
    */
    if (isTeacher && className.trim()) {
      const { error: failure } = await createClient().rpc('rename_own_class', { p_name: className.trim() });
      if (failure) setError(t.errRename);
    }
    // Тихо: иначе мастер моргнёт загрузкой поверх заполненного шага.
    await refresh(true);
    return true;
  }

  async function finish() {
    setError(null);
    setSaving(true);
    const ok = await persist();
    setSaving(false);
    if (!ok) return;
    writeDraft(userId, null);
    const returnTo = safeNextPath(params.get('next'), '');
    setDone(returnTo ? 'leaving' : 'here');
    if (!returnTo) {
      window.history.replaceState(null, '', stepUrl(null));
      return;
    }
    timer.current = window.setTimeout(() => {
      startNav(returnTo);
      router.replace(returnTo);
      router.refresh();
    }, 1000);
  }

  /** Код класса проверяется при уходе с шага, иначе «Далее» молча ничего бы с ним не сделало. */
  async function joinClass(code: string): Promise<boolean> {
    if (!code) return true;
    setSaving(true);
    const { error: failure } = await createClient().rpc('join_class_by_code', { p_code: code });
    if (!failure) await refresh(true);
    setSaving(false);
    if (!failure) return true;
    setError(/class_not_found/.test(failure.message) ? t.errNoClass : t.errJoin);
    revealFirstError();
    return false;
  }

  async function next(code = classCode) {
    if (saving || done) return;
    setError(null);
    if (step === 'classcode' && !(await joinClass(code))) return;
    if (last) await finish();
    else open(index + 1);
  }

  if (loading || !isSignedIn || ((complete || stranger) && !done)) {
    return (
      <div className="grid min-h-dvh place-items-center">
        <PageLoader />
      </div>
    );
  }

  const ready = answered(step);
  // Класс ведёт дальше сам. «Далее» на нём нужна, только если вернулись и менять нечего.
  const showNext = step !== 'grade' || shown.from < 0 || profile?.grade != null;
  const count = matched?.length ?? 0;

  return (
    <div className="flex min-h-dvh w-full bg-bg lg:h-dvh">
      <div ref={column} className="flex min-w-0 flex-1 flex-col lg:overflow-y-auto">
        <AuthBar>
          <IconButton icon="logout" label={t.signOut} onClick={() => void signOut()} />
        </AuthBar>

        {done ? (
          <DoneScreen
            heading={heading}
            leaving={done === 'leaving'}
            events={events ?? []}
            matched={matched ?? []}
            teacher={isTeacher ? { code: schoolClass?.code ?? null, className: className.trim() || schoolClass?.name || '', error } : null}
          />
        ) : (
          <form
            noValidate
            onSubmit={(event) => {
              event.preventDefault();
              if (ready) void next();
            }}
            className="mx-auto flex w-full max-w-[600px] flex-1 flex-col px-4 pb-32 pt-5 sm:px-8 lg:justify-center lg:pb-10"
          >
            <Progress index={index} total={steps.length} label={t.stepOf(index + 1, steps.length)} />

            <div key={step} className="aj-slide mt-7 sm:mt-9" style={{ '--from': `${shown.from}px` } as CSSProperties}>
              <h1 ref={heading} tabIndex={-1} className="text-balance text-[36px] leading-[1.05] text-ink outline-none sm:text-[44px]">
                {t.steps[step].title}
              </h1>
              <p className="mt-2.5 max-w-[52ch] text-pretty text-[16px] leading-relaxed text-ink-2">{t.steps[step].hint}</p>

              <div className="mt-6">
                {step === 'grade' && (
                  <div role="group" aria-label={t.steps.grade.title} className="grid grid-cols-3 gap-2 sm:gap-2.5">
                    {GRADES.map((item, order) => (
                      <GradeTile key={item} grade={item} order={order} active={grade === item} word={t.grade} name={t.gradeName(item)} onPick={() => pickGrade(item)} />
                    ))}
                  </div>
                )}

                {step === 'interests' && <InterestPicker value={interests} onChange={(value) => set({ interests: value })} lang={lang} onSurface={false} />}

                {step === 'classcode' && (
                  <CodeField
                    plain
                    length={6}
                    group={3}
                    autoFocus
                    label={t.steps.classcode.title}
                    value={classCode}
                    error={error}
                    readOnly={saving}
                    onChange={(code) => {
                      set({ classCode: code });
                      setError(null);
                    }}
                    onComplete={(code) => void next(code)}
                  />
                )}

                {step === 'classname' && (
                  <>
                    <TextField
                      plain
                      label={t.className}
                      value={className}
                      onChange={(value) => set({ className: value })}
                      maxLength={60}
                      autoFocus
                      placeholder={t.classNamePh}
                    />
                    {schoolClass && (
                      <p className="mt-4 flex items-center justify-between gap-3 rounded-[18px] bg-surface px-4 py-3.5 text-[15px] text-ink-2">
                        {t.studentCode}
                        <span className="text-[20px] font-extrabold tracking-[0.16em] text-ink">{schoolClass.code}</span>
                      </p>
                    )}
                  </>
                )}

                {(step === 'subjects' || step === 'teachsubjects') && (
                  <div className="grid gap-2 sm:grid-cols-2">
                    {SUBJECTS.map((subject) => (
                      <OptionTile
                        key={subject.id}
                        icon={subject.icon}
                        title={subject.title}
                        text={t.topics(subject.topics.length)}
                        active={subjectIds.includes(subject.id)}
                        onClick={() =>
                          set({ subjectIds: subjectIds.includes(subject.id) ? subjectIds.filter((id) => id !== subject.id) : [...subjectIds, subject.id] })
                        }
                      />
                    ))}
                  </div>
                )}

                {step === 'goal' && (
                  <>
                    <div className="grid gap-2 sm:grid-cols-2">
                      {LEARNING_GOALS.map((item) => (
                        <OptionTile
                          key={item.id}
                          icon={item.icon}
                          title={item.title}
                          text={item.description}
                          active={goal === item.id}
                          onClick={() => set({ goal: item.id })}
                        />
                      ))}
                    </div>
                    {goal === 'custom' && (
                      <TextField
                        plain
                        autoFocus
                        className="aj-rise mt-5"
                        label={t.ownGoal}
                        value={goalCustom}
                        maxLength={CUSTOM_GOAL_MAX}
                        placeholder={t.ownGoalPh}
                        onChange={(value) => set({ goalCustom: value })}
                      />
                    )}
                  </>
                )}
              </div>
            </div>

            {error && step !== 'classcode' && (
              <div className="aj-rise mt-5">
                <Alert tone="danger">{error}</Alert>
              </div>
            )}

            {showNext && (
              <ActionBar wide="row">
                {index > 0 && <IconButton icon="arrow-left" label={t.back} tone="soft" size={48} tip={false} onClick={back} className="lg:!bg-surface" />}
                {!isTeacher && matched && (
                  <p aria-live="polite" className="min-w-0 flex-1 pl-1 text-[13px] leading-tight text-ink-2 lg:hidden">
                    <span className="block text-[19px] font-extrabold leading-none text-ink">
                      <RollingNumber value={count} className="!proportional-nums" />
                    </span>
                    <span className="mt-1 block">{t.fits(count)}</span>
                  </p>
                )}
                {/* Одна кнопка, а не «Готово» и «Пропустить» рядом: ничего не выбрано, значит пропуск. */}
                <Button
                  type={ready ? 'submit' : 'button'}
                  size="lg"
                  variant={ready ? 'primary' : 'secondary'}
                  loading={saving}
                  disabled={!ready && REQUIRED.includes(step)}
                  onClick={ready ? undefined : () => void next('')}
                  className="min-w-[116px] shrink-0 sm:min-w-[140px] lg:min-w-[180px]"
                >
                  {!ready && !REQUIRED.includes(step) ? t.later : last ? t.finish : t.next}
                </Button>
              </ActionBar>
            )}

            {!isTeacher && (
              <div className="mt-9 lg:hidden">
                <Matches matched={matched} lang={lang} />
              </div>
            )}
          </form>
        )}
      </div>

      <CityPanel>
        {done || isTeacher ? (
          <div key="city">
            <PanelTitle>{t.cityTitle}</PanelTitle>
            <PanelText>{t.cityText}</PanelText>
          </div>
        ) : (
          <Matches matched={matched} lang={lang} glass />
        )}
      </CityPanel>
    </div>
  );
}

function Progress({ index, total, label }: { index: number; total: number; label: string }) {
  return (
    <div className="flex items-center gap-3">
      <div aria-hidden className="flex flex-1 gap-1.5">
        {Array.from({ length: total }, (_, order) => (
          <span key={order} className="h-1.5 flex-1 overflow-hidden rounded-full bg-surface-2">
            <span className={`block h-full origin-left rounded-full bg-brand transition-[scale] duration-500 ease-(--ease-out-expo) ${order <= index ? 'scale-x-100' : 'scale-x-0'}`} />
          </span>
        ))}
      </div>
      <span className="text-sm font-semibold text-ink-3">{label}</span>
    </div>
  );
}

const TILE = 'relative outline-none focus-visible:ring-2 focus-visible:ring-brand focus-visible:ring-offset-2 focus-visible:ring-offset-bg';

function GradeTile({ grade, order, active, word, name, onPick }: { grade: number; order: number; active: boolean; word: string; name: string; onPick: () => void }) {
  return (
    <button
      type="button"
      aria-pressed={active}
      aria-label={name}
      onClick={onPick}
      style={{ '--i': order } as CSSProperties}
      className={`aj-pop flex h-[104px] flex-col items-center justify-center rounded-[24px] [--press:.93] sm:h-32 ${TILE} ${active ? 'bg-marker text-on-marker' : 'bg-surface text-ink hover:bg-brand-soft'}`}
    >
      <span className="font-display text-[40px] font-extrabold leading-none tracking-[-0.04em] sm:text-[48px]">{grade}</span>
      <span className={`mt-1.5 text-[13px] font-semibold ${active ? '' : 'text-ink-3'}`}>{word}</span>
      {active && <Icon name="check" size={18} strokeWidth={2.8} className="aj-draw absolute right-3.5 top-3.5" />}
    </button>
  );
}

function OptionTile({ icon, title, text, active, onClick }: { icon: IconName; title: string; text: string; active: boolean; onClick: () => void }) {
  return (
    <button
      type="button"
      aria-pressed={active}
      onClick={() => {
        haptic();
        onClick();
      }}
      className={`flex items-start gap-3.5 rounded-[18px] p-3.5 text-left [--press:.97] ${TILE} ${active ? 'bg-marker text-on-marker' : 'bg-surface text-ink hover:bg-brand-soft'}`}
    >
      <span className={`grid h-10 w-10 shrink-0 place-items-center rounded-[14px] ${active ? 'bg-white/15' : 'bg-surface-2'}`}>
        <Icon name={active ? 'check' : icon} size={20} strokeWidth={active ? 2.6 : undefined} className={active ? 'aj-draw' : ''} />
      </span>
      <span className="flex min-h-10 min-w-0 flex-col justify-center">
        <span className="text-[15px] font-bold leading-snug">{title}</span>
        <span className={`mt-0.5 text-[13px] leading-snug ${active ? '' : 'text-ink-3'}`}>{text}</span>
      </span>
    </button>
  );
}

/** Живая подборка: сколько событий подходит прямо сейчас и три ближайших срока. */
function Matches({ matched, lang, glass = false }: { matched: SchoolEvent[] | null; lang: Language; /** Поверх города, на широком экране. */ glass?: boolean }) {
  const t = TEXT[lang];
  const count = matched?.length ?? 0;
  const title = (text: ReactNode) =>
    glass ? <PanelTitle>{text}</PanelTitle> : <p className="text-[21px] font-extrabold leading-tight tracking-[-0.02em] text-ink">{text}</p>;

  if (!matched) {
    return (
      <div className="space-y-2">
        <Skeleton className={`h-10 w-3/4 !rounded-full ${glass ? 'opacity-60' : ''}`} />
        {[0, 1, 2].map((row) => (
          <Skeleton key={row} className={`h-[72px] w-full !rounded-[18px] ${glass ? 'opacity-60' : ''}`} />
        ))}
      </div>
    );
  }
  return (
    <section aria-label={`${count} ${t.open(count)}`}>
      {count > 0
        ? title(
            <>
              <RollingNumber value={count} className="!proportional-nums" /> {t.open(count)}
            </>,
          )
        : title(t.none)}
      <ul className={glass ? 'mt-7 space-y-2' : 'mt-4 space-y-2'}>
        {matched.slice(0, 3).map((event, order) => (
          <li key={event.id} className={`aj-rise ${glass ? 'rounded-[18px] bg-glass pr-2 backdrop-blur-md' : ''}`} style={{ '--i': order } as CSSProperties}>
            <EventMini event={event} lang={lang} link={false} flat={glass} />
          </li>
        ))}
      </ul>
    </section>
  );
}
