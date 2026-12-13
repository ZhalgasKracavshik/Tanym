'use client';

/**
 * Сводка для завуча и учителей: только чтение, ничего нажимать не нужно.
 *
 * По классам — сколько учеников подключилось, сколько сохранили события и
 * сколько подали заявку. Ниже — рекомендации школы и отклик на них. Имён
 * учеников здесь нет: для пилота школе достаточно чисел.
 *
 * Колонка «Согласия» — сколько родителей подтвердили. Владелец школы, если
 * бумажные согласия класса уже собраны, отмечает класс одной кнопкой.
 */

import Link from '@/lib/navigation';
import { useEffect, useState } from 'react';
import {
  fetchSchoolRecommendations,
  fetchSchoolSummary,
  markClassConsent,
  removeRecommendation,
  type ClassSummary,
  type SchoolRecommendation,
} from '@/lib/supabase/schools';
import { classLabel, targetLabel } from '@/lib/schools';
import { daysLeftUntil, formatEventDate } from '@/lib/events';
import { pluralRu } from '@/lib/plural';
import { Icon } from '@/components/Icon';
import { Skeleton } from '@/components/ui';

const card = 'rounded-[var(--radius-card)] bg-surface';

export function SchoolSummary({ owner = false }: { owner?: boolean }) {
  const [classes, setClasses] = useState<ClassSummary[] | null>(null);
  const [recs, setRecs] = useState<SchoolRecommendation[] | null>(null);
  const [tick, setTick] = useState(0);
  const [marking, setMarking] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    Promise.all([fetchSchoolSummary(), fetchSchoolRecommendations()]).then(([summary, list]) => {
      if (cancelled) return;
      setClasses(summary);
      setRecs(list);
    });
    return () => {
      cancelled = true;
    };
  }, [tick]);

  if (!classes || !recs) return <Skeleton className="h-40 w-full" />;

  const total = classes.reduce(
    (sum, row) => ({
      students: sum.students + row.students,
      withSaves: sum.withSaves + row.withSaves,
      applied: sum.applied + row.applied,
      joinedWeek: sum.joinedWeek + row.joinedWeek,
      consented: sum.consented + row.consented,
    }),
    { students: 0, withSaves: 0, applied: 0, joinedWeek: 0, consented: 0 },
  );

  return (
    <div className="space-y-3">
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        <Stat label="Пришли за неделю" value={total.joinedWeek} />
        <Stat label="Сохранили события" value={total.withSaves} />
        <Stat label="Подали заявку" value={total.applied} />
        <Stat label="Рекомендаций" value={recs.length} />
      </div>
      <div className={`${card} p-2`}>
        <h2 className="px-3 pb-1 pt-3 text-[17px] font-bold text-ink-900">Классы</h2>
        {total.students > 0 && total.consented < total.students && (
          <p className="px-3 pb-2 text-xs leading-relaxed text-ink-3">
            Согласия родителей: {total.consented} из {total.students}. Ученики сами отправляют родителю ссылку из «Моего пути»
            {owner ? '. Если школа уже собрала бумажные согласия, нажмите «Собраны» у класса.' : '.'}
          </p>
        )}
        {classes.length === 0 ? (
          <p className="px-3 pb-3 text-sm text-ink-3">
            Пока никто не подключился. Отправьте ссылку для учеников в чаты классов или распечатайте{' '}
            <Link href="/school/poster" className="font-semibold text-brand-ink hover:underline">
              плакат с QR-кодом
            </Link>
            .
          </p>
        ) : (
          <table className="w-full text-sm">
            <thead>
              <tr className="text-left text-xs text-ink-3">
                <th className="px-4 py-2 font-medium">Класс</th>
                <th className="px-2 py-2 text-right font-medium">Учеников</th>
                <th className="px-2 py-2 text-right font-medium">Сохранили</th>
                <th className="px-2 py-2 text-right font-medium">Подали</th>
                <th className="px-4 py-2 text-right font-medium">Согласия</th>
              </tr>
            </thead>
            <tbody>
              {classes.map((row) => {
                const key = `${row.grade}-${row.classLetter ?? ''}`;
                const missing = row.students - row.consented;
                return (
                <tr key={key} className="even:bg-surface-2/60 [&>td:first-child]:rounded-l-[10px] [&>td:last-child]:rounded-r-[10px]">
                  <td className="px-4 py-2.5 font-bold text-ink-900">{classLabel(row.grade, row.classLetter)}</td>
                  <td className="px-2 py-2 text-right tabular-nums text-ink-2">{row.students}</td>
                  <td className="px-2 py-2 text-right tabular-nums text-ink-2">{row.withSaves}</td>
                  <td className="px-2 py-2 text-right tabular-nums text-ink-2">{row.applied}</td>
                  <td className="px-4 py-2 text-right tabular-nums text-ink-2">
                    <span className={missing === 0 ? 'text-ok' : undefined}>
                      {row.consented}/{row.students}
                    </span>
                    {owner && missing > 0 && row.grade != null && (
                      <button
                        type="button"
                        disabled={marking === key}
                        title="Бумажные согласия этого класса уже собраны в школе"
                        onClick={async () => {
                          if (!window.confirm(`Согласия родителей ${classLabel(row.grade, row.classLetter)} собраны на бумаге? Отметим ${missing} ${pluralRu(missing, 'ученика', 'учеников', 'учеников')}.`)) return;
                          setMarking(key);
                          await markClassConsent(row.grade!, row.classLetter);
                          setMarking(null);
                          setTick((value) => value + 1);
                        }}
                        className="ml-2 text-xs font-semibold text-brand-ink hover:underline disabled:opacity-50"
                      >
                        Собраны
                      </button>
                    )}
                  </td>
                </tr>
                );
              })}
            </tbody>
          </table>
        )}
      </div>

      <div className={`${card} p-2`}>
        <div className="flex items-center justify-between gap-3 p-3">
          <div>
            <p className="text-[17px] font-bold text-ink-900">Рекомендации школы</p>
            <p className="mt-0.5 text-xs text-ink-3">Откройте событие в афише и нажмите «Рекомендовать классу».</p>
          </div>
          <Link
            href="/events"
            className="t-lift inline-flex h-10 shrink-0 items-center gap-1.5 rounded-[var(--radius-control)] bg-marker px-3.5 text-sm font-bold text-on-marker"
          >
            Выбрать в афише
            <Icon name="arrow-right" size={14} />
          </Link>
        </div>
        {recs.length > 0 && (
          <ul className="mt-4 space-y-1.5">
            {recs.map((rec) => {
              const left = daysLeftUntil(rec.registrationDeadline);
              const pct = rec.targeted ? Math.round((rec.applied / rec.targeted) * 100) : 0;
              const savedPct = rec.targeted ? Math.round((rec.saved / rec.targeted) * 100) : 0;
              return (
                <li key={rec.id} className="group flex items-center gap-3 rounded-[var(--radius-control)] bg-surface-2 p-3 sm:gap-4">
                  {/* Срок: сколько дней осталось подать заявку */}
                  <span
                    className={`flex h-12 w-12 shrink-0 flex-col items-center justify-center rounded-[10px] leading-none ${
                      left <= 3 ? 'bg-hot text-white' : 'bg-bg text-ink'
                    }`}
                  >
                    <span className="text-[17px] font-extrabold tabular-nums">{Math.max(left, 0)}</span>
                    <span className="mt-0.5 text-[10px] font-semibold opacity-70">{pluralRu(Math.max(left, 0), 'день', 'дня', 'дней')}</span>
                  </span>
                  <div className="min-w-0 flex-1">
                    <Link href={`/events/${rec.eventId}`} className="block truncate text-[15px] font-bold text-ink-900 hover:text-accent">
                      {rec.title}
                    </Link>
                    <p className="truncate text-xs text-ink-3">
                      {targetLabel(rec.grade, rec.classLetter)} · до {formatEventDate(rec.registrationDeadline, 'ru')}
                      {rec.teacherName ? ` · ${rec.teacherName}` : ''}
                    </p>
                  </div>
                  {/* Воронка: из адресатов сохранили → подали. Кольцо — доля подавших. */}
                  <div className="hidden shrink-0 items-center gap-4 sm:flex">
                    <Metric value={rec.saved} label="сохранили" tone="text-gold" />
                    <Metric value={rec.applied} label="подали" tone="text-ok" />
                  </div>
                  <Ring pct={pct} savedPct={savedPct} title={`Из ${rec.targeted}: сохранили ${rec.saved}, подали ${rec.applied}`} />
                  <button
                    type="button"
                    aria-label="Убрать рекомендацию"
                    onClick={async () => {
                      await removeRecommendation(rec.id);
                      setTick((value) => value + 1);
                    }}
                    className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-ink-3 opacity-60 transition hover:bg-line hover:text-hot hover:opacity-100 group-hover:opacity-100"
                  >
                    <Icon name="close" size={14} />
                  </button>
                </li>
              );
            })}
          </ul>
        )}
      </div>
    </div>
  );
}

