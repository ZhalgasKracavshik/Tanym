'use client';

/**
 * Настройки по разделам, как в Linear и GitHub.
 *
 * ПК: слева меню разделов, справа текущий раздел, у каждого свой адрес
 * (/settings/notifications и т. д.). Телефон: /settings — список разделов,
 * раздел открывается отдельным экраном со стрелкой назад.
 *
 * Сюда переехало то, что раньше было вкладкой «Настройки» внутри профиля:
 * пароль, язык, уведомления, выход — плюс тема, семья и приватность.
 */

import Link from 'next/link';
import { useState } from 'react';
import { useStore } from '@/components/StoreProvider';
import { useSchoolAuth } from '@/lib/supabase/useSchoolAuth';
import { useFamily } from '@/lib/supabase/family';
import { avatarPhotoUrl } from '@/lib/supabase/avatarPhoto';
import { checkNewPassword, MIN_PASSWORD_LENGTH } from '@/lib/security/password';
import { LANGUAGES } from '@/lib/i18n-shared';
import type { ThemeChoice } from '@/lib/theme';
import { useThemeChoice } from '@/components/Switches';
import { isStaff } from '@/lib/roles';
import { SITE_NAME } from '@/lib/site';
import { Avatar } from '@/components/Avatar';
import { Icon, type IconName } from '@/components/Icon';
import { ParentLinkCard } from '@/components/ParentLinkCard';
import { PasswordField, SubmitButton } from '@/components/auth-ui';
import { useProfileSave } from '@/components/profile/useProfileSave';
import { Skeleton } from '@/components/ui';
import { SchoolSettings } from '@/components/school/SchoolSettings';

import type { SettingsSection } from './sections';

export const SECTIONS: { id: SettingsSection; title: string; icon: IconName; lead: string }[] = [
  { id: 'account', title: 'Аккаунт', icon: 'user', lead: 'Почта и данные входа.' },
  { id: 'security', title: 'Безопасность', icon: 'lock', lead: 'Пароль и вход в аккаунт.' },
  { id: 'notifications', title: 'Уведомления', icon: 'bell', lead: 'Пишем только по делу: о сроках событий, которые ты сохранил.' },
  { id: 'look', title: 'Язык и вид', icon: 'palette', lead: 'Тема оформления и язык интерфейса.' },
  { id: 'family', title: 'Семья', icon: 'users', lead: 'Код для родителя и связанные аккаунты.' },
  { id: 'school', title: 'Школа', icon: 'school', lead: 'Необязательно: платформа работает и без школы.' },
  { id: 'privacy', title: 'Приватность и данные', icon: 'shield', lead: 'Кто что видит и как устроены данные.' },
];

const rowCard = 'overflow-hidden rounded-[var(--radius-card)] border border-line bg-surface';

