'use client';

/**
 * Люди: кто есть на сайте и с какой ролью.
 *
 * Роль меняет функция admin_set_role в базе, а не UPDATE: право писать в
 * колонку role не выдано никому из вошедших, иначе ученик сделал бы себя
 * админом одной строкой в консоли. Функция сама проверяет, что её вызвал
 * администратор с кодом, и не снимает роль с последнего из них.
 *
 * Удаления здесь нет: вместе с учеником пропали бы его портфолио и записи,
 * а нужно почти всегда другое.
 */

import { Suspense, useCallback, useEffect, useMemo, useRef, useState, type CSSProperties } from 'react';
import { Avatar } from '@/components/Avatar';
import { Icon, type IconName } from '@/components/Icon';
import { LoadFailed } from '@/components/LoadFailed';
import { useStore } from '@/components/StoreProvider';
import { Badge, Button, EmptyState, Skeleton } from '@/components/ui';
import { CopyIconButton } from '@/components/ui/CopyButton';
import { Choices, Segmented } from '@/components/ui/Segmented';
import { SearchField } from '@/components/ui/fields';
import { Sheet } from '@/components/ui/Sheet';
import { toast } from '@/components/ui/Toast';
import { dateFormat } from '@/lib/dateFormat';
import type { Dict, Language } from '@/lib/i18n';
import { useSearchParams } from '@/lib/navigation';
import { pluralEn, pluralRu } from '@/lib/plural';
import { ASSIGNABLE_ROLES, ROLE_LABELS, isStaff, type SchoolRole } from '@/lib/roles';
import { smooth } from '@/lib/scroll';
import { finder } from '@/lib/search';
import { avatarPhotoUrl } from '@/lib/supabase/avatarPhoto';
import { createClient } from '@/lib/supabase/client';
import { useSchoolAuth } from '@/lib/supabase/useSchoolAuth';
import { AdminShell, agoText, capital, personLine, setAddress, useSearchText } from '../parts';

type Assignable = (typeof ASSIGNABLE_ROLES)[number];

/** Порядок фильтров: сначала те, кого больше. */
const ROLES: readonly SchoolRole[] = ['student', 'parent', 'teacher', 'moderator', 'admin', 'center'];
const ROLE_ICON: Record<Assignable, IconName> = { student: 'backpack', teacher: 'cap', moderator: 'shieldCheck', admin: 'settings' };
const PAGE = 50;

interface Person {
  id: string;
  name: string | null;
  email: string | null;
  role: SchoolRole;
  grade: number | null;
  avatar_color: string | null;
  avatar_photo_path: string | null;
  created_at: string;
}

interface Text {
  title: string;
  summary: (total: number, fresh: number) => string;
  search: string;
  filter: string;
  all: string;
  roles: Record<SchoolRole, string>;
  noName: string;
  you: string;
  joined: (ago: string) => string;
  joinedOn: (date: string) => string;
  sheet: string;
  copyEmail: string;
  role: string;
  about: Record<Assignable, string>;
  mfa: string;
  make: Record<Assignable, string>;
  chooseOther: string;
  /** Почему эту роль поменять нельзя. */
  own: string;
  parent: string;
  center: string;
  close: string;
  changed: (name: string, role: string) => string;
  undo: string;
  errors: { mfa: string; last: string; other: string };
  nothing: string;
  nothingText: string;
  reset: string;
  more: (n: number) => string;
}

