'use client';

/**
 * Раздел «Школа».
 *
 * Сверху визитка, под ней то, что ждёт решения: заявки учителей. Дальше две
 * колонки: слева что происходит (классы и рекомендации), справа приглашение
 * и учителя. На телефоне приглашение открывается кнопкой с визитки; пока в
 * школе никого нет, оно стоит первым, потому что других дел ещё нет.
 *
 * Ученик видит, что ему посоветовали, и может сменить класс или выйти.
 * Без школы платформа тоже работает, об этом сказано прямо.
 */

import { useState, type ReactNode } from 'react';
import { CityArt } from '@/components/city/CityArt';
import { CityBackdrop } from '@/components/city/CityBackdrop';
import { Icon, type IconName } from '@/components/Icon';
import { LoadFailed } from '@/components/LoadFailed';
import { HERO_GLASS, HERO_SOLID } from '@/components/profile/ProfileParts';
import { SupportLink } from '@/components/SupportLink';
import { Button, ButtonLink, EmptyState, Skeleton } from '@/components/ui';
import { confirmAction } from '@/components/ui/Confirm';
import { PageHeader } from '@/components/ui/PageHeader';
import { RollingNumber } from '@/components/ui/RollingNumber';
import { Sheet } from '@/components/ui/Sheet';
import { toast } from '@/components/ui/Toast';
import { revealFirstError } from '@/components/ui/fields';
import { useLang, type Dict } from '@/lib/i18n';
import { pluralEn, pluralRu } from '@/lib/plural';
import { isStaff } from '@/lib/roles';
import { className as schoolClass, describeSchoolError } from '@/lib/schools';
import { usePublishedEvents } from '@/lib/supabase/events';
import { leaveSchool, setMyClass, useMySchool, type MySchool } from '@/lib/supabase/schools';
import { useSchoolAuth } from '@/lib/supabase/useSchoolAuth';
import { ClassPicker, classChosen, type ClassChoice } from './ClassPicker';
import { ConsentPrompt } from './ConsentPrompt';
import { SchoolInvite, SchoolInviteSheet } from './SchoolInvite';
import { CreateSchool, JoinByCode } from './SchoolJoin';
import { SchoolSummary } from './SchoolSummary';
import { SchoolRequests, SchoolTeachers, useSchoolTeachers } from './SchoolTeachers';
import { TeacherPicks, useTeacherPicks } from './TeacherPicks';