function Metric({ value, label, tone }: { value: number; label: string; tone: string }) {
  return (
    <div className="text-right">
      <p className={`text-[17px] font-extrabold leading-none tabular-nums ${tone}`}>{value}</p>
      <p className="mt-1 text-[11px] font-semibold text-ink-3">{label}</p>
    </div>
  );
}

/** Кольцо прогресса: зелёным — подали, жёлтым под ним — сохранили. */
function Ring({ pct, savedPct, title }: { pct: number; savedPct: number; title: string }) {
  const r = 17;
  const c = 2 * Math.PI * r;
  return (
    <span className="relative flex h-11 w-11 shrink-0 items-center justify-center" title={title} aria-label={title} role="img">
      <svg viewBox="0 0 40 40" className="absolute inset-0 -rotate-90">
        <circle cx="20" cy="20" r={r} fill="none" strokeWidth="4" className="stroke-line" />
        <circle cx="20" cy="20" r={r} fill="none" strokeWidth="4" strokeLinecap="round" className="stroke-gold" strokeDasharray={`${(savedPct / 100) * c} ${c}`} />
        <circle cx="20" cy="20" r={r} fill="none" strokeWidth="4" strokeLinecap="round" className="stroke-ok" strokeDasharray={`${(pct / 100) * c} ${c}`} />
      </svg>
      <span className="text-[11px] font-extrabold tabular-nums text-ink">{pct}%</span>
    </span>
  );
}

function Stat({ label, value, hint }: { label: string; value: number; hint?: string }) {
  return (
    <div className={`${card} p-4`}>
      <p className="text-[13px] font-semibold text-ink-3">{label}</p>
      <p className="mt-2 text-[34px] font-extrabold leading-none tracking-[-0.03em] tabular-nums text-ink-900">{value}</p>
      {hint && <p className="mt-1 text-xs font-semibold text-ok">{hint}</p>}
    </div>
  );
}
