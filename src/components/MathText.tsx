/**
 * Вывод текста с формулами.
 *
 * Компонент без состояния и без хуков — намеренно: он одинаково работает
 * и в серверных, и в клиентских частях, а вставлять его нужно почти в
 * каждое место, где показывается условие, подсказка или разбор.
 *
 * Шрифт тот же, что у остального текста: формула с засечками посреди
 * переписки выглядела бы вставкой из другого документа. Правятся степени,
 * индексы и знаки действий.
 */

import { Fragment } from 'react';
import { formatMath } from '@/lib/mathText';

export function MathText({ children }: { children: string }) {
  return (
    <span className="math-text">
      {formatMath(children).map((part, index) => {
        if (part.kind === 'sup') return <sup key={index}>{part.text}</sup>;
        if (part.kind === 'sub') return <sub key={index}>{part.text}</sub>;
        return <Fragment key={index}>{part.text}</Fragment>;
      })}
    </span>
  );
}
