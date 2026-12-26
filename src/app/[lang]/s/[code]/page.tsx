'use client';

/**
 * Ссылка школы: /s/<код>. Её вешают QR-плакатом и кидают в чат класса.
 *
 * Гость видит название школы ещё до входа (school_preview открыт anon) и
 * идёт на регистрацию; код ждёт в браузере, и после онбординга «Мой путь»
 * предложит закончить присоединение. Вошедший ученик выбирает класс и
 * присоединяется одним нажатием; учитель по учительской ссылке ждёт
 * подтверждения владельца школы.
 */

import { use, useEffect, useRef, useState, type ReactNode } from 'react';
import { CityArt } from '@/components/city/CityArt';
import { LoadFailed } from '@/components/LoadFailed';
import { ClassPicker, classChosen, type ClassChoice } from '@/components/school/ClassPicker';
import { SuccessCheckMark } from '@/components/SuccessCheckMark';
import { Alert, Button, ButtonLink, EmptyState, Skeleton } from '@/components/ui';
import { revealFirstError } from '@/components/ui/fields';
import { celebrate } from '@/lib/celebrate';
import { useLang, type Dict } from '@/lib/i18n';
import Link from '@/lib/navigation';
import { pluralEn, pluralRu } from '@/lib/plural';
import { className as schoolClass, describeSchoolError, isSchoolCode, normalizeSchoolCode, writePendingSchoolCode } from '@/lib/schools';
import { smooth } from '@/lib/scroll';
import { fetchSchoolPreview, joinSchool, useMySchool, type SchoolPreview } from '@/lib/supabase/schools';
import { useSchoolAuth } from '@/lib/supabase/useSchoolAuth';

type Kind = 'student' | 'teacher';

