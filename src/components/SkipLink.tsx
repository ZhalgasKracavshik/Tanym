'use client';

/**
 * Первая остановка клавиши Tab: мимо меню сразу к странице. Ссылка видна,
 * только пока на ней фокус.
 */

import type { MouseEvent } from 'react';
import type { Dict } from '@/lib/i18n';
import { useStore } from './StoreProvider';

const TEXT: Dict<string> = { ru: 'К содержанию', kk: 'Мазмұнға өту', en: 'Skip to content' };

export function SkipLink() {
  const { state } = useStore();

  // Фокус переносим сами: якорь остался бы в адресе и попал в скопированную ссылку.
  const skip = (event: MouseEvent) => {
    const main = document.querySelector('main');
    if (!main) return;
    event.preventDefault();
    main.tabIndex = -1;
    main.addEventListener('blur', () => main.removeAttribute('tabindex'), { once: true });
    main.focus();
  };

  return (
    <a
      href="#main"
      onClick={skip}
      className="fixed left-3 top-2 z-[80] inline-flex h-12 -translate-y-[72px] items-center rounded-full bg-marker px-6 text-[15px] font-bold text-on-marker outline-none transition-transform duration-200 focus-visible:translate-y-0 focus-visible:ring-2 focus-visible:ring-brand focus-visible:ring-offset-2 focus-visible:ring-offset-bg"
    >
      {TEXT[state.language]}
    </a>
  );
}