const TEXT: Dict<{
  title: string;
  introStudent: string;
  introTeacher: string;
  gains: Record<'student' | 'teacher', { icon: IconName; text: string }[]>;
  teacherAsk: string;
  teacherAskText: string;
  teacherMessage: string;
  parentTitle: string;
  parentText: string;
  parentGo: string;
  owner: string;
  teacher: string;
  asked: string;
  students: (n: number) => string;
  teachers: (n: number) => string;
  invite: string;
  changeClass: string;
  classTitle: string;
  classText: string;
  save: string;
  classSaved: (name: string) => string;
  pendingTitle: string;
  pendingText: string;
  check: string;
  stillPending: string;
  confirmed: string;
  withdraw: string;
  withdrawTitle: string;
  withdrawText: string;
  withdrawn: string;
  noPicks: string;
  noPicksText: string;
  events: string;
  seen: string;
  seenText: string;
  leave: string;
  leaveTitle: (name: string) => string;
  leaveStudent: string;
  leaveTeacher: string;
  left: string;
  move: string;
  remove: string;
  removeTitle: (name: string) => string;
  removeText: string;
  removed: string;
  removeLater: string;
}> = {
  ru: {
    title: 'Школа',
    introStudent: 'Афиша, архив и «Мой путь» работают и без школы. А вместе со школой учитель сможет советовать твоему классу олимпиады.',
    introTeacher: 'Подключите школу, и ученики увидят ваши рекомендации, а вы увидите, сколько человек в классе подали заявки.',
    gains: {
      student: [
        { icon: 'megaphone', text: 'Советы учителя появятся наверху «Моего пути»' },
        { icon: 'calendar', text: 'Сроки, важные для класса, труднее пропустить' },
        { icon: 'lock', text: 'Учителя видят только числа по классам, без имён' },
      ],
      teacher: [
        { icon: 'qr', text: 'Ученики подключаются сами: по ссылке или QR-коду' },
        { icon: 'megaphone', text: 'Олимпиаду можно посоветовать классу, параллели или всей школе' },
        { icon: 'chart', text: 'В сводке видно, сколько учеников сохранили событие и подали заявку' },
      ],
    },
    teacherAsk: 'Вы учитель?',
    teacherAskText: 'Если школа уже подключена, попросите у коллеги учительскую ссылку. Чтобы подключить новую, нужна роль учителя: её выдаёт администратор AltynJol.',
    teacherMessage: 'Здравствуйте! Я учитель, хочу подключить свою школу к AltynJol.',
    parentTitle: 'Школу подключает ребёнок',
    parentText: 'Ученик вводит код школы в своём аккаунте. Сохранённые события и сроки ребёнка видны вам в разделе «Семья».',
    parentGo: 'Открыть «Семью»',
    owner: 'вы владелец школы',
    teacher: 'вы учитель',
    asked: 'заявка учителя отправлена',
    students: (n) => pluralRu(n, 'ученик', 'ученика', 'учеников'),
    teachers: (n) => pluralRu(n, 'учитель', 'учителя', 'учителей'),
    invite: 'Пригласить учеников',
    changeClass: 'Сменить класс',
    classTitle: 'Твой класс',
    classText: 'По нему учитель советует олимпиады, а афиша подбирает события.',
    save: 'Сохранить',
    classSaved: (name) => `Готово: ${name}`,
    pendingTitle: 'Ждём подтверждения',
    pendingText: 'Владелец школы увидит вашу заявку в разделе «Школа» и подтвердит её одним нажатием. После этого здесь появятся сводка по классам и ссылка для учеников.',
    check: 'Проверить',
    stillPending: 'Пока не подтвердили',
    confirmed: 'Вас подтвердили',
    withdraw: 'Отозвать заявку',
    withdrawTitle: 'Отозвать заявку?',
    withdrawText: 'Чтобы попросить снова, понадобится ещё раз открыть учительскую ссылку.',
    withdrawn: 'Заявка отозвана',
    noPicks: 'Учитель пока ничего не посоветовал',
    noPicksText: 'Когда посоветует, событие появится здесь и наверху «Моего пути».',
    events: 'Открыть афишу',
    seen: 'Что видит школа',
    seenText: 'Только числа по классам: сколько учеников сохранили события и подали заявку. Имён, твоих ответов и профиля в сводке нет.',
    leave: 'Выйти из школы',
    leaveTitle: (name) => `Выйти из школы «${name}»?`,
    leaveStudent: 'Рекомендации учителя больше не будут приходить. Сохранённые события, друзья и город останутся.',
    leaveTeacher: 'Сводка и рекомендации станут недоступны. Вернуться можно по учительской ссылке.',
    left: 'Школа отключена',
    move: 'Учишься теперь в другой школе? Открой её ссылку, и ты перейдёшь туда.',
    remove: 'Удалить школу',
    removeTitle: (name) => `Удалить школу «${name}»?`,
    removeText: 'Ссылка, код и плакаты перестанут работать. Восстановить школу будет нельзя.',
    removed: 'Школа удалена',
    removeLater: 'Удалить школу можно, когда в ней не останется учеников и других учителей.',
  },
  kk: {
    title: 'Мектеп',
    introStudent: 'Афиша, мұрағат және «Менің жолым» мектепсіз де жұмыс істейді. Ал мектеппен бірге мұғалім сыныбыңа олимпиада ұсына алады.',
    introTeacher: 'Мектепті қосыңыз: оқушылар сіздің ұсыныстарыңызды көреді, ал сіз сыныпта қанша адам өтінім бергенін көресіз.',
    gains: {
      student: [
        { icon: 'megaphone', text: 'Мұғалімнің кеңесі «Менің жолымның» басында шығады' },
        { icon: 'calendar', text: 'Сыныпқа маңызды мерзімдерді өткізіп алу қиынырақ' },
        { icon: 'lock', text: 'Мұғалімдер тек сынып бойынша сандарды көреді, аттарды емес' },
      ],
      teacher: [
        { icon: 'qr', text: 'Оқушылар сілтеме не QR-код арқылы өздері қосылады' },
        { icon: 'megaphone', text: 'Олимпиаданы сыныпқа, параллельге не бүкіл мектепке ұсынуға болады' },
        { icon: 'chart', text: 'Жиынтықта қанша оқушы іс-шараны сақтап, өтінім бергені көрінеді' },
      ],
    },
    teacherAsk: 'Сіз мұғалімсіз бе?',
    teacherAskText: 'Мектеп қосылған болса, әріптесіңізден мұғалімдерге арналған сілтемені сұраңыз. Жаңасын қосу үшін мұғалім рөлі керек: оны AltynJol әкімшісі береді.',
    teacherMessage: 'Сәлеметсіз бе! Мен мұғаліммін, мектебімді AltynJol-ға қосқым келеді.',
    parentTitle: 'Мектепті бала қосады',
    parentText: 'Оқушы мектеп кодын өз аккаунтында енгізеді. Баланың сақтаған іс-шаралары мен мерзімдері сізге «Отбасы» бөлімінде көрінеді.',
    parentGo: '«Отбасын» ашу',
    owner: 'сіз мектеп иесісіз',
    teacher: 'сіз мұғалімсіз',
    asked: 'мұғалім өтінімі жіберілді',
    students: () => 'оқушы',
    teachers: () => 'мұғалім',
    invite: 'Оқушыларды шақыру',
    changeClass: 'Сыныпты ауыстыру',
    classTitle: 'Сенің сыныбың',
    classText: 'Осы бойынша мұғалім олимпиада ұсынады, ал афиша іс-шара таңдайды.',
    save: 'Сақтау',
    classSaved: (name) => `Дайын: ${name}`,
    pendingTitle: 'Растауды күтіп тұрмыз',
    pendingText: 'Мектеп иесі өтініміңізді «Мектеп» бөлімінен көріп, бір басу арқылы растайды. Содан кейін мұнда сыныптар бойынша жиынтық пен оқушыларға арналған сілтеме шығады.',
    check: 'Тексеру',
    stillPending: 'Әзірге растаған жоқ',
    confirmed: 'Сізді растады',
    withdraw: 'Өтінімді қайтарып алу',
    withdrawTitle: 'Өтінімді қайтарып алу керек пе?',
    withdrawText: 'Қайта сұрау үшін мұғалімдерге арналған сілтемені тағы ашу керек болады.',
    withdrawn: 'Өтінім қайтарылды',
    noPicks: 'Мұғалім әзірге ештеңе ұсынған жоқ',
    noPicksText: 'Ұсынғанда іс-шара осында және «Менің жолымның» басында шығады.',
    events: 'Афишаны ашу',
    seen: 'Мектеп не көреді',
    seenText: 'Тек сынып бойынша сандар: қанша оқушы іс-шара сақтап, өтінім берді. Жиынтықта аттар, жауаптарың және профилің жоқ.',
    leave: 'Мектептен шығу',
    leaveTitle: (name) => `«${name}» мектебінен шығу керек пе?`,
    leaveStudent: 'Мұғалімнің ұсыныстары енді келмейді. Сақталған іс-шаралар, достар және қала қалады.',
    leaveTeacher: 'Жиынтық пен ұсыныстар қолжетімсіз болады. Мұғалімдерге арналған сілтемемен қайта кіруге болады.',
    left: 'Мектеп ажыратылды',
    move: 'Енді басқа мектепте оқисың ба? Оның сілтемесін ашсаң, сол мектепке ауысасың.',
    remove: 'Мектепті жою',
    removeTitle: (name) => `«${name}» мектебін жою керек пе?`,
    removeText: 'Сілтеме, код және плакаттар жұмыс істемейді. Мектепті қалпына келтіру мүмкін болмайды.',
    removed: 'Мектеп жойылды',
    removeLater: 'Мектепті онда оқушылар мен басқа мұғалімдер қалмағанда ғана жоюға болады.',
  },
  en: {
    title: 'School',
    introStudent: 'Events, the archive and “My path” work without a school too. With a school, your teacher can recommend olympiads to your class.',
    introTeacher: 'Connect your school: students will see your recommendations, and you will see how many of them applied.',
    gains: {
      student: [
        { icon: 'megaphone', text: 'Your teacher’s advice appears at the top of “My path”' },
        { icon: 'calendar', text: 'Deadlines that matter to your class are harder to miss' },
        { icon: 'lock', text: 'Teachers see only numbers by class, no names' },
      ],
      teacher: [
        { icon: 'qr', text: 'Students join by themselves with a link or a QR code' },
        { icon: 'megaphone', text: 'Recommend an olympiad to a class, a grade or the whole school' },
        { icon: 'chart', text: 'The summary shows how many students saved an event and applied' },
      ],
    },
    teacherAsk: 'Are you a teacher?',
    teacherAskText: 'If your school is already connected, ask a colleague for the teacher link. To connect a new one you need the teacher role: an AltynJol administrator gives it.',
    teacherMessage: 'Hello! I am a teacher and I would like to connect my school to AltynJol.',
    parentTitle: 'Your child connects the school',
    parentText: 'A student enters the school code in their own account. You can see your child’s saved events and deadlines in Family.',
    parentGo: 'Open Family',
    owner: 'you own this school',
    teacher: 'you are a teacher',
    asked: 'teacher request sent',
    students: (n) => pluralEn(n, 'student', 'students'),
    teachers: (n) => pluralEn(n, 'teacher', 'teachers'),
    invite: 'Invite students',
    changeClass: 'Change class',
    classTitle: 'Your class',
    classText: 'Your teacher recommends olympiads by class, and the events page uses it too.',
    save: 'Save',
    classSaved: (name) => `Done: ${name}`,
    pendingTitle: 'Waiting to be confirmed',
    pendingText: 'The school owner sees your request in the School section and confirms it with one tap. After that you get the class summary and the student link here.',
    check: 'Check again',
    stillPending: 'Not confirmed yet',
    confirmed: 'You have been confirmed',
    withdraw: 'Withdraw the request',
    withdrawTitle: 'Withdraw the request?',
    withdrawText: 'To ask again you will need to open the teacher link once more.',
    withdrawn: 'Request withdrawn',
    noPicks: 'No recommendations from your teacher yet',
    noPicksText: 'When there is one, the event appears here and at the top of “My path”.',
    events: 'Open events',
    seen: 'What the school can see',
    seenText: 'Only numbers by class: how many students saved events and applied. No names, no answers and no profiles.',
    leave: 'Leave the school',
    leaveTitle: (name) => `Leave “${name}”?`,
    leaveStudent: 'You will stop getting your teacher’s recommendations. Saved events, friends and your city stay.',
    leaveTeacher: 'The summary and recommendations will no longer be available. You can come back with the teacher link.',
    left: 'You left the school',
    move: 'Going to another school now? Open its link and you will move there.',
    remove: 'Delete the school',
    removeTitle: (name) => `Delete “${name}”?`,
    removeText: 'The link, the code and the posters will stop working. The school cannot be restored.',
    removed: 'The school was deleted',
    removeLater: 'You can delete the school once no students or other teachers are left in it.',
  },
};

