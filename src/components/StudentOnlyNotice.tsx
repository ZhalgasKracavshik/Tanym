'use client';

/**
 * «Этот раздел — ученический», для учителя и администратора.
 *
 * Кабинет, план, наставник и диагностика построены вокруг личной анкеты
 * ученика: класс, предметы, цель. У учителя её нет и быть не должно — он
 * не учится по программе, он смотрит за классом.
 *
 * Раньше эти страницы проверяли не роль, а наличие анкеты, и потому
 * встречали учителя заглушкой «Профиль ещё не создан» с кнопкой в мастер
 * онбординга. Мастер, увидев роль, тут же разворачивал его обратно — то
 * есть кнопка вела в никуда. Здесь вместо этого честно сказано, что
 * раздел не для него, и дана ссылка в его собственный.
 */

import type { SchoolRole } from '@/lib/roles';
import { Icon } from './Icon';
import { ButtonLink, EmptyState } from './ui';
import { SITE_NAME } from '@/lib/site';

const TEXT = {
  teacher: {
    title: 'Это раздел для учеников',
    description: 'Здесь ученик видит свои сохранённые события и дедлайны. Предложить событие в афишу можно на её странице.',
    action: 'Открыть афишу',
    href: '/events',
  },
  parent: {
    title: 'Это раздел для учеников',
    description: 'Сохранённые события ваших детей и их сроки — на странице «Дети».',
    action: 'Открыть «Дети»',
    href: '/family',
  },
  moderator: {
    title: 'Это раздел для учеников',
    description: 'Раздел построен вокруг событий ученика. Проверка публикаций — в панели модерации.',
    action: 'В панель модерации',
    href: '/admin',
  },
  admin: {
    title: 'Это раздел для учеников',
    description:
      'Раздел построен вокруг событий ученика. Пользователи и проверка публикаций — в панели администратора.',
    action: 'В панель администратора',
    href: '/admin',
  },
  center: {
    title: 'Это раздел для учеников',
    description:
      `Учебная часть ${SITE_NAME} доступна только школе. Ваши объявления живут в разделе «Возможности».`,
    action: 'В «Возможности»',
    href: '/marketplace',
  },
} as const;

export function StudentOnlyNotice({ role }: { role: Exclude<SchoolRole, 'student'> }) {
  const t = TEXT[role];

  return (
    <div className="mx-auto max-w-3xl px-4 py-16 sm:px-6">
      <div className="mb-3 flex justify-center">
        <span className="flex h-12 w-12 items-center justify-center rounded-[var(--radius-card)] border border-ink-200 bg-surface text-ink-400">
          <Icon name={role === 'admin' || role === 'moderator' ? 'building' : role === 'parent' ? 'users' : 'cap'} size={24} />
        </span>
      </div>
      <EmptyState
        title={t.title}
        description={t.description}
        action={<ButtonLink href={t.href}>{t.action}</ButtonLink>}
      />
    </div>
  );
}
