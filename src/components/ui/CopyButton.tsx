'use client';

/**
 * «Скопировать» с ответом на месте: значок превращается в галочку, подпись
 * меняется на «Скопировано». Если буфер недоступен (старый браузер, окно
 * внутри приложения), говорит об этом, а не молчит.
 */

import { useEffect, useRef, useState } from 'react';
import { useStore } from '@/components/StoreProvider';
import { Icon } from '@/components/Icon';
import type { Dict } from '@/lib/i18n';
import { Button } from './index';
import { toast } from './Toast';

const TEXT: Dict<{ copy: string; copied: string; failed: string }> = {
  ru: { copy: 'Скопировать', copied: 'Скопировано', failed: 'Не получилось скопировать. Выделите текст и скопируйте вручную.' },
  kk: { copy: 'Көшіру', copied: 'Көшірілді', failed: 'Көшіру мүмкін болмады. Мәтінді белгілеп, қолмен көшіріңіз.' },
  en: { copy: 'Copy', copied: 'Copied', failed: 'Could not copy. Select the text and copy it by hand.' },
};

export function useCopy(): { copied: boolean; copy: (value: string) => Promise<boolean> } {
  const { state } = useStore();
  const [copied, setCopied] = useState(false);
  const timer = useRef<number | undefined>(undefined);
  useEffect(() => () => window.clearTimeout(timer.current), []);

  async function copy(value: string) {
    try {
      await navigator.clipboard.writeText(value);
    } catch {
      toast.error(TEXT[state.language].failed);
      return false;
    }
    setCopied(true);
    window.clearTimeout(timer.current);
    timer.current = window.setTimeout(() => setCopied(false), 1800);
    return true;
  }
  return { copied, copy };
}

/** Значок «копировать», который становится галочкой. */
export function CopyIcon({ copied, size = 18 }: { copied: boolean; size?: number }) {
  return copied ? (
    <Icon key="done" name="check" size={size} strokeWidth={2.4} className="aj-draw aj-pop" />
  ) : (
    <Icon key="copy" name="copy" size={size} />
  );
}

/** Одна кнопка-значок рядом с текстом, который копируют. */
export function CopyIconButton({ value, label, className = '' }: { value: string; label: string; className?: string }) {
  const { copied, copy } = useCopy();
  return (
    <button
      type="button"
      aria-label={label}
      data-tip={label}
      data-tip-align="end"
      onClick={() => void copy(value)}
      className={`grid h-11 w-11 shrink-0 place-items-center rounded-full outline-none [--press:.88] hover:bg-line focus-visible:ring-2 focus-visible:ring-brand ${copied ? 'text-ok' : 'text-ink-2'} ${className}`}
    >
      <CopyIcon copied={copied} size={20} />
    </button>
  );
}

export function CopyButton({
  value,
  label,
  variant = 'secondary',
  size = 'md',
  className = '',
}: {
  value: string;
  /** Своя подпись вместо «Скопировать». */
  label?: string;
  variant?: 'primary' | 'secondary' | 'ghost';
  size?: 'sm' | 'md' | 'lg';
  className?: string;
}) {
  const { state } = useStore();
  const t = TEXT[state.language];
  const { copied, copy } = useCopy();
  return (
    <Button variant={variant} size={size} onClick={() => void copy(value)} className={className}>
      <CopyIcon copied={copied} />
      {/* Обе подписи в одной клетке: ширина кнопки не прыгает. */}
      <span className="grid" aria-live="polite">
        <span className={`col-start-1 row-start-1 transition-opacity duration-150 ${copied ? 'opacity-0' : ''}`} aria-hidden={copied}>
          {label ?? t.copy}
        </span>
        <span className={`col-start-1 row-start-1 transition-opacity duration-150 ${copied ? '' : 'opacity-0'}`} aria-hidden={!copied}>
          {t.copied}
        </span>
      </span>
    </Button>
  );
}
