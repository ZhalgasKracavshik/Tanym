'use client';

/**
 * Откуда текст: от живой модели или заготовленный разбор.
 *
 * Это осознанное продуктовое решение, а не отладочный элемент. Ученик
 * должен понимать, разговаривает он с моделью или читает подготовленный
 * заранее текст: подмена одного другим без предупреждения — обман.
 */

import { COMMON, useLang } from '@/lib/i18n';
import { Icon } from './Icon';

export function AiBadge({ live, className = '' }: { live: boolean; className?: string }) {
  const t = COMMON[useLang()];
  return (
    <span className={`inline-flex items-center gap-1.5 text-[13px] font-semibold leading-none text-ink-3 ${className}`}>
      <Icon name={live ? 'sparkles' : 'book'} size={14} />
      {live ? t.aiAnswer : t.aiFallback}
    </span>
  );
}
