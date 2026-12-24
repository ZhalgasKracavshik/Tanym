'use client';

/**
 * Навигация по ролям — одна модель на верхнее меню, нижнюю панель, поиск и шторку «Ещё».
 *
 * Раньше у каждого из трёх мест был свой список пунктов и своя таблица
 * «что спрятать от роли», и они расходились: родитель видел в шторке
 * разделы, которых не было у него в меню. Теперь список строится один раз
 * по роли, а места только по-разному его рисуют.
 *
 * Состав по ролям взят из макета (экран «Навигация по ролям»):
 *  - ученик: Мой путь, Афиша, Мой город, Архив, Друзья; «Ещё» — Возможности;
 *  - родитель: Дети первым — это его главный экран;
 *  - учитель: «Архив и материалы» — он туда ещё и публикует;
 *  - модератор: Модерация и Контент, ниже группа «Сайт»;
 *  - админ: плюс «Люди и роли».
 */

import { useEffect, useState } from 'react';
import { createClient } from '@/lib/supabase/client';
import { isStaff, type SchoolRole } from '@/lib/roles';
import { isDisabledPath } from '@/lib/pilot';
import type { Dict, Language } from '@/lib/i18n';
import type { IconName } from './Icon';

export interface NavLink {
  href: string;
  label: string;
  icon: IconName;
  /** Дополнительные пути, на которых пункт считается текущим. */
  match?: string[];
  /** Пункт очереди модерации — рядом с ним число заявок. */
  queue?: boolean;
  /** Пункт «Друзья» — рядом с ним число входящих заявок. */
  requests?: boolean;
}

export interface NavGroup {
  /** Подпись группы; у первой группы её нет. */
  label?: string;
  items: NavLink[];
}

export const NAV_TEXT: Dict<{
  dashboard: string;
  city: string;
  family: string;
  friends: string;
  events: string;
  archive: string;
  archiveTeacher: string;
  marketplace: string;
  moderation: string;
  content: string;
  people: string;
  admin: string;
  profile: string;
  more: string;
  tabs: string;
  site: string;
  publish: string;
  settings: string;
  school: string;
  addChild: string;
  staffBadge: (admin: boolean) => string;
  hint: {
    marketplace: string;
    publish: string;
    publishTeacher: string;
    settings: string;
    addChild: string;
    content: string;
    people: string;
    friends: string;
    school: string;
  };
}> = {
  ru: {
    dashboard: 'Мой путь',
    city: 'Мой город',
    family: 'Дети',
    events: 'Афиша',
    archive: 'Архив',
    archiveTeacher: 'Архив и материалы',
    marketplace: 'Возможности',
    moderation: 'Модерация',
    content: 'Контент',
    people: 'Люди и роли',
    admin: 'Админ',
    profile: 'Профиль',
    more: 'Ещё',
    tabs: 'Разделы',
    site: 'Сайт',
    publish: 'Опубликовать',
    settings: 'Настройки',
    school: 'Школа',
    addChild: 'Добавить ребёнка',
    friends: 'Друзья',
    staffBadge: (admin) => (admin ? 'Режим админа · вход с 2FA' : 'Режим модератора · вход с 2FA'),
    hint: {
      marketplace: 'Кружки, курсы',
      publish: 'Событие, объявление',
      publishTeacher: 'Событие, материал',
      settings: 'Аккаунт, письма',
      addChild: 'По коду от ребёнка',
      content: 'Опубликованное',
      people: 'Назначение ролей',
      friends: 'Кто идёт туда же',
      school: 'Ссылки для класса',
    },
  },
  kk: {
    dashboard: 'Менің жолым',
    city: 'Менің қалам',
    family: 'Балалар',
    events: 'Афиша',
    archive: 'Мұрағат',
    archiveTeacher: 'Мұрағат пен материалдар',
    marketplace: 'Мүмкіндіктер',
    moderation: 'Модерация',
    content: 'Контент',
    people: 'Адамдар мен рөлдер',
    admin: 'Әкімші',
    profile: 'Профиль',
    more: 'Тағы',
    tabs: 'Бөлімдер',
    site: 'Сайт',
    publish: 'Жариялау',
    settings: 'Баптаулар',
    school: 'Мектеп',
    addChild: 'Бала қосу',
    friends: 'Достар',
    staffBadge: (admin) => (admin ? 'Әкімші режимі · 2FA арқылы' : 'Модератор режимі · 2FA арқылы'),
    hint: {
      marketplace: 'Үйірмелер, курстар',
      publish: 'Іс-шара, хабарландыру',
      publishTeacher: 'Іс-шара, материал',
      settings: 'Аккаунт, хаттар',
      addChild: 'Бала берген код',
      content: 'Жарияланғандар',
      people: 'Рөлдерді тағайындау',
      friends: 'Кім сонда барады',
      school: 'Сыныпқа сілтеме',
    },
  },
  en: {
    dashboard: 'My path',
    city: 'My city',
    family: 'Children',
    events: 'Events',
    archive: 'Archive',
    archiveTeacher: 'Archive & materials',
    marketplace: 'Opportunities',
    moderation: 'Moderation',
    content: 'Content',
    people: 'People & roles',
    admin: 'Admin',
    profile: 'Profile',
    more: 'More',
    tabs: 'Sections',
    site: 'Site',
    publish: 'Publish',
    settings: 'Settings',
    school: 'School',
    addChild: 'Add a child',
    friends: 'Friends',
    staffBadge: (admin) => (admin ? 'Admin mode · 2FA sign-in' : 'Moderator mode · 2FA sign-in'),
    hint: {
      marketplace: 'Clubs, courses',
      publish: 'Event, announcement',
      publishTeacher: 'Event, material',
      settings: 'Account, emails',
      addChild: 'With your child’s code',
      content: 'Published items',
      people: 'Assign roles',
      friends: 'Who is going too',
      school: 'Class invite links',
    },
  },
};

