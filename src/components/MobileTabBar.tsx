'use client';

/**
 * Нижняя панель навигации на телефоне.
 *
 * Большой палец достаёт до низа экрана, а не до верхнего угла, поэтому
 * основные разделы живут внизу. Раньше на мобильном была только кнопка,
 * открывающая полный список из одиннадцати пунктов поверх контента —
 * то есть любой переход стоил двух касаний и перекрывал страницу.
 *
 * Пунктов пять, а не одиннадцать: это те разделы, куда заходят каждый
 * день. Остальное (архив, афиша, объявления) остаётся в боковом меню,
 * которое на телефоне открывается кнопкой «Ещё».
 */

import { isStaff } from '@/lib/roles';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useSchoolAuth } from '@/lib/supabase/useSchoolAuth';
import { useStore } from './StoreProvider';
import type { Dict } from '@/lib/i18n';
import { Icon } from './Icon';
import { useSlidingPill } from './useSlidingPill';
import { isDisabledPath } from '@/lib/pilot';
import type { IconName } from './Icon';
import { Avatar } from './Avatar';
import { avatarPhotoUrl } from '@/lib/supabase/avatarPhoto';

const TEXT: Dict<{
  archive: string;
  dashboard: string;
  family: string;
  achievements: string;
  mentor: string;
  events: string;
  leaderboard: string;
  profile: string;
  teacher: string;
  admin: string;
  more: string;
}> = {
  ru: {
    archive: 'Архив',
    dashboard: 'Мой путь',
    family: 'Дети',
    achievements: 'Портфолио',
    mentor: 'Наставник',
    events: 'Афиша',
    leaderboard: 'Рейтинг',
    profile: 'Профиль',
    teacher: 'Класс',
    admin: 'Админ',
    more: 'Ещё',
  },
  kk: {
    archive: 'Мұрағат',
    dashboard: 'Менің жолым',
    family: 'Балалар',
    achievements: 'Портфолио',
    mentor: 'Тәлімгер',
    events: 'Афиша',
    leaderboard: 'Рейтинг',
    profile: 'Профиль',
    teacher: 'Сынып',
    admin: 'Админ',
    more: 'Тағы',
  },
  en: {
    archive: 'Archive',
    dashboard: 'My path',
    family: 'Children',
    achievements: 'Portfolio',
    mentor: 'Mentor',
    events: 'Events',
    leaderboard: 'Ranking',
    profile: 'Profile',
    teacher: 'Class',
    admin: 'Admin',
    more: 'More',
  },
};

