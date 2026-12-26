'use client';

/**
 * Код по клеточкам: от ребёнка, от школы, из приложения для входа.
 *
 * Поле одно, клетки только рисуют набранное. Поэтому вставка, подстановка
 * кода из сообщения и «стереть» работают как в обычном поле, а программа
 * чтения с экрана слышит одну подпись, а не восемь. Курсор всегда стоит в
 * конце: код короткий, ошибку проще стереть, чем править посередине.
 *
 * Вставить можно и целую ссылку: код из неё достаёт `clean`.
 */

import { useId, useState, type InputHTMLAttributes, type ReactNode, type SyntheticEvent } from 'react';
import { latinCode } from '@/lib/schools';
import { FieldShell } from './fields';

const digits = (raw: string) => raw.replace(/\D/g, '');

export function CodeField({
  label,
  hint,
  error,
  className,
  value,
  onChange,
  onComplete,
  length = 8,
  group = 4,
  numeric = false,
  clean = numeric ? digits : latinCode,
  plain = false,
  done = false,
  id,
  ...props
}: Omit<InputHTMLAttributes<HTMLInputElement>, 'value' | 'onChange' | 'className' | 'type' | 'maxLength'> & {
  label: ReactNode;
  hint?: ReactNode;
  error?: string | null;
  className?: string;
  /** Код без пробелов. */
  value: string;
  onChange: (code: string) => void;
  /** Набран последний знак: можно проверять, не дожидаясь кнопки. */
  onComplete?: (code: string) => void;
  length?: number;
  /** Через сколько клеток просвет: по четыре код легче диктовать. */
  group?: number;
  numeric?: boolean;
  clean?: (raw: string) => string;
  /** Клетки лежат прямо на фоне страницы, а не на карточке. */
  plain?: boolean;
  /** Код принят: клетки зеленеют одна за другой. */
  done?: boolean;
}) {
  const autoId = useId();
  const fieldId = id ?? autoId;
  const [whole, setWhole] = useState(false);
  const active = Math.min(value.length, length - 1);

  function type(raw: string) {
    const next = clean(raw).slice(0, length);
    onChange(next);
    if (next.length === length && value.length < length) onComplete?.(next);
  }

  function holdCaret({ currentTarget: input }: SyntheticEvent<HTMLInputElement>) {
    const end = input.value.length;
    const all = end > 0 && input.selectionStart === 0 && input.selectionEnd === end;
    setWhole(all);
    if (!all && (input.selectionStart !== end || input.selectionEnd !== end)) input.setSelectionRange(end, end);
  }

  return (
    <FieldShell id={fieldId} label={label} hint={hint} error={error} className={className}>
      <div className={`aj-code ${plain ? 'aj-field-plain' : ''}`} data-bad={!!error} data-whole={whole} data-done={done}>
        {Array.from({ length }, (_, index) => {
          const sign = value[index];
          return (
            <span
              key={index}
              aria-hidden
              className="aj-code-cell"
              data-active={index === active}
              data-filled={Boolean(sign)}
              data-gap={index > 0 && index % group === 0}
              style={{ '--i': index } as React.CSSProperties}
            >
              {sign ? (
                <span key={sign} className="aj-code-sign">
                  {sign}
                </span>
              ) : (
                index === active && <span className="aj-code-caret" />
              )}
            </span>
          );
        })}
        <input
          autoComplete="off"
          autoCapitalize={numeric ? undefined : 'characters'}
          inputMode={numeric ? 'numeric' : undefined}
          autoCorrect="off"
          spellCheck={false}
          {...props}
          id={fieldId}
          type="text"
          value={value}
          onChange={(event) => type(event.target.value)}
          onSelect={holdCaret}
          aria-invalid={error ? true : undefined}
          aria-describedby={error ? `${fieldId}-error` : hint ? `${fieldId}-hint` : undefined}
        />
      </div>
    </FieldShell>
  );
}
