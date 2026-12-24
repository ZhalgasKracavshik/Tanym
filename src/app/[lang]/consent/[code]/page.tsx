'use client';

/**
 * Согласие родителя: /consent/<код>.
 *
 * Ребёнок пересылает ссылку маме или папе. Аккаунт родителю не нужен:
 * он читает, что именно мы храним и кто это видит, пишет своё имя и
 * подтверждает. consent_preview и confirm_consent открыты гостю; код живёт
 * неделю и после подтверждения стирается.
 *
 * Списки ниже повторяют то, что лежит в базе, и страницу «Данные» (/privacy).
 */

import { use, useEffect, useRef, useState, type FormEvent, type ReactNode } from 'react';
import { Icon, type IconName } from '@/components/Icon';
import { LoadFailed } from '@/components/LoadFailed';
import { SuccessCheckMark } from '@/components/SuccessCheckMark';
import { SupportLink } from '@/components/SupportLink';
import { Alert, Button, ButtonLink, EmptyState, Skeleton } from '@/components/ui';
import { CheckRow, TextField, revealFirstError } from '@/components/ui/fields';
import { useLang, type Dict } from '@/lib/i18n';
import Link from '@/lib/navigation';
import { className as schoolClass, consentUrl, describeSchoolError, isSchoolCode, normalizeSchoolCode } from '@/lib/schools';
import { shareLink } from '@/lib/share';
import { SITE_URL } from '@/lib/site';
import { confirmConsent, fetchConsentPreview, type ConsentPreview } from '@/lib/supabase/schools';
import { useSchoolAuth } from '@/lib/supabase/useSchoolAuth';

interface Fact {
  icon: IconName;
  text: string;
}

