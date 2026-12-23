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
  return (
    <header className={`flex items-start justify-between gap-4 ${className}`}>
      <div className="min-w-0">
        <h1 className="text-balance text-[36px] leading-none text-ink sm:text-[52px]">{title}</h1>
        {text && <p className="mt-2.5 max-w-2xl text-pretty text-[15px] leading-snug text-ink-2">{text}</p>}
      </div>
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
    </header>
  );
}