const TEXT: Dict<Text> = {
  ru: {
    title: 'Люди',
    summary: (total, fresh) => `${total} ${pluralRu(total, 'человек', 'человека', 'человек')} на сайте${fresh ? `, ${fresh} ${pluralRu(fresh, 'пришёл', 'пришли', 'пришли')} за неделю` : ''}`,
    search: 'Имя или почта',
    filter: 'Роль',
    all: 'Все',
    roles: { student: 'Ученики', parent: 'Родители', teacher: 'Учителя', moderator: 'Модераторы', admin: 'Админы', center: 'Центры' },
    noName: 'Без имени',
    you: 'это вы',
    joined: (ago) => `Регистрация ${ago}`,
    joinedOn: (date) => `Регистрация ${date}`,
    sheet: 'Роль и доступ',
    copyEmail: 'Скопировать почту',
    role: 'Роль',
    about: {
      student: 'Сохраняет события, решает задания, собирает портфолио.',
      teacher: 'Предлагает события и материалы, ведёт классы своей школы.',
      moderator: 'Проверяет заявки, правит и удаляет публикации.',
      admin: 'Всё, что модератор. Ещё видит почты, подтверждает достижения и раздаёт роли.',
    },
    mfa: 'Для входа в админку понадобится код из приложения вроде Google Authenticator.',
    make: { student: 'Сделать учеником', teacher: 'Сделать учителем', moderator: 'Сделать модератором', admin: 'Сделать админом' },
    chooseOther: 'Выберите другую роль',
    own: 'Свою роль изменить нельзя: так можно потерять доступ к админке. Это сделает другой администратор.',
    parent: 'Родитель связан с ребёнком по коду, поэтому роль здесь не меняется.',
    center: 'Кабинеты центров закрыты, эту роль больше не выдают.',
    close: 'Понятно',
    changed: (name, role) => `${name}: теперь ${role}`,
    undo: 'Вернуть',
    errors: {
      mfa: 'Нужен код из приложения. Обновите страницу и введите его.',
      last: 'Это последний администратор. Сначала назначьте ещё одного.',
      other: 'Роль не изменилась. Попробуйте ещё раз.',
    },
    nothing: 'Никого не нашлось',
    nothingText: 'Проверьте имя или попробуйте почту.',
    reset: 'Показать всех',
    more: (n) => `Показать ещё ${n}`,
  },
  kk: {
    title: 'Адамдар',
    summary: (total, fresh) => `Сайтта ${total} адам${fresh ? `, бір аптада ${fresh} адам қосылды` : ''}`,
    search: 'Аты немесе поштасы',
    filter: 'Рөлі',
    all: 'Бәрі',
    roles: { student: 'Оқушылар', parent: 'Ата-аналар', teacher: 'Мұғалімдер', moderator: 'Модераторлар', admin: 'Әкімшілер', center: 'Орталықтар' },
    noName: 'Аты жоқ',
    you: 'бұл сіз',
    joined: (ago) => `${capital(ago)} тіркелген`,
    joinedOn: (date) => `Тіркелген күні: ${date}`,
    sheet: 'Рөлі мен рұқсаты',
    copyEmail: 'Поштаны көшіру',
    role: 'Рөлі',
    about: {
      student: 'Іс-шараларды сақтайды, тапсырма шығарады, портфолио жинайды.',
      teacher: 'Іс-шаралар мен материалдар ұсынады, мектебінің сыныптарын жүргізеді.',
      moderator: 'Өтінімдерді тексереді, жарияланымдарды түзетеді және өшіреді.',
      admin: 'Модератордың бәрін істейді. Поштаны көреді, жетістіктерді растайды және рөл береді.',
    },
    mfa: 'Админкаға кіру үшін Google Authenticator сияқты қолданбадағы код керек болады.',
    make: { student: 'Оқушы ету', teacher: 'Мұғалім ету', moderator: 'Модератор ету', admin: 'Әкімші ету' },
    chooseOther: 'Басқа рөлді таңдаңыз',
    own: 'Өз рөліңізді өзгертуге болмайды: админкаға кіре алмай қалуыңыз мүмкін. Мұны басқа әкімші жасайды.',
    parent: 'Ата-ана баласымен код арқылы байланысқан, сондықтан рөлі мұнда өзгермейді.',
    center: 'Орталықтардың кабинеттері жабық, бұл рөл енді берілмейді.',
    close: 'Түсінікті',
    changed: (name, role) => `${name}: енді ${role}`,
    undo: 'Қайтару',
    errors: {
      mfa: 'Қолданбадағы код керек. Бетті жаңартып, кодты енгізіңіз.',
      last: 'Бұл соңғы әкімші. Алдымен тағы біреуін тағайындаңыз.',
      other: 'Рөл өзгерген жоқ. Қайталап көріңіз.',
    },
    nothing: 'Ешкім табылмады',
    nothingText: 'Атын тексеріңіз немесе поштасын жазып көріңіз.',
    reset: 'Бәрін көрсету',
    more: (n) => `Тағы ${n} көрсету`,
  },
  en: {
    title: 'People',
    summary: (total, fresh) => `${total} ${pluralEn(total, 'person', 'people')} on the site${fresh ? `, ${fresh} joined this week` : ''}`,
    search: 'Name or email',
    filter: 'Role',
    all: 'Everyone',
    roles: { student: 'Students', parent: 'Parents', teacher: 'Teachers', moderator: 'Moderators', admin: 'Admins', center: 'Centres' },
    noName: 'No name',
    you: 'you',
    joined: (ago) => `Joined ${ago}`,
    joinedOn: (date) => `Joined on ${date}`,
    sheet: 'Role and access',
    copyEmail: 'Copy email',
    role: 'Role',
    about: {
      student: 'Saves events, solves tasks, builds a portfolio.',
      teacher: 'Suggests events and materials, runs classes at their school.',
      moderator: 'Reviews submissions, edits and deletes posts.',
      admin: 'Everything a moderator can do. Also sees emails, confirms achievements and assigns roles.',
    },
    mfa: 'Opening admin will require a code from an app such as Google Authenticator.',
    make: { student: 'Make student', teacher: 'Make teacher', moderator: 'Make moderator', admin: 'Make admin' },
    chooseOther: 'Choose another role',
    own: 'You cannot change your own role: you could lose access to admin. Another administrator can do it.',
    parent: 'A parent is linked to their child by a code, so the role is not changed here.',
    center: 'Centre accounts are closed and this role is no longer given out.',
    close: 'Got it',
    changed: (name, role) => `${name}: now ${role}`,
    undo: 'Undo',
    errors: {
      mfa: 'A code from your authenticator app is needed. Refresh the page and enter it.',
      last: 'This is the last administrator. Appoint another one first.',
      other: 'The role did not change. Try again.',
    },
    nothing: 'Nobody found',
    nothingText: 'Check the name or try the email.',
    reset: 'Show everyone',
    more: (n) => `Show ${n} more`,
  },
};