const TEXT: Dict<{
  title: (name: string) => string;
  lead: string;
  stored: string;
  storedList: Fact[];
  seen: string;
  seenList: Fact[];
  more: string;
  name: string;
  namePlaceholder: string;
  agree: string;
  agreeError: string;
  confirm: string;
  revoke: string;
  revokeMessage: string;
  done: string;
  doneText: (name: string) => string;
  account: string;
  accountText: string;
  broken: string;
  brokenText: string;
  aboutSite: string;
  student: string;
  studentText: string;
  share: string;
  shareTitle: string;
  copied: string;
}> = {
  ru: {
    title: (name) => `${name} просит вашего согласия`,
    lead: 'Ребёнок пользуется AltynJol. Это афиша олимпиад, конкурсов и курсов для школьников с напоминаниями о сроках, бесплатная.',
    stored: 'Что мы храним',
    storedList: [
      { icon: 'user', text: 'Имя, почту, класс и школу' },
      { icon: 'calendar', text: 'Какие события ребёнок сохранил и куда отметил заявку' },
      { icon: 'image', text: 'То, что ребёнок добавил сам: фото, рассказ о себе, достижения' },
    ],
    seen: 'Кто это видит',
    seenList: [
      { icon: 'users', text: 'Профиль видят друзья, остальные ученики только имя, класс и интересы' },
      { icon: 'school', text: 'Учителя видят числа по классам, без имён' },
      { icon: 'lock', text: 'Данные не продаём, рекламу не показываем' },
    ],
    more: 'Подробно о данных',
    name: 'Ваше имя',
    namePlaceholder: 'Айгуль Серикова',
    agree: 'Я родитель или законный представитель ребёнка и разрешаю обрабатывать эти данные',
    agreeError: 'Отметьте галочку, чтобы подтвердить согласие.',
    confirm: 'Подтвердить согласие',
    revoke: 'Согласие можно отозвать в любой момент: мы удалим аккаунт ребёнка вместе с данными.',
    revokeMessage: 'Здравствуйте! Хочу отозвать согласие и удалить аккаунт ребёнка в AltynJol.',
    done: 'Спасибо, согласие записано',
    doneText: (name) => `Больше ничего делать не нужно. ${name} увидит это в приложении.`,
    account: 'Создать аккаунт родителя',
    accountText: 'Хотите видеть, какие олимпиады выбрал ребёнок и когда сроки? Для этого есть аккаунт родителя, код подключения покажет ребёнок.',
    broken: 'Ссылка больше не действует',
    brokenText: 'Если вы уже подтвердили согласие, всё в порядке, второй раз не нужно. Если нет, попросите ребёнка прислать новую ссылку: каждая работает неделю.',
    aboutSite: 'Что такое AltynJol',
    student: 'Эта ссылка для родителя',
    studentText: 'Перешли её маме или папе: согласие даёт взрослый, со своего телефона. Аккаунт для этого не нужен.',
    share: 'Отправить родителю',
    shareTitle: 'Согласие родителя для AltynJol',
    copied: 'Ссылка скопирована',
  },
  kk: {
    title: (name) => `${name} келісіміңізді сұрайды`,
    lead: 'Балаңыз AltynJol қолданады. Бұл мерзімдер туралы ескертетін, оқушыларға арналған олимпиадалар, байқаулар мен курстардың тегін афишасы.',
    stored: 'Біз не сақтаймыз',
    storedList: [
      { icon: 'user', text: 'Аты, поштасы, сыныбы және мектебі' },
      { icon: 'calendar', text: 'Бала қандай іс-шараларды сақтап, қайда өтінім бергенін белгілегені' },
      { icon: 'image', text: 'Баланың өзі қосқаны: фото, өзі туралы әңгіме, жетістіктер' },
    ],
    seen: 'Мұны кім көреді',
    seenList: [
      { icon: 'users', text: 'Профильді достары көреді, басқа оқушылар тек атын, сыныбын және қызығушылықтарын' },
      { icon: 'school', text: 'Мұғалімдер сынып бойынша сандарды көреді, аттарды емес' },
      { icon: 'lock', text: 'Деректерді сатпаймыз, жарнама көрсетпейміз' },
    ],
    more: 'Деректер туралы толық',
    name: 'Сіздің атыңыз',
    namePlaceholder: 'Айгүл Серікова',
    agree: 'Мен баланың ата-анасымын немесе заңды өкілімін және осы деректерді өңдеуге рұқсат беремін',
    agreeError: 'Келісімді растау үшін белгіні қойыңыз.',
    confirm: 'Келісімді растау',
    revoke: 'Келісімді кез келген уақытта қайтарып алуға болады: баланың аккаунтын деректерімен бірге жоямыз.',
    revokeMessage: 'Сәлеметсіз бе! Келісімімді қайтарып алып, баламның AltynJol аккаунтын жойғым келеді.',
    done: 'Рақмет, келісім жазылды',
    doneText: (name) => `Басқа ештеңе істеудің қажеті жоқ. ${name} мұны қосымшада көреді.`,
    account: 'Ата-ана аккаунтын ашу',
    accountText: 'Балаңыз қай олимпиаданы таңдағанын және мерзімдерін көргіңіз келе ме? Ол үшін ата-ана аккаунты бар, қосылу кодын балаңыз көрсетеді.',
    broken: 'Сілтеме енді жұмыс істемейді',
    brokenText: 'Келісімді растап қойған болсаңыз, бәрі дұрыс, екінші рет қажет емес. Растамаған болсаңыз, баладан жаңа сілтеме жіберуін сұраңыз: әрқайсысы бір апта жұмыс істейді.',
    aboutSite: 'AltynJol деген не',
    student: 'Бұл сілтеме ата-анаға арналған',
    studentText: 'Оны анаңа не әкеңе жібер: келісімді ересек адам өз телефонынан береді. Ол үшін аккаунт қажет емес.',
    share: 'Ата-анаға жіберу',
    shareTitle: 'AltynJol үшін ата-ана келісімі',
    copied: 'Сілтеме көшірілді',
  },
  en: {
    title: (name) => `${name} is asking for your consent`,
    lead: 'Your child uses AltynJol. It is a free listing of olympiads, contests and courses for school students with deadline reminders.',
    stored: 'What we store',
    storedList: [
      { icon: 'user', text: 'Name, email, class and school' },
      { icon: 'calendar', text: 'Which events your child saved and marked as applied' },
      { icon: 'image', text: 'What your child added: photos, a bio, achievements' },
    ],
    seen: 'Who can see it',
    seenList: [
      { icon: 'users', text: 'Friends see the profile, other students see only the name, grade and interests' },
      { icon: 'school', text: 'Teachers see numbers by class, no names' },
      { icon: 'lock', text: 'We do not sell data and we show no ads' },
    ],
    more: 'More about data',
    name: 'Your name',
    namePlaceholder: 'Aigul Serikova',
    agree: 'I am the child’s parent or legal guardian and I allow this data to be processed',
    agreeError: 'Tick the box to give your consent.',
    confirm: 'Give consent',
    revoke: 'You can withdraw your consent at any time: we will delete the child’s account together with the data.',
    revokeMessage: 'Hello! I would like to withdraw my consent and delete my child’s AltynJol account.',
    done: 'Thank you, your consent is saved',
    doneText: (name) => `There is nothing else to do. ${name} will see it in the app.`,
    account: 'Create a parent account',
    accountText: 'Would you like to see which olympiads your child picked and when the deadlines are? There is a parent account for that, and your child has the connection code.',
    broken: 'This link no longer works',
    brokenText: 'If you have already given consent, everything is fine and you do not need to do it again. If not, ask your child for a new link: each one works for a week.',
    aboutSite: 'What is AltynJol',
    student: 'This link is for a parent',
    studentText: 'Forward it to your mum or dad: an adult gives consent from their own phone. They do not need an account.',
    share: 'Send to a parent',
    shareTitle: 'Parent consent for AltynJol',
    copied: 'Link copied',
  },
};

