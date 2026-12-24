'use client';

/**
 * Быстрый поиск по всему сайту: Ctrl K, ⌘K или кнопка в шапке.
 *
 * Раньше сочетание только уводило на афишу и ставило курсор в поле. Теперь
 * окно открывается поверх любой страницы и сразу ищет события, разделы и
 * действия. Пустой запрос тоже полезен: показывает ближайшие сроки.
 *
 * Родной <dialog>: фокус, Esc и затемнение даёт браузер, без библиотек.
 */

import { useEffect, useId, useMemo, useRef, useState, type KeyboardEvent } from 'react';
import { useRouter } from '@/lib/navigation';
import { usePublishedEvents, useSavedEvents } from '@/lib/supabase/events';
import { useSchoolAuth } from '@/lib/supabase/useSchoolAuth';
import { daysLeftUntil, isRunning, type SchoolEvent } from '@/lib/events';
import { eventShot } from '@/lib/cityShot';
import { canPropose } from '@/lib/roles';
import { eventScore, finder } from '@/lib/search';
import type { Dict } from '@/lib/i18n';
import { useStore } from './StoreProvider';
import { useResolvedTheme } from './Switches';
import { CityArt } from './city/CityArt';
import { DaysChip } from './EventCard';
import { Icon, type IconName } from './Icon';
import { NAV_TEXT, SETTINGS_HREF, sidebarGroups } from './nav';

const OPEN_EVENT = 'aj:search';

export function openSearch() {
  window.dispatchEvent(new Event(OPEN_EVENT));
}

const TEXT: Dict<{
  title: string;
  placeholder: string;
  soon: string;
  mine: string;
  found: string;
  sections: string;
  actions: string;
  empty: (q: string) => string;
  all: string;
  light: string;
  dark: string;
  login: string;
  move: string;
  open: string;
  close: string;
}> = {
  ru: {
    title: 'Поиск по сайту',
    placeholder: 'Олимпиада, конкурс, раздел…',
    soon: 'Скоро закроются',
    mine: 'Твои ближайшие сроки',
    found: 'События',
    sections: 'Разделы',
    actions: 'Действия',
    empty: (q) => `По запросу «${q}» ничего нет. Попробуй предмет или организатора.`,
    all: 'Искать во всей афише',
    light: 'Включить день',
    dark: 'Включить ночь',
    login: 'Войти',
    move: 'выбрать',
    open: 'открыть',
    close: 'закрыть',
  },
  kk: {
    title: 'Сайттан іздеу',
    placeholder: 'Олимпиада, байқау, бөлім…',
    soon: 'Жақында жабылады',
    mine: 'Сенің жақын мерзімдерің',
    found: 'Іс-шаралар',
    sections: 'Бөлімдер',
    actions: 'Әрекеттер',
    empty: (q) => `«${q}» бойынша ештеңе табылмады. Пәнді не ұйымдастырушыны жазып көр.`,
    all: 'Бүкіл афишадан іздеу',
    light: 'Күндізгі көрініс',
    dark: 'Түнгі көрініс',
    login: 'Кіру',
    move: 'таңдау',
    open: 'ашу',
    close: 'жабу',
  },
  en: {
    title: 'Search the site',
    placeholder: 'Olympiad, contest, section…',
    soon: 'Closing soon',
    mine: 'Your next deadlines',
    found: 'Events',
    sections: 'Sections',
    actions: 'Actions',
    empty: (q) => `Nothing for “${q}”. Try a subject or an organiser.`,
    all: 'Search all events',
    light: 'Switch to day',
    dark: 'Switch to night',
    login: 'Log in',
    move: 'select',
    open: 'open',
    close: 'close',
  },
};

/** По каким ещё словам находят раздел: человек ищет «пароль», а не «Настройки». */
const SECTION_WORDS: Record<string, string> = {
  '/dashboard': 'кабинет главная сроки басты бет home deadlines',
  '/events': 'олимпиады конкурсы курсы байқау olympiads contests',
  '/archive': 'задания задачи ЕНТ ҰБТ SAT IELTS БЖБ ТЖБ СОР СОЧ материалы тапсырмалар tasks',
  '/city': 'город районы карта 3D қала map',
  '/school': 'класс ученики код ссылка сынып class students code',
  '/family': 'дети ребёнок бала children',
  '/friends': 'друзья пригласить достар invite',
  '/marketplace': 'кружки курсы репетитор үйірме clubs tutor',
  '/profile': 'портфолио достижения награды фото жетістік portfolio awards photo',
  '/admin/moderation': 'заявки проверка тексеру review requests',
  '/admin/content': 'события объявления материалы исправить удалить events listings delete',
  '/admin/users': 'пользователи ученики роли назначить пайдаланушылар users roles',
  '/publish': 'добавить событие объявление материал қосу add',
  [SETTINGS_HREF]: 'пароль почта язык тема уведомления письма приватность удалить аккаунт құпия сөз тіл хабарлама password email language theme notifications privacy delete',
};