export function SchoolHub() {
  const t = TEXT[useLang()];
  const { profile, refresh } = useSchoolAuth();
  const { school, failed, reload } = useMySchool();

  if (failed) {
    return (
      <>
        <PageHeader title={t.title} className="mb-6" />
        <LoadFailed onRetry={() => void reload()} />
      </>
    );
  }
  if (school === undefined || !profile) return <Loading />;
  if (profile.role === 'parent' || profile.role === 'center') {
    return (
      <>
        <PageHeader title={t.title} className="mb-6" />
        <EmptyState icon="school" title={t.parentTitle} description={t.parentText} action={<ButtonLink href="/family" size="lg">{t.parentGo}</ButtonLink>} />
      </>
    );
  }

  const changed = () => {
    void reload();
    void refresh(true);
  };
  if (!school) return <NoSchool canCreate={profile.role === 'teacher' || isStaff(profile.role)} onChange={changed} />;
  if (school.role === 'student') return <StudentSide school={school} onChange={changed} />;
  if (school.status === 'pending') return <PendingSide school={school} onCheck={reload} onChange={changed} />;
  return <StaffSide school={school} onChange={changed} />;
}

const columns = 'grid grid-cols-1 items-start gap-4 lg:grid-cols-[minmax(0,1fr)_380px]';