const TEXT: Dict<{
  lead: Record<Kind | 'parent', string>;
  already: (n: number) => string;
  broken: string;
  brokenText: string;
  enterCode: string;
  events: string;
  what: string;
  register: string;
  login: string;
  after: Record<Kind, string>;
  finish: string;
  onboarding: string;
  parent: string;
  family: string;
  inSchool: (cls: string) => string;
  isTeacher: string;
  isPending: string;
  openSchool: string;
  moving: Record<Kind, (name: string) => string>;
  teacherText: string;
  forTeachers: string;
  join: Record<Kind, string>;
  done: Record<Kind | 'pending', string>;
  doneText: { student: (cls: string) => string; teacher: string; pending: string };
  toPath: string;
  toSchool: string;
  privacy: Record<Kind, string>;
  more: string;
}> = {
  ru: {
    lead: { student: 'Тебя приглашают в школу', teacher: 'Приглашение для учителя', parent: 'Приглашение в школу' },
    already: (n) => `уже ${n} ${pluralRu(n, 'ученик', 'ученика', 'учеников')}`,
    broken: 'Ссылка не работает',
    brokenText: 'Её перевыпустили или скопировали не полностью. Попросите новую у учителя.',
    enterCode: 'Ввести код вручную',
    events: 'Открыть афишу',
    what: 'AltynJol собирает олимпиады, конкурсы и их сроки в одном месте. Это бесплатно.',
    register: 'Создать аккаунт',
    login: 'У меня уже есть аккаунт',
    after: { student: 'После входа останется выбрать свой класс.', teacher: 'После входа останется отправить заявку, её подтвердит владелец школы.' },
    finish: 'Сначала закончи регистрацию. После неё «Мой путь» предложит вернуться к этой школе.',
    onboarding: 'Продолжить регистрацию',
    parent: 'Эта ссылка для учеников и учителей. Перешлите её ребёнку: он откроет её в своём аккаунте.',
    family: 'Открыть «Семью»',
    inSchool: (cls) => `Ты уже в этой школе${cls ? `, ${cls}` : ''}.`,
    isTeacher: 'Вы уже учитель этой школы.',
    isPending: 'Заявка уже отправлена. Владелец школы подтвердит её, и раздел откроется.',
    openSchool: 'Открыть раздел «Школа»',
    moving: {
      student: (name) => `Сейчас ты в школе «${name}». Если присоединиться, она сменится на новую.`,
      teacher: (name) => `Сейчас вы в школе «${name}». Если присоединиться, она сменится на новую.`,
    },
    teacherText: 'Вы сможете рекомендовать олимпиады классу и видеть, сколько учеников подали заявку. Сначала вас подтвердит владелец школы.',
    forTeachers: 'Это ссылка для учителей. Если ты ученик, попроси у учителя другую, для учеников.',
    join: { student: 'Присоединиться', teacher: 'Отправить заявку учителя' },
    done: { student: 'Готово, ты в школе', teacher: 'Вы учитель этой школы', pending: 'Заявка отправлена' },
    doneText: {
      student: (cls) => `${cls}. Теперь советы учителя будут приходить на «Мой путь».`,
      teacher: 'В разделе «Школа» уже ждут сводка по классам и ссылка для учеников.',
      pending: 'Владелец школы подтвердит её одним нажатием. А пока можно пользоваться афишей.',
    },
    toPath: 'На «Мой путь»',
    toSchool: 'Открыть «Школу»',
    privacy: { student: 'Учителя видят только числа по классам, без имён.', teacher: 'Ученики увидят ваше имя рядом с вашими рекомендациями.' },
    more: 'Подробнее о данных',
  },
  kk: {
    lead: { student: 'Сені мектепке қосылуға шақырады', teacher: 'Мұғалімге шақыру', parent: 'Мектепке шақыру' },
    already: (n) => `${n} оқушы қосылған`,
    broken: 'Сілтеме жұмыс істемейді',
    brokenText: 'Ол жаңартылған немесе толық көшірілмеген. Мұғалімнен жаңасын сұраңыз.',
    enterCode: 'Кодты қолмен енгізу',
    events: 'Афишаны ашу',
    what: 'AltynJol олимпиадаларды, байқауларды және олардың мерзімдерін бір жерге жинайды. Бұл тегін.',
    register: 'Аккаунт ашу',
    login: 'Менде аккаунт бар',
    after: { student: 'Кіргеннен кейін тек сыныбыңды таңдайсың.', teacher: 'Кіргеннен кейін өтінім жіберу ғана қалады, оны мектеп иесі растайды.' },
    finish: 'Алдымен тіркеуді аяқта. Содан кейін «Менің жолым» осы мектепке оралуды ұсынады.',
    onboarding: 'Тіркеуді жалғастыру',
    parent: 'Бұл сілтеме оқушылар мен мұғалімдерге арналған. Оны балаңызға жіберіңіз: ол өз аккаунтында ашады.',
    family: '«Отбасын» ашу',
    inSchool: (cls) => `Сен осы мектептесің${cls ? `, ${cls}` : ''}.`,
    isTeacher: 'Сіз осы мектептің мұғалімісіз.',
    isPending: 'Өтінім жіберілген. Мектеп иесі растаған соң бөлім ашылады.',
    openSchool: '«Мектеп» бөлімін ашу',
    moving: {
      student: (name) => `Қазір сен «${name}» мектебіндесің. Қосылсаң, ол жаңасына ауысады.`,
      teacher: (name) => `Қазір сіз «${name}» мектебіндесіз. Қосылсаңыз, ол жаңасына ауысады.`,
    },
    teacherText: 'Сыныпқа олимпиада ұсынып, қанша оқушы өтінім бергенін көре аласыз. Алдымен сізді мектеп иесі растайды.',
    forTeachers: 'Бұл мұғалімдерге арналған сілтеме. Оқушы болсаң, мұғалімнен оқушыларға арналған басқасын сұра.',
    join: { student: 'Қосылу', teacher: 'Мұғалім өтінімін жіберу' },
    done: { student: 'Дайын, сен мектептесің', teacher: 'Сіз осы мектептің мұғалімісіз', pending: 'Өтінім жіберілді' },
    doneText: {
      student: (cls) => `${cls}. Енді мұғалімнің кеңестері «Менің жолыма» келеді.`,
      teacher: '«Мектеп» бөлімінде сыныптар бойынша жиынтық пен оқушыларға арналған сілтеме дайын.',
      pending: 'Мектеп иесі оны бір басу арқылы растайды. Әзірге афишаны қолдана беріңіз.',
    },
    toPath: '«Менің жолыма»',
    toSchool: '«Мектепті» ашу',
    privacy: { student: 'Мұғалімдер тек сынып бойынша сандарды көреді, аттарды емес.', teacher: 'Оқушылар ұсыныстарыңыздың қасында атыңызды көреді.' },
    more: 'Деректер туралы толығырақ',
  },
  en: {
    lead: { student: 'You are invited to join', teacher: 'An invitation for a teacher', parent: 'School invitation' },
    already: (n) => `${n} ${pluralEn(n, 'student', 'students')} already here`,
    broken: 'This link does not work',
    brokenText: 'It was reissued or copied only in part. Ask the teacher for a new one.',
    enterCode: 'Enter the code by hand',
    events: 'Open events',
    what: 'AltynJol keeps olympiads, contests and their deadlines in one place. It is free.',
    register: 'Create an account',
    login: 'I already have an account',
    after: { student: 'After logging in you only pick your class.', teacher: 'After logging in, send a request and the school owner will confirm it.' },
    finish: 'Finish signing up first. After that “My path” will bring you back to this school.',
    onboarding: 'Continue signing up',
    parent: 'This link is for students and teachers. Send it to your child to open in their own account.',
    family: 'Open Family',
    inSchool: (cls) => `You are already in this school${cls ? `, ${cls}` : ''}.`,
    isTeacher: 'You are already a teacher here.',
    isPending: 'Your request has been sent. The section opens once the school owner confirms it.',
    openSchool: 'Open the School section',
    moving: {
      student: (name) => `You are in “${name}” now. If you join, it changes to the new school.`,
      teacher: (name) => `You are in “${name}” now. If you join, it changes to the new school.`,
    },
    teacherText: 'You will be able to recommend olympiads to a class and see how many students applied. The school owner confirms you first.',
    forTeachers: 'This link is for teachers. If you are a student, ask your teacher for the student link.',
    join: { student: 'Join', teacher: 'Send a teacher request' },
    done: { student: 'Done, you are in', teacher: 'You are a teacher here', pending: 'Request sent' },
    doneText: {
      student: (cls) => `${cls}. Your teacher’s advice will now appear on “My path”.`,
      teacher: 'The class summary and the student link are waiting in the School section.',
      pending: 'The school owner confirms it with one tap. Meanwhile you can use the events page.',
    },
    toPath: 'To “My path”',
    toSchool: 'Open School',
    privacy: { student: 'Teachers see only numbers by class, no names.', teacher: 'Students will see your name next to your recommendations.' },
    more: 'More about data',
  },
};

