/**
 * Панель с главным действием страницы под большим пальцем.
 *
 * Телефон и планшет: на странице с такой панелью нижнее меню прячется
 * (OWN_BAR в MobileTabBar), чтобы внизу была одна полоса, а не две.
 * На широком экране то же действие уже стоит в самой странице, поэтому
 * панели нет. Если другой кнопки там нет, wide="row" ставит её обычной
 * строкой в конце содержимого.
 */

import type { ReactNode } from 'react';

const FLOATING =
  'aj-actionbar fixed inset-x-3 bottom-[max(0.75rem,env(safe-area-inset-bottom))] z-[45] mx-auto flex max-w-lg items-center gap-2.5 rounded-[26px] bg-glass p-2.5 shadow-[var(--shadow-2)] backdrop-blur-xl backdrop-saturate-150';
const ROW = 'lg:static lg:mx-0 lg:mt-8 lg:max-w-none lg:bg-transparent lg:p-0 lg:shadow-none lg:backdrop-filter-none';

/**
 * Страница растворяется под плавающей панелью: обрезанные строки не
 * выглядывают из просвета между панелью и краем экрана. Ставится перед
 * панелью и на один слой ниже неё.
 */
export function BarFade({ className }: { className: string }) {
  return <div aria-hidden className={`aj-bar-fade ${className}`} />;
}

export function ActionBar({ children, className = '', wide = 'hidden' }: { children: ReactNode; className?: string; wide?: 'hidden' | 'row' }) {
  return (
    <>
      <BarFade className="z-[44] lg:hidden" />
      <div className={`${FLOATING} ${wide === 'row' ? ROW : 'lg:hidden'} ${className}`}>{children}</div>
    </>
  );
}