const canChange = (role: SchoolRole): role is Assignable => (ASSIGNABLE_ROLES as readonly string[]).includes(role);

/*
  Список отдаёт функция admin_list_users, а не select: в профилях нет почты,
  а без неё двух тёзок не различить. Без кода из приложения она возвращает
  пустой список, а пустым он не бывает: сам администратор в нём всегда есть.
*/
async function loadPeople(): Promise<Person[]> {
  const { data, error } = await createClient().rpc('admin_list_users');
  if (error) throw new Error(error.message);
  const people = (data ?? []) as Person[];
  if (people.length === 0) throw new Error('admin_list_users: empty');
  return people.sort((a, b) => b.created_at.localeCompare(a.created_at));
}

export default function AdminUsersPage() {
  return (
    <Suspense fallback={null}>
      <People />
    </Suspense>
  );
}

function People() {
  const lang = useStore().state.language;
  const t = TEXT[lang];
  const { profile } = useSchoolAuth();
  const admin = profile?.role === 'admin';
  const [people, setPeople] = useState<Person[] | null>(null);
  const [failed, setFailed] = useState(false);

  const load = useCallback(
    () =>
      loadPeople().then(
        (next) => {
          setPeople(next);
          setFailed(false);
        },
        (error) => {
          console.error('admin people:', error);
          setFailed(true);
        },
      ),
    [],
  );
  useEffect(() => {
    if (admin) void load();
  }, [admin, load]);

  const [weekAgo] = useState(() => new Date(Date.now() - 7 * 86_400_000).toISOString());
  const fresh = people?.filter((person) => person.created_at >= weekAgo).length ?? 0;

  return (
    <AdminShell adminOnly title={t.title} text={people ? t.summary(people.length, fresh) : '\u00a0'}>
      {(me) => (people ? <List people={people} setPeople={setPeople} myId={me.id} t={t} lang={lang} /> : failed ? <LoadFailed onRetry={() => void load()} /> : <Loading />)}
    </AdminShell>
  );
}

