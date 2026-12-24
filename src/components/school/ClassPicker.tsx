'use client';

/**
 * Выбор класса учеником: параллель и литера.
 *
 * Класс выбирает сам ученик, а не учитель: так списки классов собираются
 * без чьей-либо ручной работы. Литера необязательна, в маленьких школах её
 * нет. Плашка выбранного переезжает к нажатой плитке.
 */

import { useId, useState } from 'react';
import { NavPill } from '@/components/NavPill';
import { FieldShell } from '@/components/ui/fields';
import { haptic } from '@/lib/haptics';
import { useLang, type Dict } from '@/lib/i18n';
import { COMMON_LETTERS, SCHOOL_GRADES, describeSchoolError, normalizeClassLetter } from '@/lib/schools';

export interface ClassChoice {
  grade: number | null;
  /** null — без литеры, undefined — вписано что-то неверное. */
  letter: string | null | undefined;
}

export function classChosen(value: ClassChoice): value is { grade: number; letter: string | null } {
  return value.grade != null && value.letter !== undefined;
}

const TEXT: Dict<{ grade: string; gradeName: (n: number) => string; letter: string; none: string; other: string; otherLabel: string }> = {
  ru: { grade: 'Класс', gradeName: (n) => `${n} класс`, letter: 'Литера', none: 'Нет', other: 'Другая', otherLabel: 'Другая литера' },
  kk: { grade: 'Сынып', gradeName: (n) => `${n}-сынып`, letter: 'Литер', none: 'Жоқ', other: 'Басқа', otherLabel: 'Басқа литер' },
  en: { grade: 'Grade', gradeName: (n) => `Grade ${n}`, letter: 'Class letter', none: 'None', other: 'Other', otherLabel: 'Another letter' },
};

export function ClassPicker({
  value,
  onChange,
  checked = false,
}: {
  value: ClassChoice;
  onChange: (value: ClassChoice) => void;
  /** Уже нажали «Сохранить»: показать, чего не хватает. */
  checked?: boolean;
}) {
  const lang = useLang();
  const t = TEXT[lang];
  const id = useId();
  const common = (COMMON_LETTERS as readonly string[]).includes(value.letter ?? '');
  const [custom, setCustom] = useState(value.letter && !common ? value.letter : '');
  const noGrade = checked && value.grade == null;

  const tile = (active: boolean) =>
    `relative isolate h-12 rounded-[14px] text-base font-bold tabular-nums outline-none [--press:.9] focus-visible:ring-2 focus-visible:ring-brand focus-visible:ring-offset-2 focus-visible:ring-offset-surface ${
      active ? 'text-on-marker' : 'bg-surface-2 text-ink-2 hover:bg-line hover:text-ink'
    }`;
  const pickLetter = (letter: string | null) => {
    haptic();
    setCustom('');
    onChange({ ...value, letter });
  };

  return (
    <div className="space-y-5">
      <FieldShell id={`${id}-grade`} group label={t.grade} error={noGrade ? describeSchoolError('bad_grade', lang) : null}>
        <div tabIndex={-1} data-invalid={noGrade || undefined} className="grid grid-cols-6 gap-1.5 outline-none">
          {SCHOOL_GRADES.map((grade) => {
            const active = value.grade === grade;
            return (
              <button
                key={grade}
                type="button"
                aria-pressed={active}
                aria-label={t.gradeName(grade)}
                onClick={() => {
                  haptic();
                  onChange({ ...value, grade });
                }}
                className={tile(active)}
              >
                {active && <NavPill id={`${id}-grade`} className="rounded-[14px]" />}
                {grade}
              </button>
            );
          })}
        </div>
      </FieldShell>

      <FieldShell id={`${id}-letter`} group label={t.letter} optional error={value.letter === undefined ? describeSchoolError('bad_letter', lang) : null}>
        <div className="flex flex-wrap gap-1.5">
          <button type="button" aria-pressed={value.letter === null} onClick={() => pickLetter(null)} className={`${tile(value.letter === null)} px-4`}>
            {value.letter === null && <NavPill id={`${id}-letter`} className="rounded-[14px]" />}
            {t.none}
          </button>
          {COMMON_LETTERS.map((letter) => {
            const active = value.letter === letter;
            return (
              <button key={letter} type="button" aria-pressed={active} onClick={() => pickLetter(letter)} className={`${tile(active)} w-12`}>
                {active && <NavPill id={`${id}-letter`} className="rounded-[14px]" />}
                {letter}
              </button>
            );
          })}
          <span className="w-[104px]">
            <input
              value={custom}
              onChange={(event) => {
                const next = event.target.value.trim().slice(0, 2).toLocaleUpperCase();
                setCustom(next);
                onChange({ ...value, letter: normalizeClassLetter(next) });
              }}
              maxLength={2}
              autoComplete="off"
              autoCapitalize="characters"
              aria-label={t.otherLabel}
              aria-invalid={value.letter === undefined || undefined}
              placeholder={t.other}
              className={`aj-field !min-h-12 !rounded-[14px] !px-3 !py-0 text-center font-bold ${custom && value.letter ? '!bg-marker !text-on-marker' : ''}`}
            />
          </span>
        </div>
      </FieldShell>
    </div>
  );
}
