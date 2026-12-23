'use client';

/**
 * Число, которое перекатывается при изменении: вверх, когда растёт, вниз,
 * когда уменьшается. При первом показе стоит спокойно.
 */

import { useState } from 'react';

export function RollingNumber({ value, className = '' }: { value: number; className?: string }) {
  const [shown, setShown] = useState<{ now: number; before: number | null; turn: number }>({ now: value, before: null, turn: 0 });
  if (value !== shown.now) setShown({ now: value, before: shown.now, turn: shown.turn + 1 });
  const { now, before, turn } = shown;

  return (
    <span className={`aj-roll tabular-nums ${className}`} style={{ '--dir': before !== null && now < before ? -1 : 1 } as React.CSSProperties}>
      {before !== null && (
        <span key={`out-${turn}`} data-roll="out" aria-hidden>
          {before}
        </span>
      )}
      <span key={`in-${turn}`} data-roll={before === null ? undefined : 'in'}>
        {now}
      </span>
    </span>
  );
}