function List({
  people,
  setPeople,
  myId,
  t,
  lang,
}: {
  people: Person[];
  setPeople: (update: (current: Person[] | null) => Person[] | null) => void;
  myId: string;
  t: Text;
  lang: Language;
}) {
  const search = useSearchParams();
  const [text, setText] = useSearchText();
  const [limit, setLimit] = useState(PAGE);
  const [openId, setOpenId] = useState<string | null>(null);

  const needle = text.trim();
  const found = useMemo(() => {
    const find = finder(needle);
    return needle ? people.filter((person) => find([person.name, person.email, ROLE_LABELS[person.role]?.[lang]]) > 0) : people;
  }, [people, needle, lang]);
  const roles = ROLES.filter((role) => people.some((person) => person.role === role));
  const role = roles.find((entry) => entry === search.get('role')) ?? 'all';
  const shown = role === 'all' ? found : found.filter((person) => person.role === role);

  // Пока шторка уезжает, в ней остаётся закрытый человек.
  const opened = people.find((person) => person.id === openId) ?? null;
  const [last, setLast] = useState(opened);
  if (opened && opened !== last) setLast(opened);

  async function setRole(person: Person, next: Assignable, undoable = true): Promise<boolean> {
    const { error } = await createClient().rpc('admin_set_role', { target_id: person.id, new_role: next });
    if (error) {
      console.error('admin role:', error.message);
      toast.error(/mfa_required/.test(error.message) ? t.errors.mfa : /последнего администратора/.test(error.message) ? t.errors.last : t.errors.other, { duration: 8000 });
      return false;
    }
    setPeople((current) => current && current.map((entry) => (entry.id === person.id ? { ...entry, role: next } : entry)));
    const before = person.role;
    toast(
      t.changed(person.name || t.noName, ROLE_LABELS[next][lang].toLocaleLowerCase()),
      undoable && canChange(before) ? { action: { label: t.undo, onClick: () => void setRole({ ...person, role: next }, before, false) } } : undefined,
    );
    return true;
  }

  return (
    <>
      <div className="flex flex-col-reverse gap-3 lg:flex-row lg:items-center lg:justify-between lg:gap-6">
        <Segmented
          tabs
          label={t.filter}
          value={role}
          onChange={(value) => {
            setAddress({ role: value === 'all' ? null : value });
            setLimit(PAGE);
          }}
          options={[
            { value: 'all' as const, label: t.all, count: found.length },
            ...roles.map((entry) => ({ value: entry, label: t.roles[entry], count: found.filter((person) => person.role === entry).length })),
          ]}
          className="min-w-0 !bg-surface"
        />
        <SearchField
          value={text}
          onChange={(value) => {
            setText(value);
            setLimit(PAGE);
          }}
          label={t.search}
          className="lg:w-[360px] lg:shrink-0"
        />
      </div>

      <div className="mt-4 lg:mt-5">
        {shown.length === 0 ? (
          <EmptyState
            icon="search"
            title={t.nothing}
            description={t.nothingText}
            action={
              <Button
                size="lg"
                variant="soft"
                onClick={() => {
                  setText('');
                  setAddress({ role: null });
                }}
              >
                {t.reset}
              </Button>
            }
          />
        ) : (
          <ul key={role} className="rounded-[28px] bg-surface p-2">
            {shown.slice(0, limit).map((person, index) => (
              <li key={person.id} className="aj-rise" style={{ '--i': Math.min(index, 8) } as CSSProperties}>
                <PersonRow person={person} me={person.id === myId} t={t} lang={lang} onOpen={() => setOpenId(person.id)} />
              </li>
            ))}
          </ul>
        )}
      </div>

      {shown.length > limit && (
        <div className="mt-6 flex justify-center">
          <Button size="lg" variant="secondary" className="!bg-surface hover:!bg-brand-soft" onClick={() => setLimit((value) => value + PAGE)}>
            {t.more(Math.min(PAGE, shown.length - limit))}
          </Button>
        </div>
      )}

      {last && <PersonSheet key={last.id} person={last} me={last.id === myId} open={opened !== null} onClose={() => setOpenId(null)} setRole={setRole} t={t} lang={lang} />}
    </>
  );
}

function RoleText({ person, lang }: { person: Person; lang: Language }) {
  // Доступ к чужим данным видно сразу, остальные роли обычным текстом.
  return isStaff(person.role) ? <Badge tone="brand">{ROLE_LABELS[person.role][lang]}</Badge> : <>{personLine(person.role, person.grade, lang)}</>;
}

function PersonRow({ person, me, t, lang, onOpen }: { person: Person; me: boolean; t: Text; lang: Language; onOpen: () => void }) {
  return (
    <button
      type="button"
      onClick={onOpen}
      className="flex w-full items-center gap-3.5 rounded-[20px] p-2.5 pr-3 text-left outline-none [--press:.985] hover:bg-surface-2 focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-brand"
    >
      <Avatar name={person.name || t.noName} colorId={person.avatar_color} photoUrl={avatarPhotoUrl(person.avatar_photo_path)} size={48} />
      <span className="min-w-0 flex-1 lg:grid lg:grid-cols-[minmax(0,2fr)_minmax(0,1fr)_minmax(0,1fr)] lg:items-center lg:gap-6">
        <span className="block min-w-0">
          <span className="flex min-w-0 items-baseline gap-2">
            <span className="truncate text-[15.5px] font-bold leading-snug text-ink">{person.name || t.noName}</span>
            {me && <span className="shrink-0 text-[14px] font-semibold text-brand-ink">{t.you}</span>}
          </span>
          <span className="block truncate text-[14px] leading-snug text-ink-3">{person.email}</span>
        </span>
        <span className="block text-[14px] leading-snug text-ink-2 max-lg:mt-1">
          <RoleText person={person} lang={lang} />
        </span>
        <span className="block text-[14px] leading-snug text-ink-3 max-lg:hidden">{t.joined(agoText(person.created_at, lang))}</span>
      </span>
      <Icon name="chevron-right" size={18} className="shrink-0 text-ink-3" />
    </button>
  );
}

