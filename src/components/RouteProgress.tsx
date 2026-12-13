'use client';

/**
 * Полоска прогресса сверху и ловля нажатий на ссылки.
 *
 * Один слушатель на документе замечает нажатие на любую внутреннюю ссылку
 * (карточка события, пункт меню, кнопка-ссылка) и сразу запускает
 * переход в хранилище navPending: полоска идёт, меню подсвечивает
 * вкладку и крутит кольцо. Смена адреса (pathname или query) — сигнал, что
 * страница открылась, и полоска дорисовывается.
 *
 * Не трогаем: ссылки на другие сайты, открытие в новой вкладке, нажатия с
 * Ctrl/⌘/Shift, скачивание и переходы на тот же адрес (якоря #…).
 */

import { useEffect } from 'react';
import { useSearchParams } from 'next/navigation';
import { usePathname } from '@/lib/navigation';
import { finishNav, startNav, useNavState } from '@/lib/navPending';

export function RouteProgress() {
  const pathname = usePathname();
  const search = useSearchParams().toString();
  const nav = useNavState();

  useEffect(() => {
    function onClick(event: MouseEvent) {
      if (event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
      const target = event.target instanceof Element ? event.target : null;
      const anchor = target?.closest<HTMLAnchorElement>('a[href]');
      if (!anchor || anchor.hasAttribute('download') || anchor.hasAttribute('data-no-progress')) return;
      if (anchor.target && anchor.target !== '_self') return;

      const url = new URL(anchor.href, window.location.href);
      if (url.origin !== window.location.origin) return;
      // Тот же адрес (в том числе только якорь) — переходить некуда.
      if (url.pathname === window.location.pathname && url.search === window.location.search) return;
      startNav(url.pathname + url.search);
    }
    // Фаза захвата: раньше обработчика Link, поэтому реакция мгновенная.
    document.addEventListener('click', onClick, true);
    return () => document.removeEventListener('click', onClick, true);
  }, []);

  // Адрес сменился — страница открыта.
  useEffect(() => {
    finishNav();
  }, [pathname, search]);

  if (nav.id === 0) return null;
  return (
    <div aria-hidden="true" className="pointer-events-none fixed inset-x-0 top-0 z-[90] h-[3px]">
      <div key={nav.id} className={`t-route-bar ${nav.done ? 't-route-bar--done' : 't-route-bar--run'}`} />
    </div>
  );
}