export function SettingsView({ section }: { section: SettingsSection | null }) {
  const { state } = useStore();
  const { profile, email, loading, signOut } = useSchoolAuth();
  const family = useFamily();
  const [theme] = useThemeChoice();

  if (loading || !profile) {
    return (
      <div className="mx-auto max-w-5xl space-y-3 px-4 py-6 sm:px-6">
        <Skeleton className="h-10 w-48" />
        <Skeleton className="h-64 w-full" />
      </div>
    );
  }

  const photo = state.profile?.avatarPhotoUrl || avatarPhotoUrl(profile.avatar_photo_path);
  /*
    Раздел «Семья» есть только у ученика и родителя. Ссылка /profile?tab=family
    вела туда любую роль, и учитель видел кнопку «Создать код», которая не
    могла сработать.
  */
  const familyAllowed = profile.role === 'student' || profile.role === 'parent';
  const current = SECTIONS.find((item) => item.id === section && (item.id !== 'family' || familyAllowed)) ?? null;
  const familyHint =
    family.members === null ? '' : family.members.length === 0 ? 'никого' : `${family.members.length}`;
  const hints: Partial<Record<SettingsSection, string>> = {
    notifications: profile.notify_learning === false ? 'выключены' : 'за 7 и 1 день',
    look: `${state.language.toUpperCase()} · ${themeLabel(theme)}`,
    family: familyHint,
  };
  const visibleSections = SECTIONS.filter(
    (item) =>
      (item.id !== 'family' || profile.role === 'student' || profile.role === 'parent') &&
      (item.id !== 'school' || (profile.role !== 'parent' && profile.role !== 'center')),
  );

  const logout = (
    <button
      type="button"
      onClick={() => void signOut()}
      className="flex w-full items-center gap-3 rounded-[var(--radius-control)] px-3 py-2.5 text-sm font-semibold text-hot hover:bg-hot-soft"
    >
      <Icon name="logout" size={17} />
      Выйти
    </button>
  );

  return (
    <div className="mx-auto max-w-5xl px-4 py-5 sm:px-6 lg:py-8">
      {/* Телефон: на /settings — список, на разделе — заголовок со стрелкой. */}
      <header className={`items-center gap-3 ${current ? 'flex lg:hidden' : 'hidden'}`}>
        <Link
          href="/settings"
          aria-label="Все настройки"
          className="flex h-10 w-10 items-center justify-center rounded-[var(--radius-control)] border border-line bg-surface text-ink-2"
        >
          <Icon name="arrow-left" size={18} />
        </Link>
        <h1 className="text-xl font-bold text-ink-900">{current?.title}</h1>
      </header>
      <h1 className={`text-[28px] font-bold tracking-[-0.02em] text-ink-900 ${current ? 'hidden lg:block' : ''}`}>Настройки</h1>

      <div className="mt-5 lg:grid lg:grid-cols-[220px_minmax(0,1fr)] lg:items-start lg:gap-8">
        {/* --- Меню разделов (ПК) --- */}
        <nav className="hidden lg:block" aria-label="Разделы настроек">
          <ul className="space-y-0.5">
            {visibleSections.map((item) => {
              const active = (current?.id ?? 'account') === item.id;
              return (
                <li key={item.id}>
                  <Link
                    href={`/settings/${item.id}`}
                    aria-current={active ? 'page' : undefined}
                    className={`flex items-center gap-2.5 rounded-[var(--radius-control)] px-3 py-2 text-sm ${
                      active ? 'bg-surface font-semibold text-ink-900 shadow-[var(--shadow-1)]' : 'text-ink-2 hover:bg-surface-2 hover:text-ink-900'
                    }`}
                  >
                    <Icon name={item.icon} size={16} className="text-ink-3" />
                    {item.title}
                  </Link>
                </li>
              );
            })}
          </ul>
          <div className="mt-4 border-t border-line pt-3">{logout}</div>
        </nav>

        {/* --- Список разделов (телефон, /settings) --- */}
        {!current && (
          <div className="space-y-3 lg:hidden">
            <Link href="/profile" className={`${rowCard} flex items-center gap-3 p-3`}>
              <Avatar name={profile.name} colorId={profile.avatar_color} photoUrl={photo} size={44} />
              <span className="min-w-0 flex-1">
                <span className="block truncate font-semibold text-ink-900">{profile.name}</span>
                <span className="block truncate text-sm text-ink-3">{email}</span>
              </span>
              <Icon name="chevron-right" size={18} className="text-ink-3" />
            </Link>
            {[visibleSections.slice(2, 5), [visibleSections[0], visibleSections[1], ...visibleSections.slice(5)]].map((group, index) => (
              <ul key={index} className={`${rowCard} divide-y divide-line`}>
                {group.map((item) => (
                  <li key={item.id}>
                    <Link href={`/settings/${item.id}`} className="flex items-center gap-3 px-3 py-3.5">
                      <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-surface-2 text-ink-2">
                        <Icon name={item.icon} size={16} />
                      </span>
                      <span className="flex-1 text-[15px] font-medium text-ink-900">{item.title}</span>
                      {hints[item.id] && <span className="text-xs text-ink-3">{hints[item.id]}</span>}
                      <Icon name="chevron-right" size={16} className="text-ink-3" />
                    </Link>
                  </li>
                ))}
              </ul>
            ))}
            <div className={rowCard}>{logout}</div>
            <p className="text-center text-xs text-ink-3">{SITE_NAME}</p>
          </div>
        )}

        {/* --- Раздел --- */}
        <div className={current ? '' : 'hidden lg:block'}>
          <SectionBody id={current?.id ?? 'account'} />
        </div>
      </div>
    </div>
  );
}

function themeLabel(choice: ThemeChoice): string {
  return choice === 'light' ? 'светлая' : choice === 'dark' ? 'тёмная' : 'системная';
}

function SectionBody({ id }: { id: SettingsSection }) {
  const meta = SECTIONS.find((item) => item.id === id)!;
  return (
    <section>
      <p className="hidden font-mono text-[11px] text-ink-3 lg:block">/settings/{id}</p>
      <h2 className="hidden text-xl font-bold text-ink-900 lg:block">{meta.title}</h2>
      <p className="mb-4 text-sm text-ink-3 lg:mt-0.5">{meta.lead}</p>
      {id === 'account' && <AccountSection />}
      {id === 'security' && <SecuritySection />}
      {id === 'notifications' && <NotificationsSection />}
      {id === 'look' && <LookSection />}
      {id === 'family' && <FamilySection />}
      {id === 'school' && <SchoolSettings />}
      {id === 'privacy' && <PrivacySection />}
    </section>
  );
}