function PersonSheet({
  person,
  me,
  open,
  onClose,
  setRole,
  t,
  lang,
}: {
  person: Person;
  me: boolean;
  open: boolean;
  onClose: () => void;
  setRole: (person: Person, role: Assignable) => Promise<boolean>;
  t: Text;
  lang: Language;
}) {
  const [chosen, setChosen] = useState<Assignable | null>(null);
  const [busy, setBusy] = useState(false);
  // Закрыли, не сохранив: в следующий раз выбор начинается с настоящей роли.
  const [wasOpen, setWasOpen] = useState(open);
  if (open !== wasOpen) {
    setWasOpen(open);
    if (open) setChosen(null);
  }

  const fixed = me ? t.own : person.role === 'parent' ? t.parent : canChange(person.role) ? null : t.center;
  const role = chosen ?? (canChange(person.role) ? person.role : 'student');
  const changed = role !== person.role;
  // Подпись над кнопкой забирает высоту у списка: выбранная роль остаётся на виду.
  const body = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (changed) body.current?.querySelector('[aria-checked="true"]')?.scrollIntoView({ block: 'nearest', behavior: smooth() });
  }, [changed, role]);

  const joined = dateFormat(lang, { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'Asia/Almaty' }).format(new Date(person.created_at));

  async function save() {
    setBusy(true);
    const ok = await setRole(person, role);
    setBusy(false);
    if (ok) onClose();
  }

  return (
    <Sheet
      open={open}
      onClose={onClose}
      title={t.sheet}
      width={560}
      footer={
        fixed ? (
          <Button size="lg" variant="soft" className="w-full" onClick={onClose}>
            {t.close}
          </Button>
        ) : (
          <>
            {changed && isStaff(role) && (
              <p className="aj-rise mb-4 flex items-start gap-3 text-pretty text-[14.5px] leading-snug text-ink-2">
                <Icon name="lock" size={19} className="shrink-0 text-gold-ink" />
                {t.mfa}
              </p>
            )}
            <Button size="lg" className="w-full" disabled={!changed} loading={busy} onClick={() => void save()}>
              {changed ? t.make[role] : t.chooseOther}
            </Button>
          </>
        )
      }
    >
      <div className="flex items-center gap-4">
        <Avatar name={person.name || t.noName} colorId={person.avatar_color} photoUrl={avatarPhotoUrl(person.avatar_photo_path)} size={64} />
        <div className="min-w-0 flex-1">
          <p className="text-[19px] font-extrabold leading-tight tracking-[-0.015em] text-ink [overflow-wrap:anywhere]">{person.name || t.noName}</p>
          <p className="mt-1 text-[14px] leading-snug text-ink-3">{personLine(person.role, person.grade, lang)}</p>
          <p className="text-[14px] leading-snug text-ink-3">{t.joinedOn(joined)}</p>
        </div>
      </div>

      {person.email && (
        <div className="mt-4 flex items-center gap-2 rounded-2xl bg-surface-2 py-1.5 pl-4 pr-1.5">
          <p className="min-w-0 flex-1 text-[15px] font-semibold leading-snug text-ink [overflow-wrap:anywhere]">{person.email}</p>
          <CopyIconButton value={person.email} label={t.copyEmail} />
        </div>
      )}

      <div ref={body} className="mt-6">
        {fixed ? (
          <p className="flex items-start gap-3 text-pretty text-[15px] leading-snug text-ink-2">
            <Icon name="info" size={20} className="shrink-0 text-brand-ink" />
            {fixed}
          </p>
        ) : (
          <Choices
            label={t.role}
            value={role}
            onChange={setChosen}
            options={ASSIGNABLE_ROLES.map((value) => ({ value, icon: ROLE_ICON[value], label: ROLE_LABELS[value][lang], text: t.about[value] }))}
            className="sm:grid-cols-2"
            rows
          />
        )}
      </div>
    </Sheet>
  );
}

function Loading() {
  return (
    <div aria-hidden>
      <Skeleton className="h-[52px] w-full max-w-[560px] !rounded-[18px]" />
      <div className="mt-4 rounded-[28px] bg-surface p-2 lg:mt-5">
        {[0, 1, 2, 3, 4, 5].map((row) => (
          <div key={row} className="flex items-center gap-3.5 p-2.5">
            <Skeleton className="h-12 w-12 shrink-0 !rounded-full" />
            <div className="min-w-0 flex-1 space-y-2">
              <Skeleton className="h-4 w-2/5" />
              <Skeleton className="h-3.5 w-1/3" />
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