function Loading() {
  return (
    <div className="space-y-4">
      <Skeleton className="h-[236px] rounded-[28px]" />
      <div className={columns}>
        <Skeleton className="h-[380px] rounded-[28px]" />
        <Skeleton className="h-[380px] rounded-[28px]" />
      </div>
    </div>
  );
}

/* ------------------------------------------------------------------ */
/*  Визитка                                                            */
/* ------------------------------------------------------------------ */

function Hero({ school, subtitle, children }: { school: MySchool; subtitle: string; children?: ReactNode }) {
  return (
    <section className="relative isolate flex min-h-[216px] flex-col justify-end overflow-hidden rounded-[28px] p-5 text-white sm:p-8 lg:min-h-[236px]">
      <CityBackdrop />
      <div className="flex flex-col gap-6 lg:flex-row lg:items-end lg:justify-between lg:gap-10">
        <div className="min-w-0">
          <h1 className="text-balance text-[32px] leading-[1.05] [overflow-wrap:anywhere] sm:text-[46px]">{school.name}</h1>
          <p className="mt-2 text-pretty text-[15px] font-medium leading-snug text-white/88 first-letter:uppercase">{[school.city, subtitle].filter(Boolean).join(', ')}</p>
        </div>
        {children}
      </div>
    </section>
  );
}

