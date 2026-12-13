'use client';

/**
 * Выбор класса учеником: параллель и литера.
 *
 * Класс выбирает сам ученик, а не учитель: так списки классов собираются
 * без чьей-либо ручной работы. Литера необязательна — в маленьких школах
 * её нет.
 */

import { useState } from 'react';
import { COMMON_LETTERS, SCHOOL_GRADES, normalizeClassLetter } from '@/lib/schools';

export interface ClassChoice {
  grade: number | null;
  /** null — без литеры, undefined — вписано что-то неверное. */
  letter: string | null | undefined;
}

export function ClassPicker({ value, onChange }: { value: ClassChoice; onChange: (value: ClassChoice) => void }) {
  const [custom, setCustom] = useState(
    value.letter && !(COMMON_LETTERS as readonly string[]).includes(value.letter) ? value.letter : '',
  );

  const chip = (active: boolean) =>
    `min-h-11 rounded-[var(--radius-control)] border text-sm font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-500 ${
      active ? 'border-brand bg-brand text-on-brand' : 'border-line bg-surface text-ink-900 hover:bg-surface-2'
    }`;

  return (
    <div className="space-y-4">
      <fieldset>
        <legend className="text-sm font-semibold text-ink-900">Класс</legend>
        <div className="mt-2 grid grid-cols-6 gap-1.5">
          {SCHOOL_GRADES.map((grade) => (
            <button
              key={grade}
              type="button"
              aria-pressed={value.grade === grade}
              onClick={() => onChange({ ...value, grade })}
              className={chip(value.grade === grade)}
            >
              {grade}
            </button>
          ))}
        </div>
      </fieldset>

      <fieldset>
        <legend className="text-sm font-semibold text-ink-900">
          Литера <span className="font-normal text-ink-3">— если есть</span>
        </legend>
        <div className="mt-2 flex flex-wrap gap-1.5">
          <button
            type="button"
            aria-pressed={value.letter === null}
            onClick={() => {
              setCustom('');
              onChange({ ...value, letter: null });
            }}
            className={`${chip(value.letter === null)} px-3`}
          >
            Нет
          </button>
          {COMMON_LETTERS.map((letter) => (
            <button
              key={letter}
              type="button"
              aria-pressed={value.letter === letter}
              onClick={() => {
                setCustom('');
                onChange({ ...value, letter });
              }}
              className={`${chip(value.letter === letter)} w-11`}
            >
              {letter}
            </button>
          ))}
          <input
            value={custom}
            onChange={(event) => {
              const next = event.target.value.slice(0, 2);
              setCustom(next);
              onChange({ ...value, letter: next.trim() ? normalizeClassLetter(next) : null });
            }}
            maxLength={2}
            placeholder="Другая"
            aria-label="Другая литера"
            className="min-h-11 w-24 rounded-[var(--radius-control)] border border-transparent bg-surface-2 px-3 text-sm uppercase text-ink-900 placeholder:normal-case placeholder:text-ink-3 focus:border-brand focus:outline-none"
          />
        </div>
        {value.letter === undefined && (
          <p className="mt-1.5 text-xs font-semibold text-hot">Одна или две буквы, например «Б» или «Ә».</p>
        )}
      </fieldset>
    </div>
  );
}
