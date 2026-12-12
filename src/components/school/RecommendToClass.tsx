'use client';

/**
 * «Рекомендовать классу» на странице события — для учителей школы.
 *
 * Одно нажатие: выбрать, кому (вся школа, параллель или класс), и при
 * желании короткий комментарий. Ученики увидят событие наверху «Моего
 * пути» с именем учителя. Никому, кроме активного учителя или владельца
 * школы, блок не показывается; проверяет всё равно база.
 */

import { useState } from 'react';
import { recommendEvent, useMySchool } from '@/lib/supabase/schools';
import { describeSchoolError, normalizeClassLetter, SCHOOL_GRADES, targetLabel } from '@/lib/schools';
import { Icon } from '@/components/Icon';
import { Button } from '@/components/ui';

type Scope = 'school' | 'grade' | 'class';

const field =
  'min-h-11 w-full rounded-[var(--radius-control)] border border-line bg-surface px-3 text-sm text-ink-900 placeholder:text-ink-3 focus:border-brand focus:outline-none';

export function RecommendToClass({ eventId }: { eventId: string }) {
  const { school } = useMySchool();
  const [open, setOpen] = useState(false);
  const [scope, setScope] = useState<Scope>('grade');
  const [grade, setGrade] = useState<number>(9);
  const [letter, setLetter] = useState('');
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState<string | null>(null);

  if (!school || school.role === 'student' || school.status !== 'active') return null;

  async function send() {
    setError(null);
    const cleanLetter = scope === 'class' ? normalizeClassLetter(letter) : null;
    if (scope === 'class' && !cleanLetter) {
      setError(describeSchoolError('bad_letter'));
      return;
    }
    const targetGrade = scope === 'school' ? null : grade;
    setBusy(true);
    const result = await recommendEvent(eventId, targetGrade, cleanLetter ?? null, note);
    setBusy(false);
    if (!result.ok) {
      setError(describeSchoolError(result.error));
      return;
    }
    setDone(targetLabel(targetGrade, cleanLetter ?? null));
    setOpen(false);
  }

  if (done && !open) {
    return (
      <p className="mt-3 flex items-center gap-1.5 border-t border-line pt-3 text-xs text-ink-2">
        <Icon name="check" size={14} className="text-ok" />
        Рекомендовано {done}. Ученики увидят на «Моём пути».
        <button type="button" onClick={() => setOpen(true)} className="ml-auto font-semibold text-brand-ink hover:underline">
          Ещё
        </button>
      </p>
    );
  }

  if (!open) {
    return (
      <button
        type="button"
        onClick={() => setOpen(true)}
        className="mt-3 flex w-full items-center justify-center gap-2 rounded-[var(--radius-control)] border border-line bg-surface px-3 py-2.5 text-sm font-semibold text-ink-900 hover:bg-surface-2"
      >
        <Icon name="megaphone" size={16} />
        Рекомендовать классу
      </button>
    );
  }

  const tab = (value: Scope, label: string) => (
    <button
      type="button"
      aria-pressed={scope === value}
      onClick={() => setScope(value)}
      className={`flex-1 rounded-[8px] px-2 py-1.5 text-xs font-semibold ${
        scope === value ? 'bg-surface text-ink-900 shadow-[var(--shadow-1)]' : 'text-ink-3'
      }`}
    >
      {label}
    </button>
  );

  return (
    <div className="mt-3 space-y-3 border-t border-line pt-3">
      <p className="text-sm font-semibold text-ink-900">Кому рекомендовать</p>
      <div className="flex gap-1 rounded-[10px] bg-surface-2 p-1">
        {tab('school', 'Всей школе')}
        {tab('grade', 'Параллели')}
        {tab('class', 'Классу')}
      </div>
      {scope !== 'school' && (
        <div className="flex gap-2">
          <select
            value={grade}
            onChange={(event) => setGrade(Number(event.target.value))}
            aria-label="Класс"
            className={`${field} w-24`}
          >
            {SCHOOL_GRADES.map((value) => (
              <option key={value} value={value}>
                {value}
              </option>
            ))}
          </select>
          {scope === 'class' && (
            <input
              value={letter}
              onChange={(event) => setLetter(event.target.value.slice(0, 2))}
              placeholder="Литера, например Б"
              aria-label="Литера"
              className={`${field} uppercase placeholder:normal-case`}
            />
          )}
        </div>
      )}
      <textarea
        value={note}
        onChange={(event) => setNote(event.target.value.slice(0, 200))}
        rows={2}
        placeholder="Комментарий, необязательно: «Подойдёт тем, кто ходит на кружок»"
        aria-label="Комментарий"
        className={`${field} py-2`}
      />
      {error && <p className="text-xs font-semibold text-hot">{error}</p>}
      <div className="flex gap-2">
        <Button type="button" onClick={send} loading={busy}>
          Рекомендовать
        </Button>
        <Button type="button" variant="secondary" onClick={() => setOpen(false)}>
          Отмена
        </Button>
      </div>
    </div>
  );
}
