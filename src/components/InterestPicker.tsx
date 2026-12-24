'use client';

/**
 * Выбор интересов: готовые направления плюс свои.
 *
 * Готовые лежат теми же чипами, что и фильтры, по ним подбираются события.
 * Свой добавляется полем прямо в ряду чипов: «+ Свой интерес», ввод, Enter.
 * Так же добавляют теги в Linear и Notion, отдельная форма не нужна.
 * Проверка строки та же, что на сервере.
 */

import { useRef, useState } from 'react';
import { Icon } from '@/components/Icon';
import { Chip } from '@/components/ui/Segmented';
import type { Dict } from '@/lib/i18n';
import { haptic } from '@/lib/haptics';
import {
  CUSTOM_INTEREST_MAX,
  INTERESTS,
  INTERESTS_LIMIT,
  interestTitle,
  isKnownInterest,
  normalizeCustomInterest,
} from '@/lib/profileFields';
import type { Language } from '@/lib/types';

const TEXT: Dict<{ add: string; placeholder: string; confirm: string; bad: string; dup: string; full: string; remove: (name: string) => string }> = {
  ru: {
    add: 'Свой интерес',
    placeholder: 'Например: шахматы',
    confirm: 'Добавить интерес',
    bad: 'Только буквы, цифры и простые знаки, от 2 до 32 символов.',
    dup: 'Такой интерес уже есть.',
    full: 'Это максимум интересов в профиле.',
    remove: (name) => `Убрать «${name}»`,
  },
  kk: {
    add: 'Өз қызығушылығым',
    placeholder: 'Мысалы: шахмат',
    confirm: 'Қызығушылық қосу',
    bad: 'Тек әріп, цифр және қарапайым белгілер, 2-ден 32 таңбаға дейін.',
    dup: 'Мұндай қызығушылық бар.',
    full: 'Профильдегі қызығушылықтардың шегі осы.',
    remove: (name) => `«${name}» алып тастау`,
  },
  en: {
    add: 'Add your own',
    placeholder: 'For example: chess',
    confirm: 'Add interest',
    bad: 'Letters, digits and simple symbols only, 2 to 32 characters.',
    dup: 'You already have this one.',
    full: 'That is the most a profile can hold.',
    remove: (name) => `Remove “${name}”`,
  },
};

export function InterestPicker({
  value,
  onChange,
  lang,
  onSurface = true,
  own = true,
}: {
  value: string[];
  onChange: (next: string[]) => void;
  lang: Language;
  /** Чипы лежат на карточке, а не на фоне страницы. */
  onSurface?: boolean;
  /** Можно дописать своё. У предметов учителя нельзя: по своим словам ничего не подобрать. */
  own?: boolean;
}) {
  const t = TEXT[lang];
  const [adding, setAdding] = useState(false);
  const [draft, setDraft] = useState('');
  const [error, setError] = useState<string | null>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  const custom = value.filter((id) => !isKnownInterest(id));

  function toggle(id: string) {
    haptic();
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
      setError(t.dup);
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
        {INTERESTS.map((item) => (
          <Chip key={item.id} steady selected={value.includes(item.id)} onSurface={onSurface} onClick={() => toggle(item.id)}>
            {interestTitle(item.id, lang)}
          </Chip>
        ))}

        {custom.map((id) => (
          <button
            key={id}
            type="button"
            aria-label={t.remove(id)}
            onClick={() => toggle(id)}
            className="aj-pop inline-flex min-h-10 max-w-full items-center gap-1.5 rounded-full bg-marker pl-4 pr-3 text-[14.5px] font-semibold text-on-marker outline-none focus-visible:ring-2 focus-visible:ring-brand focus-visible:ring-offset-2 focus-visible:ring-offset-surface pointer-coarse:min-h-11"
          >
            <span className="truncate">{id}</span>
            <Icon name="close" size={15} strokeWidth={2.4} />
          </button>
        ))}

        {own && adding ? (
          <span className={`inline-flex min-h-10 items-center rounded-full pl-4 pr-1 ring-2 ring-brand pointer-coarse:min-h-11 ${onSurface ? 'bg-surface-2' : 'bg-surface'}`}>
            <input
              ref={inputRef}
              autoFocus
              // Поле открылось у нижнего края: поднимаем его из-под панели «Сохранить».
              onFocus={(event) => event.currentTarget.scrollIntoView({ block: 'nearest' })}
              value={draft}
              maxLength={CUSTOM_INTEREST_MAX}
              placeholder={t.placeholder}
              aria-label={t.add}
              aria-invalid={error ? true : undefined}
              enterKeyHint="done"
              autoComplete="off"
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
              className="w-44 bg-transparent text-base font-semibold text-ink outline-none placeholder:font-medium placeholder:text-ink-3"
            />
            <button
              type="button"
              aria-label={t.confirm}
              // Поле не теряет фокус: иначе оно закроется раньше, чем нажатие дойдёт.
              onMouseDown={(event) => event.preventDefault()}
              onClick={() => {
                commit(true);
                inputRef.current?.focus();
              }}
              className="grid h-9 w-9 place-items-center rounded-full bg-marker text-on-marker outline-none focus-visible:ring-2 focus-visible:ring-brand focus-visible:ring-offset-2"
            >
              <Icon name="plus" size={18} strokeWidth={2.4} />
            </button>
          </span>
        ) : own ? (
          <button
            type="button"
            onClick={() => setAdding(true)}
            className="inline-flex min-h-10 items-center gap-1.5 rounded-full bg-brand-soft pl-3 pr-4 text-[14.5px] font-bold text-brand-ink outline-none focus-visible:ring-2 focus-visible:ring-brand pointer-coarse:min-h-11"
          >
            <Icon name="plus" size={18} strokeWidth={2.2} />
            {t.add}
          </button>
        ) : null}
      </div>
      <div className="aj-note" data-show={!!error}>
        <div>
          <p role={error ? 'alert' : undefined} className="pt-2.5 text-sm font-semibold leading-snug text-hot">
            {error}
          </p>
        </div>
      </div>
    </div>
  );
}
