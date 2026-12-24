/**
 * Заголовок страницы: одинаковый во всех разделах.
 *
 * Главное действие раздела («добавить», «пригласить») всегда справа от
 * заголовка: на телефоне круглая кнопка со значком, на широком экране
 * кнопка с подписью. Его не приходится искать на каждой странице заново.
 */

import type { ReactNode } from 'react';
import { Icon, type IconName } from '@/components/Icon';
import Link from '@/lib/navigation';

export function PageHeader({
  title,
  text,
  action,
  className = '',
}: {
  title: string;
  text?: ReactNode;
  /** Переход (href) или действие на месте (onClick). */
  action?: { label: string; icon?: IconName } & ({ href: string } | { onClick: () => void });
  className?: string;
}) {
  const look =
    'inline-flex h-12 min-w-12 shrink-0 items-center justify-center gap-2 rounded-full bg-surface text-[15px] font-bold text-brand-ink outline-none hover:bg-brand-soft focus-visible:ring-2 focus-visible:ring-brand sm:rounded-[var(--radius-control)] sm:px-5';
  const inside = action && (
    <>
      <Icon name={action.icon ?? 'plus'} size={20} strokeWidth={2.2} />
      <span className="max-sm:hidden">{action.label}</span>
    </>
  );
  /* На телефоне пояснение идёт под кнопкой во всю ширину: рядом с ней оно ломалось на три строки. */
  return (
    <header className={`grid grid-cols-[minmax(0,1fr)_auto] items-start gap-x-4 ${className}`}>
      <h1 className="self-center text-balance text-[36px] leading-none text-ink sm:self-start sm:text-[52px]">{title}</h1>
      {action &&
        ('href' in action ? (
          <Link href={action.href} aria-label={action.label} data-press className={look}>
            {inside}
          </Link>
        ) : (
          <button type="button" aria-label={action.label} onClick={action.onClick} className={look}>
            {inside}
          </button>
        ))}
      {text && <p className={`col-span-2 max-w-2xl text-pretty text-[15px] leading-snug text-ink-2 ${action ? 'mt-1.5 sm:col-span-1 sm:mt-2.5' : 'mt-2.5'}`}>{text}</p>}
    </header>
  );
}