interface Row {
  id: string;
  group: string;
  label: string;
  hint?: string;
  icon?: IconName;
  event?: SchoolEvent;
  run: () => void;
}

export function CommandPalette() {
  const dialog = useRef<HTMLDialogElement>(null);
  const [open, setOpen] = useState(false);

  useEffect(() => {
    const show = () => {
      // Поверх 3D-города и других окон второй диалог не открываем.
      if (!dialog.current || dialog.current.open || document.querySelector('dialog[open]')) return;
      setOpen(true);
      dialog.current.showModal();
    };
    const onKey = (event: globalThis.KeyboardEvent) => {
      // event.code: сочетание работает и в русской, и в казахской раскладке.
      if ((event.code !== 'KeyK' && event.key.toLowerCase() !== 'k') || !(event.metaKey || event.ctrlKey) || event.altKey) return;
      event.preventDefault();
      if (dialog.current?.open) dialog.current.close();
      else show();
    };
    window.addEventListener(OPEN_EVENT, show);
    window.addEventListener('keydown', onKey);
    return () => {
      window.removeEventListener(OPEN_EVENT, show);
      window.removeEventListener('keydown', onKey);
    };
  }, []);

  const close = () => dialog.current?.close();
  const { state } = useStore();

  return (
    <dialog
      ref={dialog}
      aria-label={TEXT[state.language].title}
      onClose={() => setOpen(false)}
      onClick={(event) => event.target === event.currentTarget && close()}
      className="aj-palette m-auto mt-[max(12px,12dvh)] w-[min(640px,calc(100vw-24px))] max-w-none overflow-visible bg-transparent p-0 text-ink outline-none"
    >
      {open && <Palette onClose={close} />}
    </dialog>
  );
}