/* ------------------------------------------------------------------ */

function Row({ icon, title, hint, children }: { icon: IconName; title: string; hint?: string; children?: React.ReactNode }) {
  return (
    <div className="flex items-center gap-3 p-4">
      <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-[10px] bg-surface-2 text-ink-2">
        <Icon name={icon} size={17} />
      </span>
      <div className="min-w-0 flex-1">
        <p className="text-sm font-semibold text-ink-900">{title}</p>
        {hint && <p className="mt-0.5 text-xs leading-relaxed text-ink-3">{hint}</p>}
      </div>
      {children}
    </div>
  );
}

function Switch({ checked, onChange, label }: { checked: boolean; onChange: (value: boolean) => void; label: string }) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={label}
      onClick={() => onChange(!checked)}
      className={`relative h-6 w-10 shrink-0 rounded-full transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-500 ${
        checked ? 'bg-brand' : 'bg-line-2'
      }`}
    >
      <span className={`absolute left-0.5 top-0.5 h-5 w-5 rounded-full bg-white shadow-sm transition-transform ${checked ? 'translate-x-4' : ''}`} />
    </button>
  );
}

function SavedNote({ error, savedAt }: { error: string | null; savedAt: number }) {
  if (error) return <p className="mt-3 text-sm font-semibold text-hot">{error}</p>;
  return (
    <p className="mt-3 flex items-center gap-1.5 text-xs text-ink-3">
      <Icon name="check" size={13} className={savedAt ? 'text-ok' : ''} />
      Изменения сохраняются сразу
    </p>
  );
}

function AccountSection() {
  const { profile, email, emailConfirmed } = useSchoolAuth();
  return (
    <div className={`${rowCard} divide-y divide-line`}>
      <Row icon="mail" title="Почта" hint={email ?? 'Не указана'}>
        <span className={`text-xs font-semibold ${emailConfirmed ? 'text-ok' : 'text-gold-ink'}`}>
          {emailConfirmed ? 'подтверждена' : 'не подтверждена'}
        </span>
      </Row>
      <Row icon="user" title="Имя, фото и контакты" hint="Меняются на странице редактирования профиля.">
        <Link href="/profile/edit" className="text-sm font-semibold text-brand-ink hover:underline">
          Изменить
        </Link>
      </Row>
      {profile && (
        <Row icon="shieldCheck" title="Роль" hint={isStaff(profile.role) ? 'Вход в панель модерации — с кодом 2FA.' : undefined}>
          <span className="text-sm text-ink-2">
            {
              { student: 'Ученик', parent: 'Родитель', teacher: 'Учитель', moderator: 'Модератор', admin: 'Админ', center: 'Центр' }[
                profile.role
              ]
            }
          </span>
        </Row>
      )}
    </div>
  );
}

function SecuritySection() {
  const { state } = useStore();
  const { email, updatePassword } = useSchoolAuth();
  const [password, setPassword] = useState('');
  const [status, setStatus] = useState<'idle' | 'loading' | 'success'>('idle');
  const [error, setError] = useState<string | null>(null);

  async function change() {
    setError(null);
    setStatus('loading');
    const issue = await checkNewPassword(password, state.language, email ?? '');
    if (issue) {
      setStatus('idle');
      setError(issue);
      return;
    }
    const result = await updatePassword(password);
    if (!result.ok) {
      setStatus('idle');
      setError(result.error ?? 'Не удалось сменить пароль.');
      return;
    }
    setStatus('success');
    setPassword('');
  }

  return (
    <div className={`${rowCard} p-4 sm:p-5`}>
      <h3 className="text-sm font-semibold text-ink-900">Новый пароль</h3>
      <p className="mt-0.5 text-xs text-ink-3">Старый перестанет работать сразу на всех устройствах.</p>
      <div className="mt-3 max-w-md space-y-3">
        <PasswordField
          label="Новый пароль"
          autoComplete="new-password"
          placeholder={`Не менее ${MIN_PASSWORD_LENGTH} символов`}
          value={password}
          onChange={(event) => {
            setPassword(event.target.value);
            // Новый ввод — новая попытка: кнопка не должна остаться на «Готово».
            if (status === 'success') setStatus('idle');
          }}
        />
        {error && <p className="text-xs font-semibold text-hot">{error}</p>}
        <SubmitButton type="button" onClick={change} loading={status === 'loading'} success={status === 'success'}>
          Обновить пароль
        </SubmitButton>
      </div>
    </div>
  );
}

