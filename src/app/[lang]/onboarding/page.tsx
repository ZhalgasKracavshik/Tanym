'use client';

/**
 * Онбординг: код класса → класс → предметы → цель (или класс → интересы в пилоте).
 *
 * Собирает поля, без которых кабинет, план и диагностика не работают.
 * Это не выдуманный список: useEffectiveProfile возвращает null, пока у
 * ученика нет grade и subject_ids, и все эти страницы показывают «Профиль
 * ещё не создан». Раньше кнопка оттуда вела сюда, а здесь стоял только
 * спиннер с редиректом — круг замыкался, и заполнить профиль по подсказке
 * приложения было невозможно.
 *
 * Шаг с кодом класса появляется, только если класса ещё нет: код перестал
 * быть обязательным на регистрации, потому что упирал в тупик тех, у кого
 * его нет под рукой, — а без регистрации они не могут вообще ничего.
 *
 * Справа (на телефоне — под вопросами) живая подборка: сколько открытых
 * событий подходит под выбранный класс и интересы и какие сроки ближайшие.
 * Человек видит, ради чего отвечает, ещё до того, как нажал «Готово», —
 * анкета перестаёт быть анкетой.
 *
 * Финальный экран — не галочка с автоматическим уходом, а первые шаги:
 * ученику три ближайших события под него, учителю — код класса с кнопками
 * «скопировать» и «отправить». Автоматически уводим только того, кто
 * пришёл сюда с ?next= (его прервали посреди другого дела).
 *
 * Мастер, а не одна форма: короткие экраны с крупными кнопками выбора
 * читаются как знакомство, а длинная анкета на входе — как препятствие.
 */

import { isStaff } from '@/lib/roles';
import { safeNextPath } from '@/lib/security/redirect';
import { useEffect, useMemo, useRef, useState } from 'react';
import Link, { useRouter } from '@/lib/navigation';
import { useSchoolAuth } from '@/lib/supabase/useSchoolAuth';
import { createClient } from '@/lib/supabase/client';
import { usePublishedEvents } from '@/lib/supabase/events';
import { useStore } from '@/components/StoreProvider';
import { SUBJECTS } from '@/data';
import { CUSTOM_GOAL_MAX, GRADES, LEARNING_GOALS } from '@/lib/types';
import type { Grade, LearningGoal, SubjectId } from '@/lib/types';
import type { Dict } from '@/lib/i18n';
import { Icon } from '@/components/Icon';
import { Spinner } from '@/components/motion';
import { SuccessCheckMark } from '@/components/SuccessCheckMark';
import { OtpInput, type OtpStatus } from '@/components/ui/otp-input';
import { LEARNING_ENABLED } from '@/lib/pilot';
import { INTERESTS, interestTitle } from '@/lib/profileFields';
import {
  daysLeftUntil,
  eventStatus,
  formatEventDate,
  type SchoolEvent,
} from '@/lib/events';

type Step = 'classcode' | 'grade' | 'subjects' | 'goal' | 'interests' | 'classname' | 'teachsubjects';

/*
  Пропустить можно только те шаги, ответ на которые ученик может не знать
  прямо сейчас: код класса ему выдаёт учитель, а цель — вопрос, на который
  не у всех есть готовый ответ в первую минуту. Класс и предметы он про
  себя знает всегда, и без них персонализация не считается вовсе, поэтому
  там «Позже» не показываем.
*/
const SKIPPABLE: Step[] = ['classcode', 'goal', 'classname', 'interests'];

/*
  Интересы профиля шире предметов афиши. Связываем только те, у которых
  есть очевидная пара: «Программирование» — это олимпиады по информатике,
  «Языки» — и языковые, и по английскому. Интерес без пары (медиа,
  предпринимательство) просто не сужает подборку.
*/
const INTEREST_TO_EVENT_SUBJECTS: Record<string, string[]> = {
  programming: ['informatics'],
  math: ['math'],
  physics: ['physics'],
  chemistry: ['chemistry'],
  biology: ['biology'],
  robotics: ['robotics', 'informatics'],
  design: ['art'],
  languages: ['languages', 'english', 'literature'],
  history: ['kazakh-history'],
  economics: ['economics'],
  ecology: ['biology', 'geography'],
  music: ['art'],
  sport: ['sport'],
};

type StepText = { title: string; hint: string };