function Palette({ onClose }: { onClose: () => void }) {
  const { state } = useStore();
  const lang = state.language;
  const t = TEXT[lang];
  const router = useRouter();
  const { profile, isSignedIn } = useSchoolAuth();
  const events = usePublishedEvents();
  const { ids } = useSavedEvents();
  const [theme, setTheme] = useResolvedTheme();
  const [query, setQuery] = useState('');
  const [active, setActive] = useState(0);
  const list = useRef<HTMLDivElement>(null);
  const listId = useId();
  const q = query.trim();

  const rows = useMemo<Row[]>(() => {
    const go = (href: string) => () => {
      onClose();
      router.push(href);
    };
    const running = (events ?? []).filter((event) => isRunning(event));
    const mine = running.filter((event) => ids?.has(event.id));
    const find = finder(q);
    // Сортировка устойчивая: при равном сходстве остаётся порядок по сроку.
    const found = q
      ? running
          .map((event) => ({ event, score: Math.round(eventScore(event, find) * 10) }))
          .filter(({ score }) => score > 0)
          .sort((a, b) => b.score - a.score)
          .slice(0, 6)
          .map(({ event }) => event)
      : (mine.length ? mine : running).slice(0, 4);
    const group = q ? t.found : mine.length ? t.mine : t.soon;

    const nav = NAV_TEXT[lang];
    const role = profile?.role;
    const sections = sidebarGroups(role, lang)
      .flatMap((item) => item.items)
      .concat(isSignedIn ? [{ href: '/profile', label: nav.profile, icon: 'user' }, { href: SETTINGS_HREF, label: nav.settings, icon: 'settings' }] : [])
      .map<Row>((item) => ({ id: item.href, group: t.sections, label: item.label, icon: item.icon, run: go(item.href) }));
    const actions: Row[] = [
      ...(canPropose(role) ? [{ id: 'publish', group: t.actions, label: nav.publish, icon: 'plus' as const, run: go('/publish') }] : []),
      {
        id: 'theme',
        group: t.actions,
        label: theme === 'dark' ? t.light : t.dark,
        icon: theme === 'dark' ? 'sun' : 'moon',
        run: () => {
          setTheme(theme === 'dark' ? 'light' : 'dark');
          onClose();
        },
      },
      ...(isSignedIn ? [] : [{ id: 'login', group: t.actions, label: t.login, icon: 'user' as const, run: go('/login') }]),
    ];
    const match = (row: Row) => !q || find([row.label, SECTION_WORDS[row.id]]) > 0;

    return [
      ...found.map<Row>((event) => ({
        id: event.id,
        group,
        label: event.title,
        hint: event.organizer,
        event,
        run: go(`/events/${event.id}`),
      })),
      ...sections.filter(match),
      ...actions.filter(match),
      ...(q
        ? [{ id: 'all', group: t.actions, label: t.all, icon: 'search' as const, run: go(`/events?q=${encodeURIComponent(q)}`) }]
        : []),
    ];
  }, [events, ids, isSignedIn, lang, onClose, profile?.role, q, router, setTheme, t, theme]);

  const current = Math.min(active, rows.length - 1);
  const nothing = q && events && !rows.some((row) => row.event);

  function onKeyDown(event: KeyboardEvent) {
    if (event.nativeEvent.isComposing) return;
    if (event.key === 'Enter') {
      event.preventDefault();
      rows[current]?.run();
      return;
    }
    const step = event.key === 'ArrowDown' ? 1 : event.key === 'ArrowUp' ? -1 : 0;
    if (!step) return;
    event.preventDefault();
    const next = (current + step + rows.length) % rows.length;
    setActive(next);
    list.current?.querySelector(`[data-index="${next}"]`)?.scrollIntoView({ block: 'nearest' });
  }

  return (
    <div className="aj-palette-card overflow-hidden rounded-[28px] bg-surface shadow-[var(--shadow-2)]">
      <div className="flex items-center gap-3 px-5">
        <Icon name="search" size={20} className="shrink-0 text-brand" />
        <input
          autoFocus
          role="combobox"
          aria-expanded="true"
          aria-controls={listId}
          aria-activedescendant={rows[current] ? `${listId}-${current}` : undefined}
          aria-label={t.title}
          autoComplete="off"
          spellCheck={false}
          maxLength={80}
          value={query}
          onChange={(event) => {
            setQuery(event.target.value);
            setActive(0);
          }}
          onKeyDown={onKeyDown}
          placeholder={t.placeholder}
          className="h-16 min-w-0 flex-1 bg-transparent text-[17px] font-medium text-ink outline-none placeholder:text-ink-3"
        />
        <button
          type="button"
          onClick={onClose}
          className="grid shrink-0 place-items-center rounded-lg text-xs font-semibold text-ink-3 outline-none hover:text-ink focus-visible:ring-2 focus-visible:ring-brand pointer-fine:bg-surface-2 pointer-fine:px-2 pointer-fine:py-1 pointer-coarse:-mr-3 pointer-coarse:h-11 pointer-coarse:w-11 pointer-coarse:rounded-full"
        >
          <span aria-hidden className="pointer-coarse:hidden">Esc</span>
          <Icon name="close" size={20} className="pointer-fine:hidden" />
          <span className="sr-only">{t.close}</span>
        </button>
      </div>

      <div ref={list} id={listId} role="listbox" aria-label={t.title} className="max-h-[min(58dvh,480px)] overflow-y-auto overscroll-contain border-t border-line p-2">
        {nothing && <p className="px-3 py-4 text-sm text-ink-2">{t.empty(q)}</p>}
        {rows.map((row, index) => (
          <div key={`${row.group}-${row.id}`} role="presentation">
            {row.group !== rows[index - 1]?.group && (
              <p role="presentation" className="px-3 pb-1.5 pt-3 text-[13px] font-semibold text-ink-3">{row.group}</p>
            )}
            <div
              id={`${listId}-${index}`}
              data-index={index}
              role="option"
              aria-selected={index === current}
              onPointerMove={() => setActive(index)}
              onClick={row.run}
              className={`flex cursor-pointer items-center gap-3 rounded-2xl px-3 transition-colors duration-100 ${row.event ? 'py-2' : 'py-2.5'} ${
                index === current ? 'bg-brand-soft' : ''
              }`}
            >
              {row.event ? (
                <CityArt shot={eventShot(row.event)} sizes="96px" className="h-11 w-16 shrink-0 rounded-xl" />
              ) : (
                <span className={`grid h-9 w-9 shrink-0 place-items-center rounded-xl ${index === current ? 'bg-brand text-on-brand' : 'bg-surface-2 text-ink-2'}`}>
                  <Icon name={row.icon ?? 'arrow-right'} size={17} />
                </span>
              )}
              <span className="min-w-0 flex-1">
                <span className="block truncate text-[15px] font-semibold">{row.label}</span>
                {row.hint && <span className="block truncate text-[13px] text-ink-3">{row.hint}</span>}
              </span>
              {row.event ? (
                <DaysChip days={daysLeftUntil(row.event.registrationDeadline)} lang={lang} />
              ) : (
                index === current && <Icon name="arrow-right" size={16} className="shrink-0 text-brand-ink" />
              )}
            </div>
          </div>
        ))}
      </div>

      <p aria-hidden className="hidden gap-5 border-t border-line px-5 py-3 text-xs text-ink-3 sm:flex">
        <span>↑ ↓ {t.move}</span>
        <span>Enter {t.open}</span>
        <span>Esc {t.close}</span>
      </p>
    </div>
  );
}
