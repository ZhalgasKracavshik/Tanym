'use client';

/**
 * Сводка панели администратора.
 *
 * Первый экран отвечает на один вопрос: что требует внимания сегодня.
 * Раньше панель открывалась свитком из шести списков, и «две заявки на
 * проверке» приходилось искать глазами среди сотни опубликованных записей.
 *
 * Числа, требующие действия, вынесены наверх и подсвечены; всё остальное
 * лежит карточками разделов, куда можно зайти, когда понадобится.
 */

import Link from '@/lib/navigation';
import { Suspense } from 'react';
import { useState } from 'react';
import { useStore } from '@/components/StoreProvider';
import { SchoolAuthGate } from '@/components/SchoolAuthGate';
import { Icon } from '@/components/Icon';
import { Card, Skeleton } from '@/components/ui';
import { AdminShell, useAdminSections, useCount } from './parts';
import { pluralRu } from '@/lib/plural';

// У модераторов нет доступа к подтверждениям учеников. Запросов от их имени тоже нет.
function AdminOverview() {
  const pendingAchievements = useCount('portfolio_achievements', 0, ['status', 'pending']);
  return <Overview pendingAchievements={pendingAchievements} />;
}

function Overview({ pendingAchievements }: { pendingAchievements?: number | null }) {
  const [refreshKey] = useState(0);

  // Предложенные события — главная очередь пилота.
  const pendingEvents = useCount('published_events', refreshKey, ['status', 'pending']);
  const pendingListings = useCount('published_listings', refreshKey, ['status', 'pending']);
  const pendingMaterials = useCount('archive_materials', refreshKey, ['status', 'pending']);
  const students = useCount('profiles', refreshKey, ['role', 'student']);
  const events = useCount('published_events', refreshKey);
  const sections = useAdminSections();

  const showAchievements = pendingAchievements !== undefined;
  const waiting = (pendingEvents ?? 0) + (pendingListings ?? 0) + (pendingMaterials ?? 0) + (pendingAchievements ?? 0);

  return (
    <div>
      {/*
        Строка «требует внимания» набрана крупно и отделена от остального.
        Если ждать нечего — так и написано словами, а не нулём: ноль в
        крупной рамке читается как поломка, а фраза как спокойствие.
      */}
      <Card
        className={waiting > 0 ? 'border-accent-200 bg-accent-50' : ''}
      >
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <p className="text-xs font-semibold uppercase tracking-[0.16em] text-ink-400">
              Требует внимания
            </p>
            {pendingEvents === null || pendingListings === null || pendingMaterials === null || pendingAchievements === null ? (
              <Skeleton className="mt-2 h-9 w-40" />
            ) : waiting > 0 ? (
              <p className="mt-1 text-3xl font-medium text-ink-900">
                {waiting}
                <span className="ml-2 text-base font-medium text-ink-500">
                  {pluralRu(waiting, 'заявка', 'заявки', 'заявок')} на проверке
                </span>
              </p>
            ) : (
              <p className="mt-1 text-lg font-medium text-ink-700">Всё проверено</p>
            )}
          </div>

          {waiting > 0 && (
            <Link
              href="/admin/moderation"
              className="inline-flex items-center gap-2 rounded-[var(--radius-pill)] px-4 py-2.5 text-sm font-semibold bg-ink-900 text-bg transition-colors hover:bg-ink-800 shadow-[var(--shadow-lift)]"
                    >
              Перейти к проверке
              <Icon name="arrowRight" size={16} />
            </Link>
          )}
        </div>
      </Card>

      <div className={showAchievements ? 'mt-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-4' : 'mt-6 grid gap-4 sm:grid-cols-3'}>
        {showAchievements && <Stat label="Достижения на проверке" value={pendingAchievements} />}
        <Stat label="События на проверке" value={pendingEvents} />
        <Stat label="Объявления на проверке" value={pendingListings} />
        <Stat label="Материалы на проверке" value={pendingMaterials} />
      </div>

      <div className="mt-10 grid gap-4 sm:grid-cols-2">
        {sections.filter((section) => section.href !== '/admin').map((section) => (
          <Link key={section.href} href={section.href} className="group">
            <Card className="h-full transition-all duration-150 group-hover:border-brand-300 group-hover:shadow-[var(--shadow-lift)]">
              <span className="flex h-11 w-11 items-center justify-center rounded-[var(--radius-control)] bg-brand-50 text-brand-600">
                <Icon name={section.icon} size={20} />
              </span>
              <h2 className="mt-4 font-medium text-ink-900">{section.label}</h2>
              <p className="mt-1 text-sm text-ink-500">
                {showAchievements && section.href === '/admin/moderation'
                  ? 'Достижения учеников, события, объявления и материалы на проверке'
                  : section.hint}
              </p>
            </Card>
          </Link>
        ))}
      </div>

      <p className="mt-8 text-xs text-ink-400">
        Учеников: {students ?? '—'} · событий в афише: {events ?? '—'}. Удалить или отредактировать их можно в разделе «Контент».
      </p>
    </div>
  );
}

function Stat({ label, value }: { label: string; value: number | null }) {
  return (
    <div className="rounded-[var(--radius-control)] border border-ink-200 bg-surface p-4">
      <p className="text-xs font-medium uppercase tracking-wide text-ink-400">{label}</p>
      {value === null ? (
        <Skeleton className="mt-2 h-8 w-12" />
      ) : (
        <p className="mt-1 text-2xl font-medium tabular-nums text-ink-900">{value}</p>
      )}
    </div>
  );
}

export default function AdminPage() {
  const { state } = useStore();

  return (
    <AdminShell title="Панель модерации" description="Что ждёт проверки и что происходит на платформе.">
      <Suspense fallback={null}>
        <SchoolAuthGate requireRole={['admin', 'moderator']} language={state.language}>
          {(profile) => profile.role === 'admin' ? <AdminOverview /> : <Overview />}
        </SchoolAuthGate>
      </Suspense>
    </AdminShell>
  );
}