export function MobileTabBar({ onMore }: { onMore: () => void }) {
  const pathname = usePathname();
  const { state } = useStore();
  const { profile } = useSchoolAuth();
  const t = TEXT[state.language];
  const { containerRef, pillRef } = useSlidingPill<HTMLUListElement>(pathname);

  /*
    Набор вкладок зависит от роли: у учителя нет кабинета ученика и
    наставника, зато есть класс. Гость сюда не попадает вообще —
    middleware разворачивает его на вход раньше.
  */
  const tabs: { href: string; label: string; icon: IconName }[] = [
    /*
      Один набор для всех ролей на пилоте: «Мой путь» (сохранённые события
      и дедлайны), афиша, архив и профиль. Админу — ещё панель.
      Разделы, выключенные на пилот (наставник, рейтинг, достижения),
      фильтр ниже всё равно снял бы — поэтому их здесь просто нет.
    */
    // Родителю вместо «Моего пути» — его страница с детьми.
    /*
      Пять пунктов максимум: на шести подписи переносятся в две строки.
      Модератору и админу вместо «Моего пути» — панель (ниже), сохранённые
      события у них остаются в меню «Ещё».
    */
    ...(isStaff(profile?.role)
      ? []
      : [
          profile?.role === 'parent'
            ? { href: '/family', label: t.family, icon: 'users' as IconName }
            : { href: '/dashboard', label: t.dashboard, icon: 'columns' as IconName },
        ]),
    { href: '/events', label: t.events, icon: 'calendar' },
    { href: '/archive', label: t.archive, icon: 'folder' },
    ...(isStaff(profile?.role) ? [{ href: '/admin', label: t.admin, icon: 'building' as IconName }] : []),
    { href: '/profile', label: t.profile, icon: 'user' },
  ];
  const visibleTabs = tabs.filter((tab) => !isDisabledPath(tab.href));

  return (
    <nav
      aria-label={t.more}
      /*
        Плавающая пилюля, а не полоса во всю ширину.

        Полоса прибивает интерфейс к нижнему краю и на светлом фоне
        сливается с контентом. Отдельная скруглённая панель с тенью
        читается как элемент поверх страницы, а не как её край.
        Отступ снизу учитывает системную полосу айфона.
      */
      className="fixed inset-x-0 bottom-0 z-40 px-4 pb-[max(0.75rem,env(safe-area-inset-bottom))] md:hidden"
    >
      <ul
        ref={containerRef}
        className="t-tabs mx-auto flex max-w-md items-stretch rounded-[var(--radius-pill)] border border-ink-200/70 bg-white/90 p-1.5 shadow-[var(--shadow-float)] backdrop-blur-xl"
      >
        {/*
          Пилюля переезжает между вкладками вместо того, чтобы гаснуть на
          одной и загораться на другой: на нижней панели переходы частые, и
          движение подсказывает, куда именно ушёл выбор.
        */}
        <span
          ref={pillRef}
          aria-hidden
          className="t-tabs-pill rounded-[var(--radius-pill)] shadow-[var(--shadow-rest)]"
          style={{ background: 'var(--surface-brand)' }}
        />
        {visibleTabs.map((tab) => {
          const active = pathname === tab.href || pathname.startsWith(`${tab.href}/`);
          return (
            <li key={tab.href} className="flex-1">
              <Link
                href={tab.href}
                aria-current={active ? 'page' : undefined}
                className="flex flex-col items-center gap-1 rounded-[var(--radius-pill)] px-1 py-2 outline-none focus-visible:ring-2 focus-visible:ring-brand-500"
              >
                {/*
                  Метку для пилюли ставим на сам значок, а не на всю
                  колонку: фон должен обнимать иконку, а подпись под ним
                  остаётся на светлом и читается.
                */}
                <span
                  data-pill-active={active ? 'true' : undefined}
                  className={`flex h-9 w-full max-w-[3.5rem] items-center justify-center rounded-[var(--radius-pill)] transition-colors duration-200 ${
                    active ? 'text-white' : 'text-ink-400'
                  }`}
                >
                  {/*
                    Вкладка профиля — свой аватар, а не значок человечка:
                    так делают Instagram и Telegram, и вкладку узнают сразу.
                  */}
                  {tab.href === '/profile' ? (
                    <Avatar
                      name={profile?.name ?? state.profile?.name ?? ''}
                      colorId={profile?.avatar_color}
                      photoUrl={state.profile?.avatarPhotoUrl || avatarPhotoUrl(profile?.avatar_photo_path)}
                      size={22}
                      className={active ? 'ring-2 ring-white' : ''}
                    />
                  ) : (
                    <Icon name={tab.icon} size={19} />
                  )}
                </span>
                <span
                  className={`text-[11px] font-semibold leading-none ${
                    active ? 'text-brand-700' : 'text-ink-400'
                  }`}
                >
                  {tab.label}
                </span>
              </Link>
            </li>
          );
        })}

        {/* «Ещё» открывает тот же боковой список — редкие разделы не
            занимают место в постоянной панели, но остаются достижимы. */}
        <li className="flex-1">
          <button
            onClick={onMore}
            className="flex w-full flex-col items-center gap-1 rounded-[var(--radius-pill)] px-1 py-2 outline-none focus-visible:ring-2 focus-visible:ring-brand-500"
          >
            <span className="flex h-9 w-full max-w-[3.5rem] items-center justify-center rounded-[var(--radius-pill)] text-ink-400">
              <Icon name="menu" size={19} />
            </span>
            <span className="text-[11px] font-semibold leading-none text-ink-400">{t.more}</span>
          </button>
        </li>
      </ul>
    </nav>
  );
}