export const SETTINGS_HREF = '/settings';

/** Главная для роли: сюда ведут логотип, вход и чужой для роли адрес. */
export function homeHref(role: SchoolRole | null | undefined): string {
  if (role === 'parent') return '/family';
  if (role === 'center') return '/marketplace';
  return isStaff(role) ? '/admin' : '/dashboard';
}

function visible(items: NavLink[]): NavLink[] {
  return items.filter((item) => !isDisabledPath(item.href));
}

/** Группы верхнего меню для роли: первая в строке, вторая в списке «Ещё». Без роли (гость, ещё загружается) — открытые разделы. */
export function sidebarGroups(role: SchoolRole | null | undefined, lang: Language): NavGroup[] {
  const t = NAV_TEXT[lang];
  const events: NavLink = { href: '/events', label: t.events, icon: 'calendar' };
  const archive: NavLink = { href: '/archive', label: t.archive, icon: 'folder' };
  const market: NavLink = { href: '/marketplace', label: t.marketplace, icon: 'backpack' };
  // Школа: создать, ссылки для учеников и учителей, заявки коллег.
  const school: NavLink = { href: '/school', label: t.school, icon: 'school' };

  if (role === 'center') return [{ items: visible([market]) }];

  if (isStaff(role)) {
    const staff: NavLink[] = [
      { href: '/admin/moderation', label: t.moderation, icon: 'shieldCheck', match: ['/admin'], queue: true },
      { href: '/admin/content', label: t.content, icon: 'inbox' },
    ];
    if (role === 'admin') staff.push({ href: '/admin/users', label: t.people, icon: 'users' });
    staff.push(school);
    return [
      { items: visible(staff) },
      { label: t.site, items: visible([events, archive, market]) },
    ];
  }

  if (role === 'parent') {
    return [
      { items: visible([{ href: '/family', label: t.family, icon: 'users' }, events, archive]) },
      { label: t.more, items: visible([market]) },
    ];
  }

  if (role === 'teacher') {
    return [
      {
        items: visible([
          { href: '/dashboard', label: t.dashboard, icon: 'compass' },
          events,
          { ...archive, label: t.archiveTeacher },
          school,
        ]),
      },
      { label: t.more, items: visible([market]) },
    ];
  }

  if (!role) return [{ items: visible([events, archive, market]) }];

  return [
    {
      items: visible([
        { href: '/dashboard', label: t.dashboard, icon: 'compass' },
        events,
        { href: '/city', label: t.city, icon: 'building' },
        archive,
        { href: '/friends', label: t.friends, icon: 'users', match: ['/u'], requests: true },
      ]),
    },
    { label: t.more, items: visible([market]) },
  ];
}

