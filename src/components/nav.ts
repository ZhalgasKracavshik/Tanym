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
 *  - учитель: своя «Главная» (что рекомендовать классам), Школа и «Архив
 *    и материалы» — он туда ещё и публикует;
 *  - модератор: Сводка, Модерация и Контент, ниже группа «Сайт»;
 *  - админ: плюс «Люди».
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
  /** Тот же адрес у учителя: «Мой путь» — это про ученика. */
  home: string;
  city: string;
  family: string;
  friends: string;
  events: string;
  archive: string;
  archiveTeacher: string;
  marketplace: string;
  overview: string;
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
  hint: {
    marketplace: string;
    publish: string;
    publishTeacher: string;
    settings: string;
    addChild: string;
    friends: string;
    school: string;
  };
}> = {
  ru: {
    dashboard: 'Мой путь',
    home: 'Главная',
    city: 'Мой город',
    family: 'Дети',
    events: 'Афиша',
    archive: 'Архив',
    archiveTeacher: 'Архив и материалы',
    marketplace: 'Возможности',
    overview: 'Сводка',
    moderation: 'Модерация',
    content: 'Контент',
    people: 'Люди',
    admin: 'Админка',
    profile: 'Профиль',
    more: 'Ещё',
    tabs: 'Разделы',
    site: 'Сайт',
    publish: 'Опубликовать',
    settings: 'Настройки',
    school: 'Школа',
    addChild: 'Добавить ребёнка',
    friends: 'Друзья',
    hint: {
      marketplace: 'Кружки, курсы',
      publish: 'Событие, объявление',
      publishTeacher: 'Событие, материал',
      settings: 'Аккаунт, письма',
      addChild: 'По коду от ребёнка',
      friends: 'Кто идёт туда же',
      school: 'Ссылки для класса',
    },
  },
  kk: {
    dashboard: 'Менің жолым',
    home: 'Басты бет',
    city: 'Менің қалам',
    family: 'Балалар',
    events: 'Афиша',
    archive: 'Мұрағат',
    archiveTeacher: 'Мұрағат пен материалдар',
    marketplace: 'Мүмкіндіктер',
    overview: 'Шолу',
    moderation: 'Модерация',
    content: 'Контент',
    people: 'Адамдар',
    admin: 'Админка',
    profile: 'Профиль',
    more: 'Тағы',
    tabs: 'Бөлімдер',
    site: 'Сайт',
    publish: 'Жариялау',
    settings: 'Баптаулар',
    school: 'Мектеп',
    addChild: 'Бала қосу',
    friends: 'Достар',
    hint: {
      marketplace: 'Үйірмелер, курстар',
      publish: 'Іс-шара, хабарландыру',
      publishTeacher: 'Іс-шара, материал',
      settings: 'Аккаунт, хаттар',
      addChild: 'Бала берген код',
      friends: 'Кім сонда барады',
      school: 'Сыныпқа сілтеме',
    },
  },
  en: {
    dashboard: 'My path',
    home: 'Home',
    city: 'My city',
    family: 'Children',
    events: 'Events',
    archive: 'Archive',
    archiveTeacher: 'Archive & materials',
    marketplace: 'Opportunities',
    overview: 'Overview',
    moderation: 'Moderation',
    content: 'Content',
    people: 'People',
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
    hint: {
      marketplace: 'Clubs, courses',
      publish: 'Event, announcement',
      publishTeacher: 'Event, material',
      settings: 'Account, emails',
      addChild: 'With your child’s code',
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

/** Разделы админки. Роли раздаёт только администратор, поэтому «Люди» модератор не видит. */
export function adminLinks(role: SchoolRole | null | undefined, lang: Language): NavLink[] {
  const t = NAV_TEXT[lang];
  const links: NavLink[] = [
    { href: '/admin', label: t.overview, icon: 'columns' },
    { href: '/admin/moderation', label: t.moderation, icon: 'shieldCheck', queue: true },
    { href: '/admin/content', label: t.content, icon: 'inbox' },
  ];
  if (role === 'admin') links.push({ href: '/admin/users', label: t.people, icon: 'users' });
  return links;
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
    return [
      { items: visible([...adminLinks(role, lang), school]) },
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
          { href: '/dashboard', label: t.home, icon: 'compass' },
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
  const t = lang === 'kk' ? { ...NAV_TEXT.kk, dashboard: 'Жолым', home: 'Басты', city: 'Қала' } : NAV_TEXT[lang];
  const first: NavLink = isStaff(role)
    ? { href: '/admin', label: t.admin, icon: 'shieldCheck', match: ['/admin/moderation', '/admin/content', '/admin/users'], queue: true }
    : role === 'parent'
      ? { href: '/family', label: t.family, icon: 'users' }
      : { href: '/dashboard', label: role === 'teacher' ? t.home : t.dashboard, icon: 'compass' };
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
  if (role === 'teacher') {
    // То же у учителя: внизу школа, а не профиль. Ради неё он сюда и заходит.
    return visible([
      first,
      { href: '/events', label: t.events, icon: 'calendar' },
      { href: '/school', label: t.school, icon: 'school' },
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
  const school: SheetTile = { href: '/school', label: t.school, icon: 'school', hint: t.hint.school };

  let tiles: SheetTile[];
  if (role === 'parent') {
    tiles = [market, { href: '/family?add=1', label: t.addChild, icon: 'userPlus', hint: t.hint.addChild }, settings];
  } else if (role === 'center') {
    tiles = [settings];
  } else {
    // Разделы админки переключаются на ней самой, поэтому у модератора и администратора здесь школа. У учителя она внизу.
    const own: SheetTile[] =
      role === 'student'
        ? [{ href: '/friends', label: t.friends, icon: 'users', hint: t.hint.friends, requests: true }]
        : role === 'teacher'
          ? []
          : [school];
    tiles = [...own, market, publish, settings];
  }
  return tiles.filter((tile) => !isDisabledPath(tile.href));
}

export function isActive(link: NavLink, pathname: string): boolean {
  // «/admin» — только сама сводка: у остальных разделов админки свои пункты.
  const hit = (href: string) => pathname === href || (href !== '/admin' && pathname.startsWith(`${href}/`));
  return [link.href, ...(link.match ?? [])].some(hit);
}

const QUEUE_CHANGED = 'aj:queue';

/** Заявку рассмотрели: число в меню пересчитывается сразу. */
export function queueChanged() {
  window.dispatchEvent(new Event(QUEUE_CHANGED));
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
    // Вернулись на вкладку: за это время могли прийти новые заявки.
    const back = () => {
      if (document.visibilityState === 'visible') void reload();
    };
    void reload();
    window.addEventListener(QUEUE_CHANGED, reload);
    document.addEventListener('visibilitychange', back);
    return () => {
      cancelled = true;
      window.removeEventListener(QUEUE_CHANGED, reload);
      document.removeEventListener('visibilitychange', back);
    };
  }, [staff, role]);

  return staff ? count : 0;
}
