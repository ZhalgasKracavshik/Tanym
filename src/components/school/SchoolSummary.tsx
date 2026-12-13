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
import { formatEventDate } from '@/lib/events';
import { pluralRu } from '@/lib/plural';
import { Icon } from '@/components/Icon';
import { Skeleton } from '@/components/ui';

const card = 'rounded-[var(--radius-card)] border border-line bg-surface';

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
      <div className={card}>
        <div className="grid grid-cols-2 gap-px overflow-hidden rounded-t-[var(--radius-card)] bg-line sm:grid-cols-4">
          <Stat label="Учеников" value={total.students} hint={total.joinedWeek ? `+${total.joinedWeek} за неделю` : undefined} />
          <Stat label="Сохранили события" value={total.withSaves} />
          <Stat label="Подали заявку" value={total.applied} />
          <Stat label="Рекомендаций" value={recs.length} />
        </div>
        {total.students > 0 && total.consented < total.students && (
          <p className="border-t border-line px-4 py-3 text-xs text-ink-3">
            Согласия родителей: {total.consented} из {total.students}. Ученики сами отправляют родителю ссылку из «Моего пути»
            {owner ? '. Если школа уже собрала бумажные согласия, нажмите «Собраны» у класса.' : '.'}
          </p>
        )}
        {classes.length === 0 ? (
          <p className="p-4 text-sm text-ink-3">
            Пока никто не подключился. Отправьте ссылку для учеников в чаты классов или распечатайте{' '}
            <Link href="/school/poster" className="font-semibold text-brand-ink hover:underline">
              плакат с QR-кодом
            </Link>
            .
          </p>
        ) : (
          <table className="w-full text-sm">
            <thead>
              <tr className="border-t border-line text-left text-xs text-ink-3">
                <th className="px-4 py-2 font-medium">Класс</th>
                <th className="px-2 py-2 text-right font-medium">Учеников</th>
                <th className="px-2 py-2 text-right font-medium">Сохранили</th>
                <th className="px-2 py-2 text-right font-medium">Подали</th>
                <th className="px-4 py-2 text-right font-medium">Согласия</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-line border-t border-line">
              {classes.map((row) => {
                const key = `${row.grade}-${row.classLetter ?? ''}`;
                const missing = row.students - row.consented;
                return (
                <tr key={key}>
                  <td className="px-4 py-2 font-semibold text-ink-900">{classLabel(row.grade, row.classLetter)}</td>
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

      <div className={card}>
        <div className="flex items-center justify-between gap-3 p-4">
          <div>
            <p className="text-sm font-semibold text-ink-900">Рекомендации школы</p>
            <p className="mt-0.5 text-xs text-ink-3">Откройте событие в афише и нажмите «Рекомендовать классу».</p>
          </div>
          <Link href="/events" className="shrink-0 text-sm font-semibold text-brand-ink hover:underline">
            Афиша
          </Link>
        </div>
        {recs.length > 0 && (
          <ul className="divide-y divide-line border-t border-line">
            {recs.map((rec) => (
              <li key={rec.id} className="flex items-start gap-3 px-4 py-3">
                <div className="min-w-0 flex-1">
                  <Link href={`/events/${rec.eventId}`} className="block truncate text-sm font-semibold text-ink-900 hover:underline">
                    {rec.title}
                  </Link>
                  <p className="text-xs text-ink-3">
                    {targetLabel(rec.grade, rec.classLetter)} · до {formatEventDate(rec.registrationDeadline, 'ru')}
                    {rec.teacherName ? ` · ${rec.teacherName}` : ''}
                  </p>
                  <p className="mt-1 text-xs text-ink-2">
                    Из {rec.targeted}: сохранили {rec.saved}, подали {rec.applied}
                  </p>
                </div>
                <button
                  type="button"
                  aria-label="Убрать рекомендацию"
                  onClick={async () => {
                    await removeRecommendation(rec.id);
                    setTick((value) => value + 1);
                  }}
                  className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-ink-3 hover:bg-surface-2 hover:text-hot"
                >
                  <Icon name="close" size={14} />
                </button>
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
  );
}

function Stat({ label, value, hint }: { label: string; value: number; hint?: string }) {
  return (
    <div className="bg-surface p-4">
      <p className="text-xs text-ink-3">{label}</p>
      <p className="mt-0.5 text-2xl font-bold tabular-nums text-ink-900">{value}</p>
      {hint && <p className="text-xs text-ok">{hint}</p>}
    </div>
  );
}