function Figure({ value, label }: { value: number; label: string }) {
  return (
    <div className="flex flex-col-reverse">
      <dt className="mt-1.5 text-[15px] font-medium leading-none text-white/88">{label}</dt>
      <dd className="text-[40px] font-extrabold leading-none tracking-[-0.03em] sm:text-[46px]">
        <RollingNumber value={value} />
      </dd>
    </div>
  );
}

/* ------------------------------------------------------------------ */
/*  Учитель и владелец                                                 */
/* ------------------------------------------------------------------ */

function StaffSide({ school, onChange }: { school: MySchool; onChange: () => void }) {
  const t = TEXT[useLang()];
  const owner = school.role === 'owner';
  const teachers = useSchoolTeachers(owner, onChange);
  const [inviting, setInviting] = useState(false);
  const fresh = school.students === 0;

  return (
    <div className="space-y-4">
      <Hero school={school} subtitle={owner ? t.owner : t.teacher}>
        <div className="flex shrink-0 flex-col gap-5">
          <dl className="flex gap-9">
            <Figure value={school.students} label={t.students(school.students)} />
            <Figure value={school.teachers} label={t.teachers(school.teachers)} />
          </dl>
          {!fresh && (
            <Button size="lg" className={`${HERO_SOLID} lg:!hidden`} onClick={() => setInviting(true)}>
              <Icon name="userPlus" size={20} />
              {t.invite}
            </Button>
          )}
        </div>
      </Hero>
      {owner && <SchoolRequests teachers={teachers} />}
      <div className={columns}>
        {/* Пока учеников нет, на телефоне приглашение идёт раньше сводки. */}
        <div className={`space-y-4 lg:order-2 ${fresh ? '' : 'max-lg:hidden'}`}>
          <SchoolInvite key={`${school.studentCode}-${school.teacherCode ?? ''}`} school={school} onChange={onChange} />
          {owner && <SchoolTeachers school={school} teachers={teachers} className="max-lg:hidden" />}
        </div>
        <SchoolSummary owner={owner} className="lg:order-1" />
        {owner && <SchoolTeachers school={school} teachers={teachers} className="lg:hidden" />}
      </div>
      <Leave school={school} onChange={onChange} />
      <SchoolInviteSheet school={school} onChange={onChange} open={inviting} onClose={() => setInviting(false)} />
    </div>
  );
}

/** Учитель открыл ссылку, владелец ещё не подтвердил. */
function PendingSide({ school, onCheck, onChange }: { school: MySchool; onCheck: () => Promise<MySchool | null | 'failed'>; onChange: () => void }) {
  const t = TEXT[useLang()];
  return (
    <div className="space-y-4">
      <Hero school={school} subtitle={t.asked} />
      <PendingCard onCheck={onCheck} />
      <Leave school={school} onChange={onChange} />
    </div>
  );
}

/** «Ждём подтверждения»: та же карточка стоит и на главной учителя. */
export function PendingCard({ onCheck }: { onCheck: () => Promise<MySchool | null | 'failed'> }) {
  const lang = useLang();
  const t = TEXT[lang];
  const [checking, setChecking] = useState(false);

  async function check() {
    setChecking(true);
    const result = await onCheck();
    setChecking(false);
    if (result === 'failed') toast.error(describeSchoolError(undefined, lang));
    else if (result?.status === 'active') toast(t.confirmed, { icon: 'userCheck' });
    else if (result) toast.info(t.stillPending, { icon: 'clock' });
  }

  return (
    <section className="aj-rise flex flex-col gap-5 rounded-[28px] bg-surface p-5 sm:p-7 md:flex-row md:items-center">
      <span className="grid h-14 w-14 shrink-0 place-items-center rounded-[18px] bg-gold-soft text-gold-ink">
        <Icon name="clock" size={26} />
      </span>
      <div className="min-w-0 flex-1">
        <h2 className="text-[21px] font-extrabold leading-tight tracking-[-0.02em] text-ink">{t.pendingTitle}</h2>
        <p className="mt-1.5 max-w-[62ch] text-pretty text-[15px] leading-snug text-ink-2">{t.pendingText}</p>
      </div>
      <Button size="lg" variant="soft" loading={checking} onClick={() => void check()} className="shrink-0">
        {t.check}
      </Button>
    </section>
  );
}

