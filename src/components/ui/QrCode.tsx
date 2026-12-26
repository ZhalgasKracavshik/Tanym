'use client';

/**
 * QR-код в стиле сайта: круглые точки, скруглённые «глаза», знак в центре.
 *
 * Плашка белая в обеих темах: перевёрнутые коды многие камеры не читают.
 * Уровень коррекции H восстанавливает до 30% точек, знак закрывает около 6%.
 * Библиотека грузится только вместе с кодом.
 */

import { useEffect, useState } from 'react';
import { LogoMark } from '@/components/Logo';

const DARK = '#04323f';

interface Matrix {
  size: number;
  dots: string;
}

/** Точки одной строкой path: сотни отдельных кругов тормозили бы шторку. */
function draw(size: number, isDark: (row: number, column: number) => boolean): string {
  const middle = size / 2;
  const hole = size * 0.13;
  const eye = (row: number, column: number) => (row < 7 && (column < 7 || column >= size - 7)) || (row >= size - 7 && column < 7);
  let path = '';
  for (let row = 0; row < size; row += 1) {
    for (let column = 0; column < size; column += 1) {
      if (!isDark(row, column) || eye(row, column)) continue;
      if (Math.abs(row + 0.5 - middle) < hole && Math.abs(column + 0.5 - middle) < hole) continue;
      path += `M${column + 0.04} ${row + 0.5}a.46.46 0 1 0 .92 0a.46.46 0 1 0-.92 0`;
    }
  }
  return path;
}

export function QrCode({ value, label, className = '' }: { value: string; label: string; className?: string }) {
  const [matrix, setMatrix] = useState<Matrix | null>(null);

  useEffect(() => {
    let cancelled = false;
    void import('qrcode').then(({ default: QRCode }) => {
      if (cancelled) return;
      const { modules } = QRCode.create(value, { errorCorrectionLevel: 'H' });
      setMatrix({ size: modules.size, dots: draw(modules.size, (row, column) => Boolean(modules.get(row, column))) });
    });
    return () => {
      cancelled = true;
    };
  }, [value]);

  const n = matrix?.size ?? 33;
  return (
    <div role="img" aria-label={label} className={`relative grid aspect-square place-items-center rounded-[28px] bg-white p-[9%] ${className}`}>
      {matrix && (
        <>
          <svg aria-hidden viewBox={`0 0 ${n} ${n}`} className="aj-pop h-full w-full">
            <path d={matrix.dots} fill={DARK} />
            {[
              [0, 0],
              [n - 7, 0],
              [0, n - 7],
            ].map(([x, y]) => (
              <g key={`${x}-${y}`} transform={`translate(${x} ${y})`}>
                <rect x=".5" y=".5" width="6" height="6" rx="1.9" fill="none" stroke={DARK} strokeWidth="1" />
                <rect x="2" y="2" width="3" height="3" rx="1.05" fill={DARK} />
              </g>
            ))}
          </svg>
          {/* Знак берёт цвет капсулы из --ink; на белой плашке он всегда тёмный. */}
          <span aria-hidden className="absolute grid place-items-center [--ink:#04323f]" style={{ width: '19%', height: '19%' }}>
            <LogoMark size={64} className="h-full w-full" />
          </span>
        </>
      )}
    </div>
  );
}