const T: Dict<{
  steps: Record<Step, StepText>;
  stepOf: (n: number, total: number) => string;
  back: string;
  next: string;
  finish: string;
  later: string;
  enterHint: string;
  gradeSuffix: string;
  topics: (n: number) => string;
  className: string;
  classNamePh: string;
  studentCode: string;
  ownGoal: string;
  ownGoalPh: string;
  ownGoalHint: (left: number) => string;
  picked: (n: number) => string;
  previewTitle: string;
  previewCount: (n: number) => string;
  previewNone: string;
  previewHint: string;
  daysLeft: (n: number) => string;
  today: string;
  doneTitle: string;
  doneStudent: string;
  doneTeacher: string;
  doneRedirect: string;
  toEvents: string;
  toCabinet: string;
  toTeacher: string;
  copy: string;
  copied: string;
  share: string;
  shareText: (name: string, code: string) => string;
  errNoClass: string;
  errJoin: string;
  errSubjects: string;
  errRename: string;
  errSession: string;
  errSave: string;
}> = {
  ru: {
    steps: {
      classname: { title: 'Как называется ваш класс?', hint: 'Ученики увидят это название, когда подключатся по коду. Например: 9А или «Физика, 11 класс».' },
      teachsubjects: { title: 'Какие предметы вы ведёте?', hint: 'Панель класса откроется сразу на них, а не на первом предмете из списка.' },
      classcode: { title: 'Код класса', hint: 'Шесть символов от классного руководителя: по ним учитель увидит ваш прогресс. Нет кода — введёте позже в профиле.' },
      grade: { title: 'В каком вы классе?', hint: 'Покажем олимпиады и конкурсы, куда можно подать заявку в вашем классе.' },
      interests: { title: 'Что вам интересно?', hint: 'Выберите пару тем, по ним подберём события. Поменять можно в профиле.' },
      subjects: { title: 'Какие предметы вам нужны?', hint: 'Можно выбрать несколько, план построится по каждому.' },
      goal: { title: 'Чего хотите добиться?', hint: 'Цель задаёт темп: подготовка к экзамену и повторение темы идут по-разному.' },
    },
    stepOf: (n, total) => `${n} из ${total}`,
    back: 'Назад', next: 'Далее', finish: 'Готово', later: 'Пропустить', enterHint: 'или Enter',
    gradeSuffix: 'класс',
    topics: (n) => `${n} тем`,
    className: 'Название класса', classNamePh: 'Например: 9А',
    studentCode: 'Код для учеников',
    ownGoal: 'К чему готовитесь?', ownGoalPh: 'Например: пересдать геометрию за 9 класс',
    ownGoalHint: (left) => `Наставник будет опираться на эту формулировку. Осталось ${left} символов.`,
    picked: (n) => (n ? `Выбрано: ${n}` : 'Можно выбрать несколько'),
    previewTitle: 'Ваша афиша',
    previewCount: (n) => `${n} ${n % 10 === 1 && n % 100 !== 11 ? 'событие' : n % 10 >= 2 && n % 10 <= 4 && (n % 100 < 10 || n % 100 >= 20) ? 'события' : 'событий'} открыто`,
    previewNone: 'Под такой выбор сейчас открытых событий нет. Новые появляются каждую неделю.',
    previewHint: 'Обновляется по вашим ответам',
    daysLeft: (n) => `${n} дн.`, today: 'сегодня',
    doneTitle: 'Профиль готов',
    doneStudent: 'Вот с чего можно начать. Сохраните событие, и мы напомним о сроке.',
    doneTeacher: 'Отправьте код ученикам: они введут его в профиле и появятся в вашем классе.',
    doneRedirect: 'Возвращаем вас туда, где вы были…',
    toEvents: 'Открыть афишу', toCabinet: 'В кабинет', toTeacher: 'К панели класса',
    copy: 'Скопировать', copied: 'Скопировано', share: 'Отправить в WhatsApp',
    shareText: (name, code) => `Подключайтесь к классу «${name}» в AltynJol: код ${code}`,
    errNoClass: 'Класс с таким кодом не найден. Проверьте код у учителя.',
    errJoin: 'Не удалось присоединиться к классу. Попробуйте ещё раз.',
    errSubjects: 'Не удалось сохранить предметы. Проверьте связь и попробуйте ещё раз.',
    errRename: 'Предметы сохранены, а название класса нет. Его можно задать позже в профиле.',
    errSession: 'Сессия истекла, войдите заново.',
    errSave: 'Не удалось сохранить. Проверьте связь и попробуйте ещё раз.',
  },
  kk: {
    steps: {
      classname: { title: 'Сыныбыңыз қалай аталады?', hint: 'Оқушылар кодпен қосылғанда осы атауды көреді. Мысалы: 9А немесе «Физика, 11 сынып».' },
      teachsubjects: { title: 'Қай пәндерді жүргізесіз?', hint: 'Сынып панелі тізімдегі бірінші пәнмен емес, осылармен ашылады.' },
      classcode: { title: 'Сынып коды', hint: 'Сынып жетекшісі берген алты таңба: сол арқылы мұғалім үлгеріміңізді көреді. Код жоқ болса, кейін профильде енгізесіз.' },
      grade: { title: 'Нешінші сыныпта оқисыз?', hint: 'Сыныбыңызға сай олимпиадалар мен байқауларды көрсетеміз.' },
      interests: { title: 'Сізге не қызық?', hint: 'Бірнеше тақырып таңдаңыз, солар бойынша іс-шара іріктейміз. Профильде өзгертуге болады.' },
      subjects: { title: 'Қай пәндер керек?', hint: 'Бірнешеуін таңдауға болады, жоспар әрқайсысы бойынша құрылады.' },
      goal: { title: 'Қандай мақсатыңыз бар?', hint: 'Мақсат қарқынды белгілейді: емтиханға дайындық пен тақырыпты қайталау әртүрлі жүреді.' },
    },
    stepOf: (n, total) => `${total} ішінен ${n}`,
    back: 'Артқа', next: 'Әрі қарай', finish: 'Дайын', later: 'Өткізіп жіберу', enterHint: 'немесе Enter',
    gradeSuffix: 'сынып',
    topics: (n) => `${n} тақырып`,
    className: 'Сынып атауы', classNamePh: 'Мысалы: 9А',
    studentCode: 'Оқушыларға арналған код',
    ownGoal: 'Неге дайындаласыз?', ownGoalPh: 'Мысалы: 9-сыныптың геометриясын қайта тапсыру',
    ownGoalHint: (left) => `Тәлімгер осы тұжырымға сүйенеді. ${left} таңба қалды.`,
    picked: (n) => (n ? `Таңдалды: ${n}` : 'Бірнешеуін таңдауға болады'),
    previewTitle: 'Сіздің афишаңыз',
    previewCount: (n) => `${n} іс-шара ашық`,
    previewNone: 'Мұндай таңдауға қазір ашық іс-шара жоқ. Жаңалары апта сайын қосылады.',
    previewHint: 'Жауаптарыңызға қарай жаңарады',
    daysLeft: (n) => `${n} күн`, today: 'бүгін',
    doneTitle: 'Профиль дайын',
    doneStudent: 'Осыдан бастауға болады. Іс-шараны сақтаңыз, мерзімін еске саламыз.',
    doneTeacher: 'Кодты оқушыларға жіберіңіз: олар профильде енгізіп, сыныбыңызға қосылады.',
    doneRedirect: 'Бұрынғы бетіңізге қайтарамыз…',
    toEvents: 'Афишаны ашу', toCabinet: 'Кабинетке', toTeacher: 'Сынып панеліне',
    copy: 'Көшіру', copied: 'Көшірілді', share: 'WhatsApp-қа жіберу',
    shareText: (name, code) => `AltynJol-дағы «${name}» сыныбына қосылыңыз: код ${code}`,
    errNoClass: 'Мұндай кодпен сынып табылмады. Кодты мұғалімнен тексеріңіз.',
    errJoin: 'Сыныпқа қосылу мүмкін болмады. Қайталап көріңіз.',
    errSubjects: 'Пәндерді сақтау мүмкін болмады. Байланысты тексеріп, қайталаңыз.',
    errRename: 'Пәндер сақталды, бірақ сынып атауы сақталмады. Оны кейін профильде қоюға болады.',
    errSession: 'Сессия аяқталды, қайта кіріңіз.',
    errSave: 'Сақтау мүмкін болмады. Байланысты тексеріп, қайталаңыз.',
  },
  en: {
    steps: {
      classname: { title: 'What is your class called?', hint: 'Students see this name when they join with the code. For example: 9A or “Physics, grade 11”.' },
      teachsubjects: { title: 'Which subjects do you teach?', hint: 'The class dashboard will open on these instead of the first subject in the list.' },
      classcode: { title: 'Class code', hint: 'Six characters from your form teacher, so they can see your progress. No code yet? Enter it later in your profile.' },
      grade: { title: 'Which grade are you in?', hint: 'We will show olympiads and contests you can apply to in your grade.' },
      interests: { title: 'What are you into?', hint: 'Pick a few topics and we will match events to them. You can change this in your profile.' },
      subjects: { title: 'Which subjects do you need?', hint: 'Pick several if you like, the plan covers each one.' },
      goal: { title: 'What do you want to achieve?', hint: 'Your goal sets the pace: exam prep and revising a topic work differently.' },
    },
    stepOf: (n, total) => `${n} of ${total}`,
    back: 'Back', next: 'Next', finish: 'Done', later: 'Skip', enterHint: 'or press Enter',
    gradeSuffix: 'grade',
    topics: (n) => `${n} topics`,
    className: 'Class name', classNamePh: 'For example: 9A',
    studentCode: 'Code for students',
    ownGoal: 'What are you preparing for?', ownGoalPh: 'For example: retake grade 9 geometry',
    ownGoalHint: (left) => `Your mentor will work from this wording. ${left} characters left.`,
    picked: (n) => (n ? `Selected: ${n}` : 'Pick as many as you like'),
    previewTitle: 'Your events',
    previewCount: (n) => `${n} open ${n === 1 ? 'event' : 'events'}`,
    previewNone: 'No open events match this right now. New ones arrive every week.',
    previewHint: 'Updates as you answer',
    daysLeft: (n) => `${n}d left`, today: 'today',
    doneTitle: 'Your profile is ready',
    doneStudent: 'Here is where to start. Save an event and we will remind you before the deadline.',
    doneTeacher: 'Send the code to your students: they enter it in their profile and join your class.',
    doneRedirect: 'Taking you back to where you were…',
    toEvents: 'Open events', toCabinet: 'Go to dashboard', toTeacher: 'Class dashboard',
    copy: 'Copy', copied: 'Copied', share: 'Send via WhatsApp',
    shareText: (name, code) => `Join the class “${name}” on AltynJol: code ${code}`,
    errNoClass: 'No class with this code. Check the code with your teacher.',
    errJoin: 'Could not join the class. Please try again.',
    errSubjects: 'Could not save subjects. Check your connection and try again.',
    errRename: 'Subjects are saved, the class name is not. You can set it later in your profile.',
    errSession: 'Your session expired, please sign in again.',
    errSave: 'Could not save. Check your connection and try again.',
  },
};