/** Четыре вкладки нижней панели (пятая — «Ещё»). */
export function tabLinks(role: SchoolRole | null | undefined, lang: Language): NavLink[] {
  // Под значком помещается одно слово: «Менің жолым» заняло бы две строки.
  const t = lang === 'kk' ? { ...NAV_TEXT.kk, dashboard: 'Жолым', city: 'Қала' } : NAV_TEXT[lang];
  const first: NavLink = isStaff(role)
    ? { href: '/admin/moderation', label: t.admin, icon: 'shieldCheck', match: ['/admin'], queue: true }
    : role === 'parent'
      ? { href: '/family', label: t.family, icon: 'users' }
      : { href: '/dashboard', label: t.dashboard, icon: 'compass' };
  if (role === 'center') {
    return visible([
      { href: '/marketplace', label: t.marketplace, icon: 'backpack' },
      { href: '/profile', label: t.profile, icon: 'user' },
    ]);
  }
  if (role === 'student') {
    // Профиль у ученика — аватар в шапке, а место внизу занимает его город.
    return visible([
      first,
      { href: '/events', label: t.events, icon: 'calendar' },
      { href: '/city', label: t.city, icon: 'building' },
      { href: '/archive', label: t.archive, icon: 'folder' },
    ]);
  }
  return visible([
    first,
    { href: '/events', label: t.events, icon: 'calendar' },
    { href: '/archive', label: t.archive, icon: 'folder' },
    { href: '/profile', label: t.profile, icon: 'user' },
  ]);
}

export interface SheetTile extends NavLink {
  hint: string;
}

/** Плитки шторки «Ещё»: то, чему не нашлось места в нижней панели. */
export function sheetTiles(role: SchoolRole | null | undefined, lang: Language): SheetTile[] {
  const t = NAV_TEXT[lang];
  const market: SheetTile = { href: '/marketplace', label: t.marketplace, icon: 'backpack', hint: t.hint.marketplace };
  const settings: SheetTile = { href: SETTINGS_HREF, label: t.settings, icon: 'settings', hint: t.hint.settings };
  const publish: SheetTile = {
    href: '/publish',
    label: t.publish,
    icon: 'plus',
    hint: role === 'teacher' ? t.hint.publishTeacher : t.hint.publish,
  };
  const content: SheetTile = { href: '/admin/content', label: t.content, icon: 'inbox', hint: t.hint.content };
  const school: SheetTile = { href: '/school', label: t.school, icon: 'school', hint: t.hint.school };

  let tiles: SheetTile[];
  if (role === 'admin') {
    tiles = [content, { href: '/admin/users', label: t.people, icon: 'users', hint: t.hint.people }, school, market, settings];
  } else if (role === 'moderator') {
    tiles = [content, school, market, publish, settings];
  } else if (role === 'parent') {
    tiles = [market, { href: '/family?add=1', label: t.addChild, icon: 'userPlus', hint: t.hint.addChild }, settings];
  } else if (role === 'center') {
    tiles = [settings];
  } else {
    tiles =
      role === 'student'
        ? [{ href: '/friends', label: t.friends, icon: 'users', hint: t.hint.friends, requests: true }, market, publish, settings]
        : [school, market, publish, settings];
  }
  return tiles.filter((tile) => !isDisabledPath(tile.href));
}

export function isActive(link: NavLink, pathname: string): boolean {
  const hit = (href: string) => pathname === href || pathname.startsWith(`${href}/`);
  if (hit(link.href)) return true;
  // «/admin» — только сама сводка; остальные дополнительные адреса — с вложенными (/u/<id>).
  return (link.match ?? []).some((href) => (href === '/admin' ? pathname === href : hit(href)));
}

/**
 * Сколько всего ждёт модерации. Заявки на достижения видит только администратор.
 * Считаем только для модератора и админа — остальным RLS всё равно отдаст ноль.
 */
export function useModerationQueue(role: SchoolRole | null | undefined): number {
  const [count, setCount] = useState(0);
  const staff = isStaff(role);

  useEffect(() => {
    if (!staff) return;
    let cancelled = false;
    const supabase = createClient();
    const tables = ['published_events', 'published_listings', 'archive_materials'];
    if (role === 'admin') tables.push('portfolio_achievements');
    const reload = () => Promise.all(
      tables.map((table) =>
        supabase.from(table).select('id', { count: 'exact', head: true }).eq('status', 'pending'),
      ),
    ).then((results) => {
      if (cancelled) return;
      setCount(results.reduce((sum, result) => sum + (result.count ?? 0), 0));
    });
    void reload();
    if (role === 'admin') window.addEventListener('city-review-complete', reload);
    return () => {
      cancelled = true;
      window.removeEventListener('city-review-complete', reload);
    };
  }, [staff, role]);

  return staff ? count : 0;
}
