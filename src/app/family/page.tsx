'use client';

/**
 * Страница родителя: куда собирается ребёнок и когда закрывается регистрация.
 *
 * Родитель ничего не публикует и не меняет — только смотрит сохранённые
 * ребёнком события со статусом («сохранено → заявка подана → участвовал»)
 * и сроками. Так он узнаёт о дедлайне раньше, чем тот пройдёт, и может
 * напомнить. Ещё одного ребёнка добавляют кодом из его профиля.
 */

import Link from 'next/link';
import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { useSchoolAuth } from '@/lib/supabase/useSchoolAuth';
import { formatParentCode, redeemParentInvite, useFamily, type ChildSave } from '@/lib/supabase/family';
import { describeRoleError, normalizeParentCode } from '@/lib/supabase/roleErrors';
import { EVENT_TYPES, daysLeftUntil, formatEventDate } from '@/lib/events';
import { useLang, type Dict, type Language } from '@/lib/i18n';
import { Badge, Button, ButtonLink, Card, EmptyState, Kicker, Skeleton } from '@/components/ui';
import { Icon } from '@/components/Icon';
import { Avatar } from '@/components/Avatar';

const TEXT: Dict<{
  kicker: string;
  title: string;
  subtitle: string;
  onlyParents: string;
  noChildrenTitle: string;
  noChildrenText: string;
  addTitle: string;
  addHint: string;
  addButton: string;
  adding: string;
  added: (name: string) => string;
  grade: (n: number) => string;
  nothingSaved: string;
  openEvents: string;
  deadline: string;
  closed: string;
  lastDay: string;
  daysLeft: (n: number) => string;
  status: Record<ChildSave['status'], string>;
  unlink: string;
  unlinkConfirm: (name: string) => string;
}> = {
  ru: {
    kicker: 'Для родителей',
    title: 'Куда собираются дети',
    subtitle: 'Сохранённые олимпиады и конкурсы со сроками регистрации. Напомните, пока не поздно.',
    onlyParents: 'Эта страница для аккаунта родителя.',
    noChildrenTitle: 'Пока нет связанных детей',
    noChildrenText: 'Попросите ребёнка открыть «Профиль → Родителям» и создать код. Код действует сутки.',
    addTitle: 'Добавить ребёнка',
    addHint: 'Код из профиля ребёнка: «Профиль → Родителям».',
    addButton: 'Добавить',
    adding: 'Проверяем…',
    added: (name) => `Готово: ${name} теперь в вашем списке.`,
    grade: (n) => `${n} класс`,
    nothingSaved: 'Ребёнок пока ничего не сохранил. Можно вместе посмотреть афишу.',
    openEvents: 'Открыть афишу',
    deadline: 'Регистрация до',
    closed: 'Регистрация закрыта',
    lastDay: 'Сегодня последний день',
    daysLeft: (n) => `Осталось ${n} дн.`,
    status: { saved: 'Сохранено', applied: 'Заявка подана', participated: 'Участвовал' },
    unlink: 'Отвязать',
    unlinkConfirm: (name) => `Отвязать ${name}? Вы перестанете видеть его события; снова связаться можно новым кодом.`,
  },
  kk: {
    kicker: 'Ата-аналарға',
    title: 'Балалар қайда барады',
    subtitle: 'Сақталған олимпиадалар мен байқаулар, тіркелу мерзімдерімен. Кеш болмай тұрып еске салыңыз.',
    onlyParents: 'Бұл бет ата-ана аккаунтына арналған.',
    noChildrenTitle: 'Байланысқан балалар әзірге жоқ',
    noChildrenText: 'Баладан «Профиль → Ата-аналарға» бөлімін ашып, код жасауын сұраңыз. Код бір тәулік жарамды.',
    addTitle: 'Бала қосу',
    addHint: 'Бала профиліндегі код: «Профиль → Ата-аналарға».',
    addButton: 'Қосу',
    adding: 'Тексерілуде…',
    added: (name) => `Дайын: ${name} тізіміңізде.`,
    grade: (n) => `${n}-сынып`,
    nothingSaved: 'Бала әзірге ештеңе сақтамаған. Афишаны бірге қарауға болады.',
    openEvents: 'Афишаны ашу',
    deadline: 'Тіркелу мерзімі',
    closed: 'Тіркелу жабылды',
    lastDay: 'Бүгін соңғы күн',
    daysLeft: (n) => `${n} күн қалды`,
    status: { saved: 'Сақталған', applied: 'Өтінім берілді', participated: 'Қатысты' },
    unlink: 'Ажырату',
    unlinkConfirm: (name) => `${name} ажыратылсын ба? Жаңа кодпен қайта байланысуға болады.`,
  },
  en: {
    kicker: 'For parents',
    title: 'Where your children are heading',
    subtitle: 'Saved olympiads and contests with registration deadlines. Remind them before it is too late.',
    onlyParents: 'This page is for parent accounts.',
    noChildrenTitle: 'No linked children yet',
    noChildrenText: 'Ask your child to open “Profile → For parents” and create a code. It is valid for 24 hours.',
    addTitle: 'Add a child',
    addHint: 'The code from your child’s profile: “Profile → For parents”.',
    addButton: 'Add',
    adding: 'Checking…',
    added: (name) => `Done: ${name} is now on your list.`,
    grade: (n) => `Grade ${n}`,
    nothingSaved: 'Nothing saved yet. You can browse the events together.',
    openEvents: 'Open events',
    deadline: 'Register by',
    closed: 'Registration closed',
    lastDay: 'Today is the last day',
    daysLeft: (n) => `${n} days left`,
    status: { saved: 'Saved', applied: 'Applied', participated: 'Took part' },
    unlink: 'Unlink',
    unlinkConfirm: (name) => `Unlink ${name}? You can link again with a new code.`,
  },
};