function NotificationsSection() {
  const { profile, email } = useSchoolAuth();
  const { save, error, savedAt } = useProfileSave();
  const [learning, setLearning] = useState(profile?.notify_learning !== false);
  const [digest, setDigest] = useState(profile?.notify_digest !== false);
  const student = profile?.role === 'student';

  return (
    <div>
      <div className={`${rowCard} divide-y divide-line`}>
        <Row
          icon="mail"
          title="Письма о дедлайнах"
          hint={`На ${email ?? 'почту'} — по сохранённым событиям, пока ты не отметил «Заявка подана». За 7 дней и за 1 день до конца регистрации.`}
        >
          <Switch
            label="Письма о дедлайнах"
            checked={learning}
            onChange={async (value) => {
              setLearning(value);
              if (!(await save({ notifyLearning: value }))) setLearning(!value);
            }}
          />
        </Row>
        {student && (
          <Row
            icon="calendar"
            title="Дайджест по понедельникам"
            hint="В 09:00 по Астане: что закрывается в ближайшие две недели и что открылось для твоего класса."
          >
            <Switch
              label="Дайджест по понедельникам"
              checked={digest}
              onChange={async (value) => {
                setDigest(value);
                if (!(await save({ notifyDigest: value }))) setDigest(!value);
              }}
            />
          </Row>
        )}
      </div>
      <SavedNote error={error} savedAt={savedAt} />
    </div>
  );
}

function LookSection() {
  const { state, setLanguage } = useStore();
  const [theme, setTheme] = useThemeChoice();
  const options: { id: ThemeChoice; title: string; icon: IconName }[] = [
    { id: 'light', title: 'Светлая', icon: 'sun' },
    { id: 'dark', title: 'Тёмная', icon: 'moon' },
    { id: 'system', title: 'Как в системе', icon: 'monitor' },
  ];
  const languageNames: Record<string, string> = { ru: 'Русский', kk: 'Қазақша', en: 'English' };
  const languageHints: Record<string, string> = { ru: '', kk: 'Казахский', en: 'Английский' };

  return (
    <div className="space-y-5">
      <div>
        <p className="mb-2 text-[11px] font-semibold uppercase tracking-[0.12em] text-ink-3">Тема</p>
        <div className="grid grid-cols-3 gap-2.5 sm:max-w-lg">
          {options.map((option) => (
            <button
              key={option.id}
              type="button"
              aria-pressed={theme === option.id}
              onClick={() => setTheme(option.id)}
              className="text-left"
            >
              <ThemePreview kind={option.id} active={theme === option.id} />
              <span className={`mt-1.5 flex items-center gap-1 text-xs font-semibold ${theme === option.id ? 'text-brand-ink' : 'text-ink-2'}`}>
                <Icon name={option.icon} size={13} />
                {option.title}
              </span>
            </button>
          ))}
        </div>
      </div>

      <div>
        <p className="mb-2 text-[11px] font-semibold uppercase tracking-[0.12em] text-ink-3">Язык интерфейса</p>
        <ul className={`${rowCard} divide-y divide-line sm:max-w-lg`}>
          {LANGUAGES.map((item) => (
            <li key={item.id}>
              <button type="button" onClick={() => setLanguage(item.id)} className="flex w-full items-center gap-3 px-4 py-3 text-left">
                <span className="min-w-0 flex-1">
                  <span className="block text-sm font-semibold text-ink-900">{languageNames[item.id]}</span>
                  {languageHints[item.id] && <span className="block text-xs text-ink-3">{languageHints[item.id]}</span>}
                </span>
                <span
                  className={`flex h-5 w-5 items-center justify-center rounded-full border ${
                    state.language === item.id ? 'border-brand bg-brand text-on-brand' : 'border-line-2'
                  }`}
                >
                  {state.language === item.id && <Icon name="check" size={12} />}
                </span>
              </button>
            </li>
          ))}
        </ul>
      </div>
    </div>
  );
}

