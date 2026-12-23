/**
 * Панель с главным действием страницы под большим пальцем.
 *
 * Только телефон и планшет: на странице с такой панелью нижнее меню
 * прячется (OWN_BAR в MobileTabBar), чтобы внизу была одна полоса, а не две.
 * На широком экране то же действие стоит в самой странице.
 */

import type { ReactNode } from 'react';

export function ActionBar({ children, className = '' }: { children: ReactNode; className?: string }) {
  return (
    <div
      className={`aj-actionbar fixed inset-x-3 bottom-[max(0.75rem,env(safe-area-inset-bottom))] z-[45] mx-auto flex max-w-lg items-center gap-2.5 rounded-[26px] bg-glass p-2.5 shadow-[var(--shadow-2)] backdrop-blur-xl backdrop-saturate-150 lg:hidden ${className}`}
    >
      {children}
    </div>
  );
}