/* ------------------------------------------------------------------ */
/*  Ученик                                                             */
/* ------------------------------------------------------------------ */

function StudentSide({ school, onChange }: { school: MySchool; onChange: () => void }) {
  const lang = useLang();
  const t = TEXT[lang];
  const picks = useTeacherPicks(usePublishedEvents());
  const [editing, setEditing] = useState(false);

  return (
    <div className="space-y-4">
      <Hero school={school} subtitle={schoolClass(school.grade, school.classLetter, lang)}>
        <Button size="lg" className={`${HERO_GLASS} shrink-0 self-start lg:self-auto`} onClick={() => setEditing(true)}>
          <Icon name="edit" size={19} />
          {t.changeClass}
        </Button>
      </Hero>
      <ConsentPrompt className="" />
      <div className={columns}>
        <div className="min-w-0 pt-2">
          <TeacherPicks
            picks={picks}
            lang={lang}
            empty={
              <section className="flex flex-col items-start gap-4 rounded-[28px] bg-surface p-5 sm:p-7">
                <div>
                  <h2 className="text-[21px] font-extrabold leading-tight tracking-[-0.02em] text-ink">{t.noPicks}</h2>
                  <p className="mt-1.5 max-w-[52ch] text-pretty text-[15px] leading-snug text-ink-2">{t.noPicksText}</p>
                </div>
                <ButtonLink href="/events" variant="soft">
                  {t.events}
                </ButtonLink>
              </section>
            }
          />
        </div>
        <section className="rounded-[28px] bg-surface p-5 sm:p-6 lg:mt-2">
          <h2 className="flex items-center gap-2.5 text-lg font-extrabold leading-tight tracking-[-0.01em] text-ink">
            <Icon name="lock" size={20} className="shrink-0 text-brand-ink" />
            {t.seen}
          </h2>
          <p className="mt-2 text-pretty text-[15px] leading-snug text-ink-2">{t.seenText}</p>
        </section>
      </div>
      <Leave school={school} onChange={onChange} />
      <ClassSheet school={school} open={editing} onClose={() => setEditing(false)} onSaved={onChange} />
    </div>
  );
}

function ClassSheet({ school, open, onClose, onSaved }: { school: MySchool; open: boolean; onClose: () => void; onSaved: () => void }) {
  const t = TEXT[useLang()];
  return (
    <Sheet open={open} onClose={onClose} title={t.classTitle} description={t.classText}>
      <ClassForm school={school} onClose={onClose} onSaved={onSaved} />
    </Sheet>
  );
}

function ClassForm({ school, onClose, onSaved }: { school: MySchool; onClose: () => void; onSaved: () => void }) {
  const lang = useLang();
  const t = TEXT[lang];
  const [choice, setChoice] = useState<ClassChoice>({ grade: school.grade, letter: school.classLetter });
  const [checked, setChecked] = useState(false);
  const [busy, setBusy] = useState(false);

  async function save(form: HTMLFormElement) {
    setChecked(true);
    if (!classChosen(choice)) {
      revealFirstError(form);
      return;
    }
    if (choice.grade === school.grade && choice.letter === school.classLetter) {
      onClose();
      return;
    }
    setBusy(true);
    const result = await setMyClass(choice.grade, choice.letter);
    setBusy(false);
    if (!result.ok) {
      toast.error(describeSchoolError(result.error, lang));
      return;
    }
    toast(t.classSaved(schoolClass(choice.grade, choice.letter, lang)), { icon: 'school' });
    onSaved();
    onClose();
  }

  return (
    <form
      noValidate
      onSubmit={(event) => {
        event.preventDefault();
        void save(event.currentTarget);
      }}
    >
      <ClassPicker value={choice} onChange={setChoice} checked={checked} />
      <Button type="submit" size="lg" loading={busy} className="mt-6 w-full">
        {t.save}
      </Button>
    </form>
  );
}

