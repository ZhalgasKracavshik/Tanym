'use client';

/**
 * Общие детали админ-панели.
 *
 * Панель разбита на подстраницы (сводка, модерация, контент, люди), и всем
 * им нужны одни и те же кирпичи: загрузка строк таблицы, строка списка,
 * кнопка удаления и навигация между разделами. Держать их в одном месте
 * нужно не ради экономии, а чтобы разделы не разъезжались по поведению:
 * удаление должно спрашивать подтверждение одинаково везде.
 */

import Link, { usePathname } from '@/lib/navigation';
import { useEffect, useState } from 'react';
import type { ReactNode } from 'react';
import { createClient } from '@/lib/supabase/client';
import { useSchoolAuth } from '@/lib/supabase/useSchoolAuth';
import { Icon } from '@/components/Icon';
import type { IconName } from '@/components/Icon';
import { ButtonLink, EmptyState } from '@/components/ui';
import { isStaff } from '@/lib/roles';

export interface DataRow {
  id: string;
  [key: string]: unknown;
}

export const ADMIN_TEXT = {
  delete: 'Удалить',
  confirmDelete: 'Удалить безвозвратно?',
  empty: 'Пока пусто.',
  approve: 'Одобрить',
  reject: 'Отклонить',
} as const;

/**
 * Разделы панели.
 *
 * Порядок не случаен: сначала то, что требует действия сегодня
 * (модерация), потом то, что просто лежит и иногда правится.
 */
export const ADMIN_SECTIONS: { href: string; label: string; icon: IconName; hint: string; adminOnly?: boolean }[] = [
  { href: '/admin', label: 'Сводка', icon: 'columns', hint: 'Что требует внимания прямо сейчас' },
  { href: '/admin/moderation', label: 'Модерация', icon: 'shield', hint: 'События, объявления и материалы на проверке' },
  { href: '/admin/content', label: 'Контент', icon: 'folder', hint: 'Опубликованные события, объявления, материалы' },
  // Роли раздаёт только админ: модератор проверяет публикации, но не людей.
  { href: '/admin/users', label: 'Люди', icon: 'users', hint: 'Роли: учитель, модератор, админ', adminOnly: true },
];

/** Разделы, доступные этой роли. */
export function useAdminSections() {
  const { profile } = useSchoolAuth();
  return ADMIN_SECTIONS.filter((section) => !section.adminOnly || profile?.role === 'admin');
}

/** Строки таблицы с обновлением по ключу. */
export function useRows(table: string, select: string, refreshKey: number, filter?: [string, string]) {
  const [rows, setRows] = useState<DataRow[] | null>(null);
  const filterColumn = filter?.[0];
  const filterValue = filter?.[1];

  useEffect(() => {
    const supabase = createClient();
    let cancelled = false;
    let query = supabase.from(table).select(select).order('created_at', { ascending: false });
    if (filterColumn && filterValue) query = query.eq(filterColumn, filterValue);

    query.then(({ data }) => {
      if (!cancelled) setRows((data as DataRow[] | null) ?? []);
    });

    return () => {
      cancelled = true;
    };
  }, [table, select, refreshKey, filterColumn, filterValue]);

  return rows;
}

/** Количество строк по фильтру — для цифр на сводке. */
export function useCount(table: string, refreshKey: number, filter?: [string, string]) {
  const [count, setCount] = useState<number | null>(null);
  const filterColumn = filter?.[0];
  const filterValue = filter?.[1];

  useEffect(() => {
    const supabase = createClient();
    let cancelled = false;
    let query = supabase.from(table).select('id', { count: 'exact', head: true });
    if (filterColumn && filterValue) query = query.eq(filterColumn, filterValue);

    query.then(({ count: value }) => {
      if (!cancelled) setCount(value ?? 0);
    });

    return () => {
      cancelled = true;
    };
  }, [table, refreshKey, filterColumn, filterValue]);

  return count;
}

