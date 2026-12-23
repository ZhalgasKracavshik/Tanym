'use client';

/**
 * Выбор интересов: готовые направления плюс свои.
 *
 * Готовые — чипами, по ним подбираются события. Свои добавляются полем
 * прямо в ряду чипов («+ Свой интерес» → ввод → Enter), без отдельной
 * формы: так же добавляют теги в Linear и Notion. Ограничения по
 * количеству для человека нет (в базе потолок 40 — столько никто не
 * наберёт), проверка строки — та же, что на сервере.
 *
 * Галочка у выбранного чипа выезжает, а не появляется скачком: ширина
 * анимируется через grid-template-columns 0fr → 1fr, без JS-замеров.
 */

import { useRef, useState } from 'react';
import { Icon } from '@/components/Icon';
import {
  CUSTOM_INTEREST_MAX,
  INTERESTS,
  INTERESTS_LIMIT,
  interestTitle,
  isKnownInterest,
  normalizeCustomInterest,
} from '@/lib/profileFields';
import type { Language } from '@/lib/types';

const TEXT: Record<Language, { add: string; placeholder: string; bad: string; dup: string; full: string; remove: (name: string) => string; yours: string }> = {
  ru: {
    add: 'Свой интерес',
    placeholder: 'Например: шахматы',
    bad: 'Только буквы, цифры и простые знаки, от 2 до 32 символов.',
    dup: 'Такой интерес уже есть.',
    full: 'Это максимум интересов в профиле.',
    remove: (name) => `Убрать «${name}»`,
    yours: 'Ваши',
  },
  kk: {
    add: 'Өз қызығушылығым',
    placeholder: 'Мысалы: шахмат',
    bad: 'Тек әріп, цифр және қарапайым белгілер, 2-ден 32 таңбаға дейін.',
    dup: 'Мұндай қызығушылық бар.',
    full: 'Профильдегі қызығушылықтардың шегі осы.',
    remove: (name) => `«${name}» алып тастау`,
    yours: 'Өзіңіздікі',
  },
  en: {
    add: 'Add your own',
    placeholder: 'For example: chess',
    bad: 'Letters, digits and simple symbols only, 2 to 32 characters.',
    dup: 'You already have this one.',
    full: 'That is the most a profile can hold.',
    remove: (name) => `Remove “${name}”`,
    yours: 'Yours',
  },
};

export function InterestPicker({
  value,
  onChange,
  lang,
  size = 'md',
}: {
  value: string[];
  onChange: (next: string[]) => void;
  lang: Language;
  size?: 'md' | 'lg';
}) {
  const t = TEXT[lang];
  const [adding, setAdding] = useState(false);
  const [draft, setDraft] = useState('');
  const [error, setError] = useState<string | null>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  const custom = value.filter((id) => !isKnownInterest(id));
  const chipH = size === 'lg' ? 'h-11 px-4 text-[15px]' : 'h-9 px-3.5 text-[13px]';

  function toggle(id: string) {
    onChange(value.includes(id) ? value.filter((item) => item !== id) : [...value, id]);
  }

  function commit(keepOpen: boolean) {
    const text = draft.trim();
    if (!text) {
      if (!keepOpen) setAdding(false);
      return;
    }
    const id = normalizeCustomInterest(text);
    if (!id) {
      setError(t.bad);
      return;
    }
    if (value.some((item) => item.toLowerCase() === id.toLowerCase())) {
      // Готовое направление, введённое руками, просто включаем.
      if (isKnownInterest(id) && !value.includes(id)) onChange([...value, id]);
      else setError(t.dup);
      setDraft('');
      return;
    }
    if (value.length >= INTERESTS_LIMIT) {
      setError(t.full);
      return;
    }
    onChange([...value, id]);
    setDraft('');
    setError(null);
    if (!keepOpen) setAdding(false);
  }

  return (
    <div>
      <div className="flex flex-wrap gap-2">
        {INTERESTS.map((item) => {
          const on = value.includes(item.id);
          return (
            <button
              key={item.id}
              type="button"
              aria-pressed={on}
              data-option
              onClick={() => toggle(item.id)}
              className={`inline-flex items-center rounded-full font-semibold transition-colors duration-150 ${chipH} ${
                on ? 'bg-marker text-on-marker' : 'bg-surface-2 text-ink-2 hover:bg-line hover:text-ink'
              }`}
            >
              {interestTitle(item.id, lang)}
              <span
                aria-hidden
                className={`grid transition-[grid-template-columns,margin] duration-200 ease-out ${
                  on ? 'ml-1.5 grid-cols-[1fr]' : 'ml-0 grid-cols-[0fr]'
                }`}
              >
                <span className="overflow-hidden">
                  <Icon name="check" size={size === 'lg' ? 15 : 13} />
                </span>
              </span>
            </button>
          );
        })}

        {custom.map((id) => (
          <span
            key={id}
            className={`inline-flex items-center gap-1 rounded-full bg-accent font-semibold text-on-brand ${chipH} pr-1.5`}
          >
            {id}
            <button
              type="button"
              onClick={() => onChange(value.filter((item) => item !== id))}
              aria-label={t.remove(id)}
              className="flex h-6 w-6 items-center justify-center rounded-full transition-colors hover:bg-black/20"
            >
              <Icon name="close" size={12} />
            </button>
          </span>
        ))}

        {adding ? (
          <span className={`inline-flex items-center rounded-full bg-surface-2 ring-2 ring-accent ${chipH} pr-1`}>
            <input
              ref={inputRef}
              autoFocus
              value={draft}
              maxLength={CUSTOM_INTEREST_MAX}
              placeholder={t.placeholder}
              aria-label={t.add}
              onChange={(event) => {
                setDraft(event.target.value);
                setError(null);
              }}
              onKeyDown={(event) => {
                if (event.key === 'Enter' || event.key === ',') {
                  event.preventDefault();
                  event.stopPropagation();
                  commit(true);
                } else if (event.key === 'Escape') {
                  setAdding(false);
                  setDraft('');
                  setError(null);
                } else if (event.key === 'Backspace' && !draft && custom.length) {
                  onChange(value.filter((item) => item !== custom[custom.length - 1]));
                }
              }}
              onBlur={() => commit(false)}
              className="w-40 bg-transparent font-semibold text-ink outline-none placeholder:font-medium placeholder:text-ink-3"
            />
            <button
              type="button"
              // mousedown, а не click: иначе blur поля закроет его раньше.
              onMouseDown={(event) => {
                event.preventDefault();
                commit(true);
                inputRef.current?.focus();
              }}
              aria-label={t.add}
              className="flex h-7 w-7 items-center justify-center rounded-full bg-accent text-on-brand"
            >
              <Icon name="plus" size={14} />
            </button>
          </span>
        ) : (
          <button
            type="button"
            onClick={() => setAdding(true)}
            className={`inline-flex items-center gap-1.5 rounded-full font-semibold text-accent transition-colors hover:bg-accent/10 ${chipH}`}
          >
            <Icon name="plus" size={size === 'lg' ? 16 : 14} />
            {t.add}
          </button>
        )}
      </div>
      {error && (
        <p role="alert" className="mt-2 text-xs font-semibold text-hot">
          {error}
        </p>
      )}
    </div>
  );
}