/* ------------------------------------------------------------------ */
/*  Школы нет                                                          */
/* ------------------------------------------------------------------ */

function NoSchool({ canCreate, onChange }: { canCreate: boolean; onChange: () => void }) {
  const t = TEXT[useLang()];
  const who = canCreate ? 'teacher' : 'student';
  return (
    <>
      <PageHeader title={t.title} text={canCreate ? t.introTeacher : t.introStudent} className="mb-6" />
      <div className={columns}>
        <div className="space-y-4">
          {canCreate && (
            <CreateSchool
              onDone={() => {
                onChange();
                // Дальше начинается другой экран: визитка школы и приглашение.
                window.scrollTo({ top: 0, behavior: 'instant' });
              }}
            />
          )}
          <JoinByCode teacher={canCreate} />
          {!canCreate && (
            <section className="flex flex-col items-start gap-4 px-2 py-2 sm:px-3">
              <div>
                <h2 className="text-lg font-extrabold leading-tight tracking-[-0.01em] text-ink">{t.teacherAsk}</h2>
                <p className="mt-1.5 max-w-[62ch] text-pretty text-[15px] leading-snug text-ink-2">{t.teacherAskText}</p>
              </div>
              <SupportLink message={t.teacherMessage} className="!bg-surface" />
            </section>
          )}
        </div>
        <section className="overflow-hidden rounded-[28px] bg-surface max-lg:order-first">
          <CityArt shot="d00" className="aspect-[5/2] w-full lg:aspect-[8/5]" />
          <ul className="space-y-1 p-3 sm:p-4">
            {t.gains[who].map((gain) => (
              <li key={gain.icon} className="flex items-start gap-3 rounded-[18px] p-2">
                <span className="grid h-10 w-10 shrink-0 place-items-center rounded-[14px] bg-surface-2 text-ink">
                  <Icon name={gain.icon} size={19} />
                </span>
                <span className="flex min-h-10 flex-col justify-center text-pretty text-[15px] font-semibold leading-snug text-ink">{gain.text}</span>
              </li>
            ))}
          </ul>
        </section>
      </div>
    </>
  );
}

/* ------------------------------------------------------------------ */
/*  Выход                                                              */
/* ------------------------------------------------------------------ */

/** Опасное действие одно и внизу; если оно пока невозможно, вместо кнопки причина. */
function Leave({ school, onChange }: { school: MySchool; onChange: () => void }) {
  const lang = useLang();
  const t = TEXT[lang];
  const [busy, setBusy] = useState(false);
  const owner = school.role === 'owner';
  const pending = school.status === 'pending';
  if (owner && (school.students > 0 || school.teachers > 1 || school.pendingTeachers)) {
    return <p className="px-3 pt-2 text-pretty text-sm leading-snug text-ink-3">{t.removeLater}</p>;
  }

  const words = owner
    ? { action: t.remove, title: t.removeTitle(school.name), text: t.removeText, done: t.removed }
    : pending
      ? { action: t.withdraw, title: t.withdrawTitle, text: t.withdrawText, done: t.withdrawn }
      : { action: t.leave, title: t.leaveTitle(school.name), text: school.role === 'student' ? t.leaveStudent : t.leaveTeacher, done: t.left };

  async function leave() {
    if (!(await confirmAction({ title: words.title, text: words.text, confirm: words.action, tone: 'danger', icon: owner ? 'trash' : 'logout' }))) return;
    setBusy(true);
    const result = await leaveSchool();
    setBusy(false);
    if (!result.ok) {
      toast.error(describeSchoolError(result.error, lang));
      return;
    }
    toast(words.done);
    onChange();
  }

  return (
    <div className="flex flex-col items-start gap-1 pt-1 sm:flex-row sm:items-center sm:gap-4">
      <Button variant="ghost" loading={busy} onClick={() => void leave()} className="!text-hot hover:!bg-hot-soft">
        <Icon name={owner ? 'trash' : 'logout'} size={19} />
        {words.action}
      </Button>
      {school.role === 'student' && <p className="px-3 text-pretty text-sm leading-snug text-ink-3 sm:px-0">{t.move}</p>}
    </div>
  );
}