export default function ConsentPage({ params }: { params: Promise<{ code: string }> }) {
  const { code: rawCode } = use(params);
  const code = normalizeSchoolCode(rawCode);
  const lang = useLang();
  const t = TEXT[lang];
  const { profile, loading } = useSchoolAuth();
  const [preview, setPreview] = useState<ConsentPreview | null | undefined | 'failed'>(isSchoolCode(code) ? undefined : null);
  const [attempt, setAttempt] = useState(0);
  const [done, setDone] = useState(false);

  useEffect(() => {
    if (!isSchoolCode(code)) return;
    let cancelled = false;
    void fetchConsentPreview(code).then((result) => {
      if (!cancelled) setPreview(result);
    });
    return () => {
      cancelled = true;
    };
  }, [code, attempt]);

  if (preview === undefined || loading) {
    return (
      <Page>
        <Skeleton className="h-12 w-4/5" />
        <Skeleton className="mt-5 h-[420px] rounded-[28px]" />
      </Page>
    );
  }
  if (preview === 'failed') {
    return (
      <Page>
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
      <Page>
        <EmptyState
          as="h1"
          icon="link"
          title={t.broken}
          description={t.brokenText}
          action={
            <ButtonLink href="/" variant="soft" size="lg">
              {t.aboutSite}
            </ButtonLink>
          }
        />
      </Page>
    );
  }
  if (done || preview.confirmed) return <Thanks name={preview.childName} fresh={done} />;

  return (
    <Page>
      <h1 className="text-balance text-[34px] leading-[1.04] text-ink [overflow-wrap:anywhere] sm:text-[46px]">{t.title(preview.childName)}</h1>
      <p className="mt-3 text-[15px] font-semibold text-brand-ink empty:hidden">
        {[schoolClass(preview.grade, null, lang), preview.schoolName].filter(Boolean).join(', ')}
      </p>
      <p className="mt-2 max-w-[60ch] text-pretty text-[16px] leading-relaxed text-ink-2">{t.lead}</p>

      <div className="mt-7 grid grid-cols-1 gap-x-8 gap-y-7 sm:grid-cols-2">
        <Facts title={t.stored} items={t.storedList} />
        <Facts title={t.seen} items={t.seenList} />
      </div>
      <Link href="/privacy" className="tap mt-5 inline-block text-[15px] font-bold text-brand-ink hover:underline">
        {t.more}
      </Link>

      {profile?.role === 'student' ? (
        <section className="mt-7 rounded-[28px] bg-surface p-5 sm:p-7">
          <h2 className="text-[21px] font-extrabold leading-tight tracking-[-0.02em] text-ink">{t.student}</h2>
          <p className="mt-1.5 text-pretty text-[15px] leading-snug text-ink-2">{t.studentText}</p>
          <Button size="lg" className="mt-5 w-full sm:w-auto" onClick={() => void shareLink({ url: consentUrl(SITE_URL, code), title: t.shareTitle, copied: t.copied })}>
            <Icon name="share" size={19} />
            {t.share}
          </Button>
        </section>
      ) : (
        <ConsentForm code={code} onDone={() => setDone(true)} />
      )}
      <div className="mt-5 flex flex-col items-start gap-3 px-1">
        <p className="text-pretty text-sm leading-snug text-ink-3">{t.revoke}</p>
        <SupportLink message={t.revokeMessage} className="!bg-surface" />
      </div>
    </Page>
  );
}