const STATUS_TONE: Record<ChildSave['status'], 'neutral' | 'brand' | 'success'> = {
  saved: 'neutral',
  applied: 'brand',
  participated: 'success',
};

function DeadlineLine({ save, lang }: { save: ChildSave; lang: Language }) {
  const t = TEXT[lang];
  const days = daysLeftUntil(save.event.registrationDeadline);
  const when = `${t.deadline} ${formatEventDate(save.event.registrationDeadline, lang)}`;
  if (days < 0) return <span className="text-ink-400">{t.closed}</span>;
  if (days === 0) return <span className="font-semibold text-danger-600">{t.lastDay}</span>;
  return (
    <span className={days <= 3 ? 'font-semibold text-danger-600' : 'text-ink-500'}>
      {when} · {t.daysLeft(days)}
    </span>
  );
}

function AddChildForm({ lang, onAdded }: { lang: Language; onAdded: () => void }) {
  const t = TEXT[lang];
  const [code, setCode] = useState('');
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<{ tone: 'error' | 'success'; text: string } | null>(null);
  const clean = normalizeParentCode(code);

  return (
    <Card>
      <h2 className="text-base font-semibold text-ink-900">{t.addTitle}</h2>
      <p className="mt-1 text-sm text-ink-500">{t.addHint}</p>
      <form
        className="mt-4 flex flex-col gap-2 sm:flex-row"
        onSubmit={async (event) => {
          event.preventDefault();
          setBusy(true);
          setMessage(null);
          const result = await redeemParentInvite(clean);
          setBusy(false);
          if (result.ok) {
            setCode('');
            setMessage({ tone: 'success', text: t.added(result.childName) });
            onAdded();
          } else {
            setMessage({ tone: 'error', text: describeRoleError(result.error) });
          }
        }}
      >
        <input
          value={code}
          onChange={(event) => {
            setCode(event.target.value);
            setMessage(null);
          }}
          placeholder={formatParentCode('7FAFFC61')}
          aria-label={t.addTitle}
          autoComplete="off"
          className="min-w-0 flex-1 rounded-xl border border-ink-200 px-3 py-2.5 font-mono text-base uppercase tracking-widest text-ink-900 outline-none focus-visible:ring-2 focus-visible:ring-brand-500"
        />
        <Button type="submit" disabled={busy || clean.length !== 8}>
          {busy ? t.adding : t.addButton}
        </Button>
      </form>
      {message && (
        <p className={`mt-2 text-sm ${message.tone === 'error' ? 'text-danger-600' : 'text-success-700'}`}>{message.text}</p>
      )}
    </Card>
  );
}

