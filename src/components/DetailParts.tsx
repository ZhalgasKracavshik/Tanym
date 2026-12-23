'use client';

/**
 * Части подробной страницы: события, объявления, материала.
 *
 * Обложка, заголовок, факты и нижняя панель у них одинаковые, поэтому
 * живут здесь: страницы остаются похожими, когда меняется одна из них.
 */

import { useEffect, useRef, useState, type CSSProperties, type ReactNode } from 'react';
import type { Dict } from '@/lib/i18n';
import { Icon, type IconName } from './Icon';
import { LinkifiedText } from './LinkifiedText';
import { useStore } from './StoreProvider';
import { Button } from './ui';

export const DETAIL_COVER = 'aspect-[16/10] w-full rounded-[28px] sm:aspect-[16/7] lg:aspect-[16/5.2]';
export const DETAIL_TITLE = 'text-[30px] leading-[1.06] text-ink [overflow-wrap:anywhere] sm:text-[46px]';
export const DETAIL_H2 = 'text-[22px] font-extrabold tracking-[-0.02em] text-ink sm:text-[26px]';

const TEXT: Dict<{ more: string; less: string }> = {
  ru: { more: 'Читать полностью', less: 'Свернуть' },
  kk: { more: 'Толық оқу', less: 'Жию' },
  en: { more: 'Read more', less: 'Show less' },
};

/** Строка сверху страницы: «назад» слева, действия справа. */
export function DetailBar({ back, children }: { back: ReactNode; children?: ReactNode }) {
  return (
    <div className="mb-1.5 flex min-h-11 items-center gap-1">
      {back}
      {children && <span className="ml-auto flex items-center gap-1.5">{children}</span>}
    </div>
  );
}

/** Плашка состояния: на проверке или отклонено. */
export function StatusNote({ tone, title, children, action }: { tone: 'pending' | 'rejected'; title: string; children?: ReactNode; action?: ReactNode }) {
  return (
    <div
      role="status"
      className={`mb-4 flex flex-wrap items-center gap-x-5 gap-y-3 rounded-[var(--radius-card)] px-5 py-4 text-[15px] ${
        tone === 'pending' ? 'bg-gold-soft text-gold-ink' : 'bg-hot-soft text-hot'
      }`}
    >
      <Icon name={tone === 'pending' ? 'clock' : 'alert'} size={22} className="max-sm:hidden" />
      <div className="min-w-0 flex-1 basis-64">
        <p className="font-bold leading-snug">{title}</p>
        {children && <div className="mt-1 [overflow-wrap:anywhere]">{children}</div>}
      </div>
      {action}
    </div>
  );
}

/** Кто проводит: первая буква в квадрате, имя и строка под ним. */
export function Host({ name, children }: { name: string; children?: ReactNode }) {
  return (
    <div className="flex min-w-0 items-center gap-3">
      <span aria-hidden className="grid h-11 w-11 shrink-0 place-items-center rounded-2xl bg-brand-soft text-lg font-extrabold text-brand-ink">
        {(name || '?').replace(/[«"]/g, '').trim().charAt(0).toUpperCase()}
      </span>
      <div className="min-w-0">
        <p className="text-[15px] font-bold leading-snug text-ink [overflow-wrap:anywhere]">{name}</p>
        {children}
      </div>
    </div>
  );
}

export function Facts({ children }: { children: ReactNode }) {
  return <dl className="mt-6 grid gap-x-6 gap-y-5 rounded-[28px] bg-surface p-5 sm:grid-cols-2 sm:p-7 xl:grid-cols-3">{children}</dl>;
}

export function Fact({ icon, label, value, tone = 'bg-brand-soft text-brand-ink' }: { icon: IconName; label: string; value: string; tone?: string }) {
  return (
    <div className="relative min-h-11 min-w-0 pl-14">
      <dt className="text-[14px] leading-snug text-ink-3">
        <span aria-hidden className={`absolute left-0 top-0 grid h-11 w-11 place-items-center rounded-2xl ${tone}`}>
          <Icon name={icon} size={20} />
        </span>
        {label}
      </dt>
      <dd className="mt-0.5 text-[15px] font-bold leading-snug text-ink [overflow-wrap:anywhere]">{value}</dd>
    </div>
  );
}

/** Две строки слева в нижней панели: что важно знать рядом с кнопкой. */
export function BarNote({ top, main, hot = false, hidden = false }: { top?: string; main: string; hot?: boolean; hidden?: boolean }) {
  if (hidden) return null;
  return (
    <p className="min-w-0 max-w-[46%] shrink-0 pr-1.5 leading-tight">
      {top && <span className="block truncate text-[13px] text-ink-3">{top}</span>}
      <span className={`block truncate text-[15px] font-bold ${hot ? 'text-hot' : 'text-ink'}`}>{main}</span>
    </p>
  );
}

/** Высота свёрнутого описания. */
const FOLD = 196;

/** Длинное описание свёрнуто: до кнопок ниже не нужно листать три экрана. */
export function LongText({ text }: { text: string }) {
  const { state } = useStore();
  const t = TEXT[state.language];
  const [open, setOpen] = useState(false);
  const [full, setFull] = useState(0);
  const body = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const node = body.current;
    if (!node) return;
    const observer = new ResizeObserver(() => setFull(node.offsetHeight));
    observer.observe(node);
    return () => observer.disconnect();
  }, []);
  // Сворачивать пару лишних строк незачем: кнопка заняла бы столько же.
  const long = full > FOLD + 90;
  return (
    <>
      <div
        className="relative mt-3 overflow-hidden transition-[max-height] duration-[420ms] ease-(--ease-out-expo)"
        style={long ? ({ maxHeight: open ? full : FOLD } as CSSProperties) : undefined}
      >
        <div ref={body}>
          <LinkifiedText text={text} className="max-w-[70ch] text-[17px] leading-relaxed text-ink-2" />
        </div>
        <span aria-hidden className={`pointer-events-none absolute inset-x-0 bottom-0 h-16 bg-gradient-to-t from-bg to-transparent transition-opacity duration-300 ${long && !open ? '' : 'opacity-0'}`} />
      </div>
      {long && (
        <Button variant="ghost" className="-ml-4 mt-1" aria-expanded={open} onClick={() => setOpen((value) => !value)}>
          {open ? t.less : t.more}
          <Icon name="chevron-down" size={18} className={`!transition-transform !duration-300 ${open ? 'rotate-180' : ''}`} />
        </Button>
      )}
    </>
  );
}