function Page({ children }: { children: ReactNode }) {
  return <div className="mx-auto w-full max-w-[760px] px-4 py-6 sm:px-6 sm:py-12">{children}</div>;
}

function Facts({ title, items }: { title: string; items: Fact[] }) {
  return (
    <section>
      <h2 className="text-lg font-extrabold leading-tight tracking-[-0.01em] text-ink">{title}</h2>
      <ul className="mt-3 space-y-3">
        {items.map((item) => (
          <li key={item.icon} className="flex items-start gap-3">
            <span className="grid h-10 w-10 shrink-0 place-items-center rounded-[14px] bg-surface text-brand-ink">
              <Icon name={item.icon} size={19} />
            </span>
            <span className="flex min-h-10 flex-col justify-center text-pretty text-[15px] leading-snug text-ink-2">{item.text}</span>
          </li>
        ))}
      </ul>
    </section>
  );
}

function ConsentForm({ code, onDone }: { code: string; onDone: () => void }) {
  const lang = useLang();
  const t = TEXT[lang];
  const [name, setName] = useState('');
  const [agree, setAgree] = useState(false);
  const [checked, setChecked] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const short = name.trim().replace(/\s+/g, ' ').length < 2;

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setChecked(true);
    setError(null);
    if (short || !agree) {
      revealFirstError(event.currentTarget);
      return;
    }
    setBusy(true);
    const result = await confirmConsent(code, name);
    setBusy(false);
    if (result.ok) onDone();
    else setError(describeSchoolError(result.error, lang));
  }

  return (
    <form noValidate onSubmit={(event) => void submit(event)} className="mt-7 rounded-[28px] bg-surface p-5 sm:p-7">
      <TextField
        label={t.name}
        value={name}
        onChange={setName}
        error={checked && short ? describeSchoolError('bad_parent_name', lang) : null}
        placeholder={t.namePlaceholder}
        maxLength={80}
        autoComplete="name"
        autoCapitalize="words"
      />
      <CheckRow checked={agree} onChange={setAgree} error={checked && !agree} className="mt-3">
        {t.agree}
        {checked && !agree && (
          <span role="alert" className="aj-rise mt-1 block text-sm font-semibold text-hot">
            {t.agreeError}
          </span>
        )}
      </CheckRow>
      {error && (
        <Alert tone="danger" className="mt-3">
          {error}
        </Alert>
      )}
      <Button type="submit" size="lg" loading={busy} className="mt-4 w-full">
        {t.confirm}
      </Button>
    </form>
  );
}

function Thanks({ name, fresh }: { name: string; fresh: boolean }) {
  const t = TEXT[useLang()];
  const heading = useRef<HTMLHeadingElement>(null);
  useEffect(() => {
    if (!fresh) return;
    window.scrollTo({ top: 0 });
    heading.current?.focus({ preventScroll: true });
  }, [fresh]);
  return (
    <Page>
      <section className="aj-rise flex flex-col items-center rounded-[28px] bg-surface px-6 py-12 text-center sm:py-14">
        <span className="grid h-20 w-20 place-items-center rounded-[28px] bg-ok-soft text-ok">
          <SuccessCheckMark size={42} />
        </span>
        <h1 ref={heading} tabIndex={-1} className="mt-6 text-balance text-[28px] leading-tight text-ink outline-none sm:text-[34px]">
          {t.done}
        </h1>
        <p className="mt-2 max-w-md text-pretty text-[16px] leading-relaxed text-ink-2">{t.doneText(name)}</p>
      </section>
      <section className="mt-4 flex flex-col gap-4 rounded-[28px] bg-surface p-5 sm:flex-row sm:items-center sm:p-7">
        <p className="min-w-0 flex-1 text-pretty text-[15px] leading-snug text-ink-2">{t.accountText}</p>
        <ButtonLink href="/register?role=parent" variant="soft" size="lg" className="shrink-0">
          {t.account}
        </ButtonLink>
      </section>
      <div className="mt-5 flex flex-col items-start gap-3 px-1">
        <p className="text-pretty text-sm leading-snug text-ink-3">{t.revoke}</p>
        <SupportLink message={t.revokeMessage} className="!bg-surface" />
      </div>
    </Page>
  );
}