export default function FamilyPage() {
  const lang = useLang();
  const t = TEXT[lang];
  const { profile, loading } = useSchoolAuth();
  const { members, saves, reload, unlink } = useFamily();
  const router = useRouter();
  // Ученику его сторона связи — в профиле: там код для родителя.
  const isStudent = profile?.role === 'student';
  useEffect(() => {
    if (isStudent) router.replace('/profile?tab=family');
  }, [isStudent, router]);

  if (loading || isStudent) return null;

  if (profile?.role !== 'parent') {
    return (
      <div className="mx-auto max-w-3xl px-4 py-16 sm:px-6">
        <EmptyState icon="users" title={t.title} description={t.onlyParents} action={<ButtonLink href="/events">{t.openEvents}</ButtonLink>} />
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-4xl space-y-6 px-4 py-10 sm:px-6">
      <header>
        <Kicker>{t.kicker}</Kicker>
        <h1 className="mt-2 text-3xl font-medium text-ink-900 sm:text-4xl">{t.title}</h1>
        <p className="mt-2 max-w-2xl text-ink-500">{t.subtitle}</p>
      </header>

      {members === null ? (
        <div className="space-y-3">
          <Skeleton className="h-28" />
          <Skeleton className="h-28" />
        </div>
      ) : members.length === 0 ? (
        <EmptyState icon="users" title={t.noChildrenTitle} description={t.noChildrenText} />
      ) : (
        members.map((child) => {
          const list = saves.get(child.id) ?? [];
          return (
            <Card key={child.id} as="section">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div className="flex min-w-0 items-center gap-3">
                  <Avatar name={child.name} colorId={child.avatarColor} size={44} />
                  <div className="min-w-0">
                    <h2 className="truncate text-lg font-semibold text-ink-900">{child.name}</h2>
                    {child.grade && <p className="text-sm text-ink-500">{t.grade(child.grade)}</p>}
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    if (window.confirm(t.unlinkConfirm(child.name))) void unlink(child.id);
                  }}
                  className="tap rounded-lg px-2 py-1 text-sm font-semibold text-ink-500 hover:bg-ink-100 hover:text-ink-800"
                >
                  {t.unlink}
                </button>
              </div>

              {list.length === 0 ? (
                <p className="mt-4 rounded-xl bg-ink-50 p-4 text-sm text-ink-500">
                  {t.nothingSaved}{' '}
                  <Link href="/events" className="font-semibold text-brand-600 hover:underline">
                    {t.openEvents}
                  </Link>
                </p>
              ) : (
                <ul className="mt-4 divide-y divide-ink-100">
                  {list.map((save) => {
                    const type = EVENT_TYPES.find((item) => item.id === save.event.type);
                    return (
                      <li key={save.event.id}>
                        <Link
                          href={`/events/${save.event.id}`}
                          className="flex items-center gap-3 rounded-lg py-3 hover:bg-ink-50 sm:px-2"
                        >
                          <span className="grid h-9 w-9 shrink-0 place-items-center rounded-lg bg-brand-50 text-brand-600">
                            <Icon name={type?.icon ?? 'calendar'} size={18} />
                          </span>
                          <span className="min-w-0 flex-1">
                            <span className="block truncate text-sm font-semibold text-ink-900">{save.event.title}</span>
                            <span className="block text-xs">
                              <DeadlineLine save={save} lang={lang} />
                            </span>
                          </span>
                          <Badge tone={STATUS_TONE[save.status]}>{t.status[save.status]}</Badge>
                        </Link>
                      </li>
                    );
                  })}
                </ul>
              )}
            </Card>
          );
        })
      )}

      <AddChildForm lang={lang} onAdded={reload} />
    </div>
  );
}