/** Открытые события под выбранный класс и интересы, ближайшие сроки первыми. */
function matchEvents(
  events: SchoolEvent[] | null,
  grade: Grade | null,
  interests: string[],
): SchoolEvent[] {
  if (!events) return [];
  const subjects = new Set(interests.flatMap((id) => INTEREST_TO_EVENT_SUBJECTS[id] ?? []));
  return events
    .filter((event) => {
      const status = eventStatus(event);
      if (status !== 'open' && status !== 'closing-soon') return false;
      // Пустой список классов у события значит «для всех».
      if (grade !== null && event.grades.length > 0 && !event.grades.includes(grade)) return false;
      // Без предмета событие общее и подходит любому набору интересов.
      if (subjects.size > 0 && event.subjectId && !subjects.has(event.subjectId)) return false;
      return true;
    })
    .sort((a, b) => a.registrationDeadline.localeCompare(b.registrationDeadline));
}

/* Общий вид плиток выбора. Выбранная — инверсия (белая на тёмном), без рамок. */
const tile = (active: boolean) =>
  `transition-colors duration-150 ${
    active ? 'bg-marker text-on-marker' : 'bg-surface text-ink hover:bg-surface-2'
  }`;

export default function OnboardingPage() {
  const router = useRouter();
  const { profile, schoolClass, isSignedIn, loading, refresh } = useSchoolAuth();
  const { state, updateProfile } = useStore();
  const lang = state.language;
  const t = T[lang];
  const events = usePublishedEvents();

  const [stepIndex, setStepIndex] = useState(0);
  const [classCode, setClassCode] = useState('');
  const [className, setClassName] = useState('');
  const [grade, setGrade] = useState<Grade | null>(null);
  const [subjectIds, setSubjectIds] = useState<SubjectId[]>([]);
  const [interests, setInterests] = useState<string[]>([]);
  const [goal, setGoal] = useState<LearningGoal | null>(null);
  const [goalCustom, setGoalCustom] = useState('');
  const [saving, setSaving] = useState(false);
  const [done, setDone] = useState(false);
  const [redirecting, setRedirecting] = useState(false);
  const [copied, setCopied] = useState(false);
  const [error, setError] = useState<string | null>(null);
  // Состояние поля кода: по нему OtpInput подсвечивает ячейки и подрагивает.
  const [codeStatus, setCodeStatus] = useState<OtpStatus>('idle');

  /*
    Шаг с кодом показываем только тем, у кого класса ещё нет: пришедший с
    кодом на регистрации уже подключён, и переспрашивать его незачем.
    Состав шагов фиксируем на первый рендер — иначе успешное присоединение
    к классу убрало бы текущий шаг из списка прямо под ногами.
  */
  const [needsClassCode] = useState(
    () => profile?.role === 'student' && !profile.class_id,
  );

  /*
    Роль решает, о чём вообще спрашивать. Учителю не нужны класс обучения,
    предметы «для себя» и цель — ему нужно назвать свой класс и указать,
    что он ведёт: без этого панель открывается на первом предмете из
    списка, а у класса остаётся имя по умолчанию «Мой класс», одинаковое
    у всех школ сразу.
  */
  const isTeacher = profile?.role === 'teacher';
  const steps = useMemo<Step[]>(() => {
    if (isTeacher) return ['classname', 'teachsubjects'];
    /*
      Пилот: учебный модуль выключен, и предметы с целью ни на что не
      влияют. Остаются два вопроса, по которым подбирается афиша: класс
      и интересы. Код класса тоже не спрашиваем — его вводят в профиле.
    */
    if (!LEARNING_ENABLED) return ['grade', 'interests'];
    return needsClassCode
      ? ['classcode', 'grade', 'subjects', 'goal']
      : ['grade', 'subjects', 'goal'];
  }, [isTeacher, needsClassCode]);

  const step = steps[Math.min(stepIndex, steps.length - 1)];
  const canSkip = SKIPPABLE.includes(step);
  const isLast = stepIndex === steps.length - 1;

  const matched = useMemo(() => matchEvents(events, grade, interests), [events, grade, interests]);

  useEffect(() => {
    if (loading) return;
    if (!isSignedIn) {
      router.replace('/login');
      return;
    }
    /*
      done в условии обязателен. Сохранение обновляет профиль, предметы
      становятся непустыми, и этот же эффект тут же увёл бы учителя в
      панель — поверх финального экрана с кодом класса. Пока он открыт,
      уходом распоряжается человек (или finish() при ?next=), а не эффект.
    */
    if (done) return;
    // Мастер — ученический и учительский. Остальные роли сразу уходят к себе.
    if (profile?.role === 'parent') router.replace('/family');
    else if (isStaff(profile?.role)) router.replace('/admin');
    else if (profile?.role === 'teacher' && (!LEARNING_ENABLED || profile.subject_ids?.length)) {
      router.replace(LEARNING_ENABLED ? '/teacher' : '/events');
    }
  }, [loading, isSignedIn, done, profile?.role, profile?.subject_ids?.length, router]);

  /*
    Подставляем то, что уже есть в профиле: сюда попадают и те, кто зашёл
    второй раз — переспрашивать заполненное незачем.

    Правка состояния прямо в рендере, а не в эффекте. Это тот самый случай,
    который React описывает как «поправить состояние при смене входных
    данных»: эффект дал бы лишний коммит и один кадр с пустым выбором,
    который тут же перерисовывается заполненным.
  */
  const [prefilledFor, setPrefilledFor] = useState<string | null>(null);
  if (profile && prefilledFor !== profile.id) {
    setPrefilledFor(profile.id);
    if (profile.grade != null) setGrade(profile.grade as Grade);
    if (profile.subject_ids?.length) setSubjectIds(profile.subject_ids as SubjectId[]);
    if (profile.goal) setGoal(profile.goal as LearningGoal);
    if (profile.goal_custom) setGoalCustom(profile.goal_custom);
    if (profile.interests?.length) setInterests(profile.interests);
  }

  /*
    Имя класса подставляем отдельно: оно живёт не в профиле, а в classes,
    и приходит своим полем контекста. Значение по умолчанию не
    подставляем — иначе учитель «подтвердит» его не глядя, и мы получим
    ещё один класс с именем «Мой класс».
  */
  const [prefilledClassFor, setPrefilledClassFor] = useState<string | null>(null);
  if (schoolClass && prefilledClassFor !== schoolClass.code) {
    setPrefilledClassFor(schoolClass.code);
    if (schoolClass.name && schoolClass.name !== 'Мой класс') setClassName(schoolClass.name);
  }

  const canContinue = useMemo(() => {
    if (step === 'classcode') return classCode.trim().length > 0;
    if (step === 'classname') return className.trim().length > 0;
    if (step === 'grade') return grade !== null;
    if (step === 'subjects' || step === 'teachsubjects') return subjectIds.length > 0;
    if (step === 'interests') return interests.length > 0;
    // Выбрать «Свою цель» и не написать её — то же самое, что не выбрать
    // ничего: в промпт наставника ушла бы пустая строка.
    if (goal === 'custom') return goalCustom.trim().length > 0;
    return goal !== null;
  }, [step, classCode, className, grade, subjectIds, goal, goalCustom, interests]);

  /**
   * Присоединение к классу по коду.
   *
   * Через функцию в базе, а не обычным обновлением: class_id намеренно
   * закрыт для правки пользователем, иначе класс можно было бы себе
   * назначить любой, вообще не зная кода.
   */
  async function joinClass(): Promise<boolean> {
    const code = classCode.trim();
    if (!code) return true;
    const supabase = createClient();
    const { error: rpcError } = await supabase.rpc('join_class_by_code', { p_code: code });
    if (rpcError) {
      setCodeStatus('error');
      setError(/class_not_found/.test(rpcError.message) ? t.errNoClass : t.errJoin);
      return false;
    }
    setCodeStatus('success');
    // Тихо: у мастера свой индикатор saving, а loading гасит весь экран.
    await refresh(true);
    return true;
  }

  function toggleSubject(id: SubjectId) {
    setSubjectIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id],
    );
  }

  function toggleInterest(id: string) {
    setInterests((prev) => (prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]));
  }

  /**
   * Сохранение настроек учителя: имя класса и предметы, которые он ведёт.
   *
   * Имя класса меняется функцией в базе, а не обычным обновлением: у
   * classes нет политики на UPDATE вовсе (то есть правка запрещена всем),
   * а поколоночные гранты открыты целиком — политика на UPDATE заодно
   * позволила бы переписать владельца класса и его код.
   */
  async function persistTeacher(): Promise<boolean> {
    const name = className.trim();
    const supabase = createClient();

    /*
      Предметы сохраняем ПЕРВЫМИ, и только их неудача блокирует мастер.
      Выход из мастера определяется именно предметами — пустой subject_ids
      заставляет AppShell вернуть учителя сюда с любой страницы. Название
      класса такого веса не имеет: его можно поправить позже в профиле.
    */
    if (subjectIds.length > 0) {
      try {
        const res = await fetch('/api/profile', {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ subjectIds }),
        });
        if (!res.ok) {
          setError(t.errSubjects);
          return false;
        }
      } catch {
        setError(t.errSubjects);
        return false;
      }
    }

    // Название — по возможности. Не вышло — говорим об этом, но мастер
    // завершаем: держать человека взаперти из-за подписи класса нельзя.
    let renameFailed = false;
    if (name) {
      const { error: rpcError } = await supabase.rpc('rename_own_class', { p_name: name });
      renameFailed = Boolean(rpcError);
    }

    await refresh(true);
    if (renameFailed) setError(t.errRename);
    return true;
  }

  /**
   * Сохраняем всё, что успели выбрать, — в том числе при пропуске.
   *
   * Частично заполненный профиль лучше пустого: если ученик указал класс и
   * ушёл, план хотя бы знает программу. Поля, которых нет, просто не
   * попадают в запрос, а не перетирают уже сохранённое нулями.
   */
  async function persist(): Promise<boolean> {
    if (isTeacher) return persistTeacher();

    const patch: Record<string, unknown> = {};
    if (grade !== null) patch.grade = grade;
    if (subjectIds.length > 0) patch.subjectIds = subjectIds;
    if (goal !== null) patch.goal = goal;
    if (goal === 'custom') patch.goalCustom = goalCustom.trim();
    if (interests.length > 0) patch.interests = interests;

    // Локальная копия — на ней держится движок персонализации.
    updateProfile({
      ...(grade !== null ? { grade } : {}),
      ...(subjectIds.length > 0 ? { subjectIds } : {}),
      ...(goal !== null ? { goal } : {}),
      ...(goal === 'custom' ? { goalCustom: goalCustom.trim() } : {}),
    });

    if (Object.keys(patch).length === 0) return true;

    try {
      const res = await fetch('/api/profile', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(patch),
      });
      if (!res.ok) {
        const data = await res.json().catch(() => null);
        setError(data?.error === 'not_authenticated' ? t.errSession : t.errSave);
        return false;
      }
      // Тихо — иначе мастер моргнёт спиннером поверх уже заполненного шага.
      await refresh(true);
      return true;
    } catch {
      setError(t.errSave);
      return false;
    }
  }

  async function finish() {
    setError(null);
    setSaving(true);
    const ok = await persist();
    setSaving(false);
    if (!ok) return;

    setDone(true);
    /*
      Пришёл с ?next= — его прервали посреди другого дела, возвращаем туда
      сам. Остальным показываем первые шаги и даём уйти кнопкой: мгновенный
      уход на кабинет прятал единственный момент, когда человеку можно
      показать, что платформа уже под него подобрала.
    */
    const returnTo = safeNextPath(new URLSearchParams(window.location.search).get('next'), '');
    if (returnTo) {
      setRedirecting(true);
      setTimeout(() => {
        router.replace(returnTo);
        router.refresh();
      }, 1100);
    }
  }

  async function next() {
    setError(null);

    // Код отправляем при уходе с шага, а не отдельной кнопкой: иначе
    // «Далее» после ввода кода молча ничего бы с ним не сделало.
    if (step === 'classcode') {
      setSaving(true);
      const joined = await joinClass();
      setSaving(false);
      if (!joined) return;
    }

    if (!isLast) {
      setStepIndex((index) => index + 1);
      return;
    }
    await finish();
  }

  /**
   * «Пропустить» — пропуск текущего шага, а не всего мастера.
   * На последнем шаге он завершает онбординг, сохранив то, что уже выбрано.
   */
  async function skip() {
    setError(null);
    if (!isLast) {
      setStepIndex((index) => index + 1);
      return;
    }
    await finish();
  }

  /*
    Enter — «Далее» на любом шаге, не только в поле ввода: выбор плиткой и
    подтверждение с клавиатуры — привычная пара у мастеров настройки.
    В полях кода и своей цели Enter тоже ведёт дальше; многострочных
    полей здесь нет.
  */
  const enterRef = useRef<() => void>(() => {});
  useEffect(() => {
    enterRef.current = () => {
      if (canContinue && !saving && !done) void next();
    };
  });

  useEffect(() => {
    function onKey(event: KeyboardEvent) {
      if (event.key !== 'Enter' || event.isComposing || event.defaultPrevented) return;
      const target = event.target as HTMLElement | null;
      /*
        Плитка выбора после клика остаётся в фокусе, и нативный Enter
        нажал бы её снова (а у интересов — снял бы выбор). На плитках
        Enter значит «Далее»; на прочих кнопках и ссылках — их собственное
        нажатие.
      */
      const onOption = Boolean(target?.closest('[data-option]'));
      if (!onOption && (target?.tagName === 'BUTTON' || target?.tagName === 'A')) return;
      event.preventDefault();
      enterRef.current();
    }
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  async function copyCode(code: string) {
    try {
      await navigator.clipboard.writeText(code);
      setCopied(true);
      setTimeout(() => setCopied(false), 1600);
    } catch {
      /* буфер недоступен (http, старый браузер) — код и так виден крупно */
    }
  }

  /*
    Финальный экран раньше проверок роли: после сохранения у учителя
    появляются предметы, и проверка ниже показала бы спиннер вместо кода
    класса, который ему как раз нужно разослать.
  */
  if (done) {
    return (
      <DoneScreen
        t={t}
        lang={lang}
        isTeacher={isTeacher}
        redirecting={redirecting}
        matched={matched}
        classCode={schoolClass?.code ?? null}
        className={className.trim() || schoolClass?.name || ''}
        copied={copied}
        onCopy={copyCode}
        error={error}
      />
    );
  }

  /*
    Спиннер только тем, кому здесь действительно нечего делать: пока грузимся,
    гостю, администратору и учителю, который настройку уже прошёл (его в этот
    момент уводит эффект выше). Учитель без предметов остаётся на своих шагах.
  */
  const teacherDone = isTeacher && (!LEARNING_ENABLED || !!profile?.subject_ids?.length);
  if (loading || !isSignedIn || (profile && profile.role !== 'student' && profile.role !== 'teacher') || teacherDone) {
    return (
      <div className="flex min-h-screen items-center justify-center">
        <Spinner />
      </div>
    );
  }

  const showPreview = !isTeacher && (step === 'grade' || step === 'interests' || step === 'subjects' || step === 'goal');

  return (
    <div className="mx-auto grid min-h-screen max-w-6xl gap-8 px-5 py-8 sm:px-8 sm:py-12 lg:grid-cols-[minmax(0,1fr)_340px] lg:gap-14">
      <main className="flex min-w-0 flex-col">
        {/* Прогресс: сегменты, а не проценты — видно, сколько осталось */}
        <div className="flex items-center gap-3">
          <div className="flex flex-1 items-center gap-1.5" aria-hidden>
            {steps.map((item, index) => (
              <span
                key={item}
                className={`h-1 flex-1 rounded-full transition-colors duration-300 ${
                  index < stepIndex ? 'bg-ink' : index === stepIndex ? 'bg-accent' : 'bg-surface-2'
                }`}
              />
            ))}
          </div>
          <span className="text-[13px] font-semibold tabular-nums text-ink-3">
            {t.stepOf(stepIndex + 1, steps.length)}
          </span>
        </div>

        <h1 className="mt-10 text-[32px] font-extrabold leading-[1.05] tracking-[-0.035em] text-ink sm:text-[44px]">
          {t.steps[step].title}
        </h1>
        <p className="mt-3 max-w-xl text-[15px] leading-relaxed text-ink-3">{t.steps[step].hint}</p>

        <div className="mt-8">
          {step === 'classcode' && (
            /*
              Посимвольное поле, а не одна строка: код диктуют вслух или
              переписывают с доски, и по ячейкам сразу видно, сколько символов
              уже введено. Ошибку показывает само поле (оно подрагивает),
              поэтому общий блок с ошибкой на этом шаге не дублируем.
            */
            <OtpInput
              length={6}
              mode="alphanumeric"
              uppercase
              autoFocus
              groupEvery={3}
              label={t.steps.classcode.title}
              status={codeStatus}
              errorMessage={error ?? ''}
              defaultValue={classCode}
              onChange={(value) => {
                setClassCode(value);
                if (codeStatus === 'error') {
                  setCodeStatus('idle');
                  setError(null);
                }
              }}
            />
          )}

          {step === 'classname' && (
            <div className="max-w-md">
              <label htmlFor="class-name" className="block text-sm font-semibold text-ink-2">
                {t.className}
              </label>
              <input
                id="class-name"
                value={className}
                onChange={(event) => setClassName(event.target.value)}
                maxLength={60}
                autoFocus
                placeholder={t.classNamePh}
                className="mt-2 h-14 w-full rounded-[var(--radius-control)] bg-surface-2 px-4 text-lg font-semibold text-ink outline-none placeholder:font-medium placeholder:text-ink-3 focus:ring-2 focus:ring-accent"
              />
              {schoolClass && (
                <div className="mt-5 flex items-center justify-between gap-3 rounded-[var(--radius-control)] bg-surface px-4 py-3">
                  <span className="text-sm text-ink-3">{t.studentCode}</span>
                  <span className="font-mono text-lg font-bold tracking-[0.2em] text-ink">{schoolClass.code}</span>
                </div>
              )}
            </div>
          )}

          {(step === 'teachsubjects' || step === 'subjects') && (
            <>
              <p className="mb-3 text-[13px] font-semibold text-ink-3">{t.picked(subjectIds.length)}</p>
              <div className="grid gap-2 sm:grid-cols-2">
                {SUBJECTS.map((subject) => {
                  const active = subjectIds.includes(subject.id);
                  return (
                    <button
                      key={subject.id}
                      type="button"
                      onClick={() => toggleSubject(subject.id)}
                      aria-pressed={active}
                      data-option
                      className={`flex items-center gap-3 rounded-[var(--radius-control)] p-3.5 text-left ${tile(active)}`}
                    >
                      <span
                        className="flex h-10 w-10 shrink-0 items-center justify-center rounded-[10px] text-white"
                        style={{ backgroundColor: subject.accent }}
                      >
                        <Icon name={subject.icon} size={20} />
                      </span>
                      <span className="min-w-0 flex-1">
                        <span className="block text-[15px] font-bold">{subject.title}</span>
                        <span className={`mt-0.5 block text-xs ${active ? 'opacity-60' : 'text-ink-3'}`}>
                          {t.topics(subject.topics.length)}
                        </span>
                      </span>
                      <span
                        className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-full ${
                          active ? 'bg-accent text-white' : 'bg-surface-2 text-transparent'
                        }`}
                      >
                        <Icon name="check" size={14} />
                      </span>
                    </button>
                  );
                })}
              </div>
            </>
          )}

          {step === 'grade' && (
            <div className="grid grid-cols-3 gap-2 sm:grid-cols-6">
              {GRADES.map((item) => {
                const active = grade === item;
                return (
                  <button
                    key={item}
                    type="button"
                    onClick={() => setGrade(item)}
                    aria-pressed={active}
                      data-option
                    className={`flex aspect-square max-h-28 flex-col items-center justify-center rounded-[var(--radius-card)] ${tile(active)}`}
                  >
                    <span className="text-[34px] font-extrabold leading-none tracking-[-0.04em]">{item}</span>
                    <span className={`mt-1.5 text-xs font-semibold ${active ? 'opacity-60' : 'text-ink-3'}`}>
                      {t.gradeSuffix}
                    </span>
                  </button>
                );
              })}
            </div>
          )}

          {step === 'interests' && (
            <>
              <p className="mb-3 text-[13px] font-semibold text-ink-3">{t.picked(interests.length)}</p>
              <div className="flex flex-wrap gap-2">
                {INTERESTS.map((item) => {
                  const active = interests.includes(item.id);
                  return (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => toggleInterest(item.id)}
                      aria-pressed={active}
                      data-option
                      className={`inline-flex h-11 items-center gap-2 rounded-full px-4 text-[15px] font-semibold ${tile(active)}`}
                    >
                      {active && <Icon name="check" size={15} />}
                      {interestTitle(item.id, lang) ?? item.title}
                    </button>
                  );
                })}
              </div>
            </>
          )}

          {step === 'goal' && (
            <div className="grid gap-2 sm:grid-cols-2">
              {LEARNING_GOALS.map((item) => {
                const active = goal === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => setGoal(item.id)}
                    aria-pressed={active}
                      data-option
                    className={`flex items-start gap-3 rounded-[var(--radius-control)] p-4 text-left ${tile(active)}`}
                  >
                    <span
                      className={`mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-[10px] ${
                        active ? 'bg-accent text-white' : 'bg-surface-2 text-ink-2'
                      }`}
                    >
                      <Icon name={item.icon} size={18} />
                    </span>
                    <span>
                      <span className="block text-[15px] font-bold">{item.title}</span>
                      <span className={`mt-0.5 block text-xs leading-relaxed ${active ? 'opacity-65' : 'text-ink-3'}`}>
                        {item.description}
                      </span>
                    </span>
                  </button>
                );
              })}
            </div>
          )}

          {/*
            Поле появляется только под выбранной «Своей целью». Постоянно
            висящее поле ввода читается как обязательное, и ученик, выбравший
            ЕНТ, начинает гадать, что туда писать.
          */}
          {step === 'goal' && goal === 'custom' && (
            <div className="mt-5 max-w-xl">
              <label className="block text-sm font-semibold text-ink-2" htmlFor="own-goal">
                {t.ownGoal}
              </label>
              <input
                id="own-goal"
                type="text"
                value={goalCustom}
                maxLength={CUSTOM_GOAL_MAX}
                autoFocus
                onChange={(event) => setGoalCustom(event.target.value)}
                placeholder={t.ownGoalPh}
                className="mt-2 h-12 w-full rounded-[var(--radius-control)] bg-surface-2 px-4 text-[15px] text-ink outline-none placeholder:text-ink-3 focus:ring-2 focus:ring-accent"
              />
              <p className="mt-2 text-xs text-ink-3">{t.ownGoalHint(CUSTOM_GOAL_MAX - goalCustom.length)}</p>
            </div>
          )}
        </div>

        {/* На шаге с кодом ошибку уже показывает само поле — не дублируем. */}
        {error && step !== 'classcode' && (
          <p role="alert" className="mt-6 rounded-[var(--radius-control)] bg-hot-soft px-4 py-3 text-sm font-semibold text-hot">
            {error}
          </p>
        )}

        {/* Панель действий: на телефоне прилипает к низу, чтобы «Далее» было под пальцем */}
        <div className="sticky bottom-0 -mx-5 mt-8 flex items-center gap-2 bg-bg/90 px-5 py-4 backdrop-blur sm:static sm:mx-0 sm:bg-transparent sm:px-0 sm:py-0 sm:backdrop-blur-none">
          {stepIndex > 0 && (
            <button
              type="button"
              onClick={() => {
                setError(null);
                setStepIndex((index) => index - 1);
              }}
              aria-label={t.back}
              className="flex h-12 w-12 shrink-0 items-center justify-center rounded-[var(--radius-control)] bg-surface-2 text-ink transition-colors hover:bg-line"
            >
              <Icon name="arrowRight" size={18} className="rotate-180" />
            </button>
          )}

          <button
            type="button"
            onClick={next}
            disabled={!canContinue || saving}
            className="flex h-12 flex-1 items-center whitespace-nowrap sm:min-w-[160px] sm:flex-none justify-center gap-2 rounded-[var(--radius-control)] bg-marker px-6 text-[15px] font-bold text-on-marker transition-opacity hover:opacity-90 disabled:opacity-35"
          >
            {saving ? <Spinner /> : isLast ? t.finish : t.next}
            {!saving && <Icon name="arrowRight" size={17} />}
          </button>

          {canSkip && (
            <button
              type="button"
              onClick={skip}
              disabled={saving}
              className="h-12 whitespace-nowrap rounded-[var(--radius-control)] px-3 text-sm font-semibold text-ink-3 transition-colors hover:text-ink disabled:opacity-50"
            >
              {t.later}
            </button>
          )}

          {canContinue && !saving && (
            <span className="ml-auto hidden text-xs font-medium text-ink-3 sm:block">{t.enterHint}</span>
          )}
        </div>
      </main>

      {showPreview && <EventsPreview t={t} lang={lang} events={events} matched={matched} />}
      {isTeacher && schoolClass && step !== 'classname' && (
        <aside className="hidden lg:block">
          <div className="sticky top-12 rounded-[var(--radius-card)] bg-surface p-5">
            <p className="text-[13px] font-semibold text-ink-3">{t.studentCode}</p>
            <p className="mt-2 font-mono text-[32px] font-extrabold tracking-[0.18em] text-ink">{schoolClass.code}</p>
          </div>
        </aside>
      )}
    </div>
  );
}

/**
 * Живая подборка сбоку: сколько открытых событий подходит прямо сейчас и
 * три ближайших срока. Пока события грузятся — серые строки, чтобы панель
 * не прыгала по высоте.
 */
function EventsPreview({
  t,
  lang,
  events,
  matched,
}: {
  t: (typeof T)['ru'];
  lang: 'ru' | 'kk' | 'en';
  events: SchoolEvent[] | null;
  matched: SchoolEvent[];
}) {
  return (
    <aside className="lg:pt-[72px]">
      <div className="sticky top-12 overflow-hidden rounded-[var(--radius-card)] bg-surface">
        <div className="relative p-5">
          <div
            aria-hidden
            className="pointer-events-none absolute -right-16 -top-20 h-48 w-48 rounded-full opacity-60 blur-3xl"
            style={{ background: 'radial-gradient(circle, #ff7a1a 0%, transparent 70%)' }}
          />
          <p className="relative text-[13px] font-semibold text-ink-3">{t.previewTitle}</p>
          <p className="relative mt-1 text-[28px] font-extrabold leading-tight tracking-[-0.03em] text-ink" aria-live="polite">
            {events === null ? '…' : t.previewCount(matched.length)}
          </p>
          <p className="relative mt-1 text-xs text-ink-3">{t.previewHint}</p>
        </div>

        <ul className="space-y-1 px-2 pb-2">
          {events === null &&
            [0, 1, 2].map((i) => <li key={i} className="h-[60px] animate-pulse rounded-[12px] bg-surface-2" />)}
          {events !== null && matched.length === 0 && (
            <li className="rounded-[12px] bg-surface-2 px-3 py-3 text-sm leading-relaxed text-ink-3">{t.previewNone}</li>
          )}
          {matched.slice(0, 3).map((event) => (
            <li key={event.id}>
              <EventRow event={event} t={t} lang={lang} />
            </li>
          ))}
        </ul>
      </div>
    </aside>
  );
}

function EventRow({ event, t, lang }: { event: SchoolEvent; t: (typeof T)['ru']; lang: 'ru' | 'kk' | 'en' }) {
  const left = daysLeftUntil(event.registrationDeadline);
  return (
    <div className="flex items-center gap-3 rounded-[12px] bg-surface-2 px-3 py-2.5">
      <span
        className={`flex h-10 w-12 shrink-0 flex-col items-center justify-center rounded-[10px] text-[11px] font-bold leading-tight ${
          left <= 3 ? 'bg-hot text-white' : 'bg-bg text-ink'
        }`}
      >
        {left <= 0 ? t.today : t.daysLeft(left)}
      </span>
      <span className="min-w-0">
        <span className="block truncate text-sm font-bold text-ink">{event.title}</span>
        <span className="block truncate text-xs text-ink-3">
          {formatEventDate(event.registrationDeadline, lang)} · {event.organizer}
        </span>
      </span>
    </div>
  );
}

function DoneScreen({
  t,
  lang,
  isTeacher,
  redirecting,
  matched,
  classCode,
  className,
  copied,
  onCopy,
  error,
}: {
  t: (typeof T)['ru'];
  lang: 'ru' | 'kk' | 'en';
  isTeacher: boolean;
  redirecting: boolean;
  matched: SchoolEvent[];
  classCode: string | null;
  className: string;
  copied: boolean;
  onCopy: (code: string) => void;
  error: string | null;
}) {
  const shareHref = classCode
    ? `https://wa.me/?text=${encodeURIComponent(t.shareText(className, classCode))}`
    : null;

  return (
    <div className="mx-auto flex min-h-screen max-w-xl flex-col justify-center px-5 py-12 sm:px-6">
      <span className="text-ok">
        <SuccessCheckMark size={56} />
      </span>
      <h1 className="mt-6 text-[36px] font-extrabold leading-[1.05] tracking-[-0.035em] text-ink sm:text-[44px]">
        {t.doneTitle}
      </h1>

      {redirecting ? (
        <p className="mt-3 text-[15px] text-ink-3">{t.doneRedirect}</p>
      ) : isTeacher ? (
        <>
          <p className="mt-3 text-[15px] leading-relaxed text-ink-3">{t.doneTeacher}</p>
          {classCode && (
            <div className="mt-7 rounded-[var(--radius-card)] bg-surface p-5">
              <p className="text-[13px] font-semibold text-ink-3">{t.studentCode}</p>
              <p className="mt-1 font-mono text-[40px] font-extrabold tracking-[0.18em] text-ink">{classCode}</p>
              <div className="mt-4 flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={() => onCopy(classCode)}
                  className="inline-flex h-11 items-center gap-2 rounded-[var(--radius-control)] bg-surface-2 px-4 text-sm font-bold text-ink transition-colors hover:bg-line"
                >
                  <Icon name={copied ? 'check' : 'copy'} size={16} />
                  {copied ? t.copied : t.copy}
                </button>
                {shareHref && (
                  <a
                    href={shareHref}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex h-11 items-center gap-2 rounded-[var(--radius-control)] bg-[#25d366] px-4 text-sm font-bold text-[#0b0b0d] transition-opacity hover:opacity-90"
                  >
                    <Icon name="whatsapp" size={16} />
                    {t.share}
                  </a>
                )}
              </div>
            </div>
          )}
          {error && (
            <p role="alert" className="mt-4 rounded-[var(--radius-control)] bg-gold-soft px-4 py-3 text-sm font-semibold text-gold-ink">
              {error}
            </p>
          )}
          <div className="mt-7 flex gap-2">
            <Link
              href={LEARNING_ENABLED ? '/teacher' : '/events'}
              className="inline-flex h-12 items-center gap-2 rounded-[var(--radius-control)] bg-marker px-6 text-[15px] font-bold text-on-marker transition-opacity hover:opacity-90"
            >
              {LEARNING_ENABLED ? t.toTeacher : t.toEvents}
              <Icon name="arrowRight" size={17} />
            </Link>
          </div>
        </>
      ) : (
        <>
          <p className="mt-3 text-[15px] leading-relaxed text-ink-3">{t.doneStudent}</p>
          {matched.length > 0 && (
            <ul className="mt-7 space-y-1.5">
              {matched.slice(0, 3).map((event) => (
                <li key={event.id}>
                  <Link
                    href={`/events/${event.id}`}
                    className="block rounded-[12px] transition-opacity hover:opacity-85"
                  >
                    <EventRow event={event} t={t} lang={lang} />
                  </Link>
                </li>
              ))}
            </ul>
          )}
          <div className="mt-7 flex flex-wrap gap-2">
            <Link
              href="/events"
              className="inline-flex h-12 items-center gap-2 rounded-[var(--radius-control)] bg-marker px-6 text-[15px] font-bold text-on-marker transition-opacity hover:opacity-90"
            >
              {t.toEvents}
              <Icon name="arrowRight" size={17} />
            </Link>
            <Link
              href="/dashboard"
              className="inline-flex h-12 items-center rounded-[var(--radius-control)] bg-surface-2 px-5 text-[15px] font-bold text-ink transition-colors hover:bg-line"
            >
              {t.toCabinet}
            </Link>
          </div>
        </>
      )}
    </div>
  );
}