/** Мини-экран в выборе темы: светлый, тёмный или пополам. */
function ThemePreview({ kind, active }: { kind: ThemeChoice; active: boolean }) {
  const light = { bg: '#efeef5', card: '#fafafd', line: '#dddbe8', hero: '#1f1b4e' };
  const dark = { bg: '#0d0c18', card: '#161526', line: '#2a2842', hero: '#1c1946' };
  const pane = (c: typeof light) => (
    <div className="flex h-full flex-col gap-1 p-1.5" style={{ background: c.bg }}>
      <div className="h-5 rounded" style={{ background: c.hero }} />
      <div className="h-2 rounded" style={{ background: c.card, border: `1px solid ${c.line}` }} />
      <div className="h-2 rounded" style={{ background: c.card, border: `1px solid ${c.line}` }} />
      <div className="mt-auto h-1.5 w-1/2 rounded" style={{ background: '#6860f2' }} />
    </div>
  );
  return (
    <div className={`h-20 overflow-hidden rounded-xl ${active ? 'ring-2 ring-brand ring-offset-2 ring-offset-[var(--bg)]' : 'ring-1 ring-line'}`}>
      {kind === 'light' && pane(light)}
      {kind === 'dark' && pane(dark)}
      {kind === 'system' && (
        <div className="grid h-full grid-cols-2">
          {pane(light)}
          {pane(dark)}
        </div>
      )}
    </div>
  );
}

function FamilySection() {
  const { profile } = useSchoolAuth();
  if (profile?.role === 'parent') {
    return (
      <Link href="/family" className={`${rowCard} flex items-center gap-3 p-4`}>
        <span className="flex h-9 w-9 items-center justify-center rounded-[10px] bg-brand-soft text-brand-ink">
          <Icon name="users" size={17} />
        </span>
        <span className="flex-1">
          <span className="block text-sm font-semibold text-ink-900">Дети</span>
          <span className="block text-xs text-ink-3">Связанные дети, их события и добавление по коду</span>
        </span>
        <Icon name="chevron-right" size={16} className="text-ink-3" />
      </Link>
    );
  }
  return <ParentLinkCard />;
}

function PrivacySection() {
  const { profile } = useSchoolAuth();
  const { save, error, savedAt } = useProfileSave();
  const student = profile?.role === 'student';
  const [discoverable, setDiscoverable] = useState(profile?.discoverable !== false);
  const [eventsToFriends, setEventsToFriends] = useState(profile?.friends_see_events !== false);
  const [friendsToParents, setFriendsToParents] = useState(profile?.friends_visible_to_parents !== false);

  // Переключатель: сразу на экране, откат, если сервер не сохранил.
  const toggle = (setter: (value: boolean) => void, key: string) => async (value: boolean) => {
    setter(value);
    if (!(await save({ [key]: value }))) setter(!value);
  };

  return (
    <div className="space-y-4">
      {student && (
        <div>
          <p className="mb-2 text-[11px] font-semibold uppercase tracking-[0.12em] text-ink-3">Друзья</p>
          <div className={`${rowCard} divide-y divide-line`}>
            <Row
              icon="search"
              title="Находить меня в поиске"
              hint="Выключи — и добавить тебя смогут только по твоей ссылке-приглашению."
            >
              <Switch label="Находить меня в поиске" checked={discoverable} onChange={toggle(setDiscoverable, 'discoverable')} />
            </Row>
            <Row icon="calendar" title="Показывать мои события друзьям" hint="Друзья увидят, что ты сохранил(а) и куда подал(а) заявку.">
              <Switch label="Показывать мои события друзьям" checked={eventsToFriends} onChange={toggle(setEventsToFriends, 'friendsSeeEvents')} />
            </Row>
            <Row
              icon="users"
              title="Показывать друзей родителям"
              hint="Связанный родитель видит имена и классы твоих друзей — не их профили и события."
            >
              <Switch label="Показывать друзей родителям" checked={friendsToParents} onChange={toggle(setFriendsToParents, 'friendsVisibleToParents')} />
            </Row>
          </div>
          <SavedNote error={error} savedAt={savedAt} />
        </div>
      )}
      <div className={`${rowCard} divide-y divide-line`}>
        <Row
          icon="eye"
          title="Кто видит профиль"
          hint={
            student
              ? 'Другие ученики — имя, класс, аватар и интересы. Друзья — ещё «О себе», соцсети и события.'
              : 'Имя и аватар видны модераторам и в твоих публикациях.'
          }
        />
        <Row icon="users" title="Родители" hint="Связанный родитель видит только сохранённые события, статусы и сроки — не ответы в архиве и не переписку." />
        <Row icon="phone" title="Телефон" hint="Виден только тебе и модераторам — закрыт в базе правом на колонку." />
        <Row icon="file" title="Политика конфиденциальности" hint="Какие данные мы храним и зачем.">
          <Link href="/privacy" className="text-sm font-semibold text-brand-ink hover:underline">
            Открыть
          </Link>
        </Row>
      </div>
    </div>
  );
}