export default function SchoolInvitePage({ params }: { params: Promise<{ code: string }> }) {
  const { code: rawCode } = use(params);
  const code = normalizeSchoolCode(rawCode);
  const lang = useLang();
  const t = TEXT[lang];
  const { isSignedIn, loading, profile } = useSchoolAuth();
  const [preview, setPreview] = useState<SchoolPreview | null | undefined | 'failed'>(isSchoolCode(code) ? undefined : null);
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    if (!isSchoolCode(code)) return;
    let cancelled = false;
    void fetchSchoolPreview(code).then((result) => {
      if (cancelled) return;
      setPreview(result);
      // Гость или ещё не прошедший онбординг: код ждёт в браузере.
      if (result && result !== 'failed') writePendingSchoolCode(code);
    });
    return () => {
      cancelled = true;
    };
  }, [code, attempt]);

  if (preview === undefined || loading) {
    return (
      <Page>
        <Skeleton className="h-[520px] rounded-[28px] lg:h-[460px]" />
      </Page>
    );
  }
  if (preview === 'failed') {
    return (
      <Page narrow>
        <LoadFailed
          as="h1"
          onRetry={() => {
            setPreview(undefined);
            setAttempt((value) => value + 1);
          }}
        />
      </Page>
    );
  }
  if (preview === null) {
    return (
      <Page narrow>
        <EmptyState
          as="h1"
          icon="school"
          title={t.broken}
          description={t.brokenText}
          action={
            <ButtonLink href={isSignedIn ? '/school' : '/events'} variant="soft" size="lg">
              {isSignedIn ? t.enterCode : t.events}
            </ButtonLink>
          }
        />
      </Page>
    );
  }

  const { kind } = preview;
  return (
    <Page>
      <article className="grid grid-cols-1 overflow-hidden rounded-[28px] bg-surface lg:grid-cols-[minmax(0,1fr)_minmax(0,44%)]">
        <div className="min-w-0 p-5 sm:p-8 lg:p-10">
          <p className="text-[15px] font-semibold text-brand-ink">{t.lead[profile?.role === 'parent' ? 'parent' : kind]}</p>
          <h1 className="mt-1.5 text-balance text-[30px] leading-[1.05] text-ink [overflow-wrap:anywhere] sm:text-[38px]">{preview.name}</h1>
          <p className="mt-2 text-[15px] leading-snug text-ink-3 first-letter:uppercase">
            {[preview.city, preview.students > 0 ? t.already(preview.students) : null].filter(Boolean).join(', ')}
          </p>
          <div className="mt-6">
            <Join code={code} preview={preview} />
          </div>
          <p className="mt-6 text-pretty text-sm leading-snug text-ink-3">
            {t.privacy[kind]}{' '}
            <Link href="/privacy" className="tap font-semibold text-ink-2 underline decoration-line-2 underline-offset-4 hover:text-ink">
              {t.more}
            </Link>
          </p>
        </div>
        <CityArt shot="d00" priority className="max-lg:order-first max-lg:aspect-[5/2] lg:h-full" imgClassName="aj-drift" />
      </article>
    </Page>
  );
}