export function DeleteButton({ table, id, onDone }: { table: string; id: string; onDone: () => void }) {
  const [busy, setBusy] = useState(false);
  return (
    <button
      disabled={busy}
      onClick={async () => {
        if (!window.confirm(ADMIN_TEXT.confirmDelete)) return;
        setBusy(true);
        await createClient().from(table).delete().eq('id', id);
        setBusy(false);
        onDone();
      }}
      className="flex items-center gap-1 text-xs font-semibold text-danger-600 hover:underline disabled:opacity-50"
    >
      <Icon name="close" size={12} />
      {ADMIN_TEXT.delete}
    </button>
  );
}

export function Row({ title, meta, children }: { title: string; meta: string; children?: ReactNode }) {
  return (
    <div className="flex flex-wrap items-center justify-between gap-3 border-b border-line py-3 last:border-b-0">
      <div className="min-w-0">
        <p className="truncate font-semibold text-ink-900">{title}</p>
        <p className="text-xs text-ink-3">{meta}</p>
      </div>
      <div className="flex shrink-0 items-center gap-3">{children}</div>
    </div>
  );
}

export function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="mt-8 first:mt-0">
      <h2 className="text-[15px] font-semibold text-ink-900">{title}</h2>
      <div className="mt-3 rounded-[var(--radius-card)] bg-surface p-4">{children}</div>
    </section>
  );
}

export function AdminTabs() {
  const pathname = usePathname();
  const sections = useAdminSections();

  return (
    <nav className="mt-5 flex gap-2 overflow-x-auto">
      {sections.map((section) => {
        const active = pathname === section.href;
        return (
          <Link
            key={section.href}
            href={section.href}
            aria-current={active ? 'page' : undefined}
            className={`inline-flex h-11 shrink-0 items-center gap-2 rounded-full px-4 text-sm font-semibold transition-colors ${
              active ? 'bg-brand text-on-brand' : 'bg-surface text-ink-2 hover:text-ink'
            }`}
          >
            <Icon name={section.icon} size={15} />
            {section.label}
          </Link>
        );
      })}
    </nav>
  );
}

export function AdminShell({
  title,
  description,
  adminOnly = false,
  children,
}: {
  title: string;
  description?: string;
  /** Раздел только для админа (роли); модератор его не видит. */
  adminOnly?: boolean;
  children: ReactNode;
}) {
  const { profile, loading } = useSchoolAuth();
  if (loading) return null;
  /*
    Без прав — не каркас админки с пустотой внутри, а честное «не для вас».
    Раньше ученик по прямой ссылке видел заголовок «Панель модерации» и
    вкладки разделов, а под ними ничего.
  */
  const allowed = adminOnly ? profile?.role === 'admin' : isStaff(profile?.role);
  if (!allowed) {
    return (
      <div className="mx-auto max-w-3xl px-4 py-16 sm:px-6">
        <EmptyState
          icon="lock"
          title={adminOnly ? 'Раздел для администратора' : 'Раздел для модераторов'}
          description={
            adminOnly
              ? 'Роли учителя, модератора и администратора раздаёт только администратор.'
              : 'Здесь проверяют события и материалы. Модераторов назначает администратор.'
          }
          action={<ButtonLink href="/events">Открыть афишу</ButtonLink>}
        />
      </div>
    );
  }
  return (
    <div className="mx-auto max-w-[1360px] px-4 py-5 sm:px-6 lg:py-8">
      <h1 className="text-[36px] leading-none text-ink sm:text-[52px]">{title}</h1>
      {description && <p className="mt-3 max-w-2xl text-[15px] text-ink-3">{description}</p>}
      <p className="mt-1 flex items-center gap-1.5 text-[13px] text-ink-3">
        <Icon name="shieldCheck" size={13} />
        {profile?.role === 'admin' ? 'Администратор' : 'Модератор'} · вход с 2FA
      </p>
      <AdminTabs />
      <div className="mt-5">{children}</div>
    </div>
  );
}
