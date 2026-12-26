'use client';

import type { ReactNode } from 'react';
import Link from '@/lib/navigation';
import { Logo } from './Logo';
import { LanguageMenu, LanguageSwitch } from './Switches';
import { ThemeToggle } from './ThemeToggle';

/** Шапка экранов без меню: логотип, язык и тема. Сюда же своё действие (выход). */
export function AuthBar({ children }: { children?: ReactNode }) {
  return (
    <div className="flex items-center gap-2 px-4 pt-3 sm:px-8 sm:pt-5">
      <Link
        href="/"
        data-press
        className="mr-auto flex h-11 items-center rounded-xl px-1 outline-none focus-visible:ring-2 focus-visible:ring-brand"
      >
        <Logo size={27} className="text-ink" />
      </Link>
      <LanguageSwitch className={children ? 'max-[419px]:hidden' : 'max-[359px]:hidden'} />
      <LanguageMenu className={children ? 'min-[420px]:hidden' : 'min-[360px]:hidden'} />
      <ThemeToggle className="!bg-transparent hover:!bg-surface-2" />
      {children}
    </div>
  );
}