function Page({ narrow = false, children }: { narrow?: boolean; children: ReactNode }) {
  return <div className={`mx-auto w-full px-4 py-5 sm:px-6 sm:py-10 lg:py-14 ${narrow ? 'max-w-2xl' : 'max-w-xl lg:max-w-[1080px]'}`}>{children}</div>;
}

const lead = 'text-pretty text-[16px] leading-relaxed text-ink-2';

/** Что делать дальше: зависит от того, кто открыл ссылку. */
function Join({ code, preview }: { code: string; preview: SchoolPreview }) {
  const lang = useLang();
  const t = TEXT[lang];
  const { profile, isSignedIn, refresh } = useSchoolAuth();
  const { school: mine, reload } = useMySchool();
  const [choice, setChoice] = useState<ClassChoice>({ grade: profile?.grade ?? null, letter: null });
  const [checked, setChecked] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [joined, setJoined] = useState<'active' | 'pending' | null>(null);
  const { kind } = preview;
  const teacherLink = kind === 'teacher';
  const next = encodeURIComponent(`/s/${code}`);

  if (joined) {
    const outcome = joined === 'pending' ? 'pending' : kind;
    return (
      <Done title={t.done[outcome]} text={outcome === 'student' ? t.doneText.student(schoolClass(choice.grade, choice.letter ?? null, lang)) : t.doneText[outcome]}>
        <ButtonLink href={teacherLink ? '/school' : '/dashboard'} size="lg" className="w-full sm:w-auto">
          {teacherLink ? t.toSchool : t.toPath}
        </ButtonLink>
      </Done>
    );
  }

  if (!isSignedIn) {
    return (
      <>
        <p className={lead}>
          {t.what} {t.after[kind]}
        </p>
        <div className="mt-6 flex flex-col gap-2.5 sm:flex-row">
          <ButtonLink href={`/register?next=${next}`} size="lg" className="sm:flex-1">
            {t.register}
          </ButtonLink>
          <ButtonLink href={`/login?next=${next}`} size="lg" variant="secondary" className="sm:flex-1">
            {t.login}
          </ButtonLink>
        </div>
      </>
    );
  }

  const status = (text: string, href: string, label: string) => (
    <>
      <p className={lead}>{text}</p>
      <ButtonLink href={href} size="lg" variant="soft" className="mt-5 w-full sm:w-auto">
        {label}
      </ButtonLink>
    </>
  );

  if (!profile) return status(t.finish, `/onboarding?next=${next}`, t.onboarding);
  if (profile.role === 'parent' || profile.role === 'center') return status(t.parent, '/family', t.family);
  // Своя школа ещё не известна: не предлагаем вступить туда, где человек уже есть.
  if (mine === undefined) return <Skeleton className="h-40" />;
  if (mine && mine.schoolId === preview.schoolId && (teacherLink ? mine.role !== 'student' : true)) {
    const text = mine.role === 'student' ? t.inSchool(schoolClass(mine.grade, mine.classLetter, lang)) : mine.status === 'pending' ? t.isPending : t.isTeacher;
    return status(text, '/school', t.openSchool);
  }
  if (!teacherLink && profile.role !== 'student') return <p className={lead}>{describeSchoolError('students_only', lang)}</p>;
  // База всё равно откажет: говорим сразу, а не после нажатия.
  const blocked = mine?.role === 'owner' ? 'owner_cannot_switch' : teacherLink && mine?.role === 'student' ? 'leave_first' : null;
  if (blocked) return status(describeSchoolError(blocked, lang), '/school', t.openSchool);

  async function join(form: HTMLFormElement) {
    setChecked(true);
    setError(null);
    const picked = classChosen(choice) ? choice : null;
    if (!teacherLink && !picked) {
      revealFirstError(form);
      return;
    }
    setBusy(true);
    const result = teacherLink ? await joinSchool(code) : await joinSchool(code, picked!.grade, picked!.letter);
    setBusy(false);
    if (!result.ok) {
      setError(describeSchoolError(result.error, lang));
      return;
    }
    writePendingSchoolCode(null);
    setJoined(result.status);
    void reload();
    void refresh(true);
  }

  return (
    <form
      noValidate
      onSubmit={(event) => {
        event.preventDefault();
        void join(event.currentTarget);
      }}
    >
      {mine && <Alert className="mb-5">{t.moving[kind](mine.name)}</Alert>}
      {teacherLink ? (
        <>
          {profile.role === 'student' && <Alert className="mb-5">{t.forTeachers}</Alert>}
          <p className={lead}>{t.teacherText}</p>
        </>
      ) : (
        <ClassPicker value={choice} onChange={setChoice} checked={checked} />
      )}
      {error && (
        <Alert tone="danger" className="mt-5">
          {error}
        </Alert>
      )}
      <Button type="submit" size="lg" variant={teacherLink && profile.role === 'student' ? 'secondary' : 'primary'} loading={busy} className="mt-6 w-full">
        {t.join[kind]}
      </Button>
    </form>
  );
}

function Done({ title, text, children }: { title: string; text: string; children: ReactNode }) {
  const mark = useRef<HTMLSpanElement>(null);
  const heading = useRef<HTMLHeadingElement>(null);
  useEffect(() => {
    heading.current?.focus({ preventScroll: true });
    heading.current?.scrollIntoView({ block: 'center', behavior: smooth() });
    void celebrate(mark.current);
  }, []);
  return (
    <div className="aj-rise">
      <span ref={mark} className="grid h-16 w-16 place-items-center rounded-[22px] bg-ok-soft text-ok">
        <SuccessCheckMark size={34} />
      </span>
      <h2 ref={heading} tabIndex={-1} className="mt-4 text-[24px] font-extrabold leading-tight tracking-[-0.02em] text-ink outline-none">
        {title}
      </h2>
      <p className={`mt-1.5 ${lead}`}>{text}</p>
      <div className="mt-6">{children}</div>
    </div>
  );
}
