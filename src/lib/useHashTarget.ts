'use client';

import { useEffect } from 'react';

/**
 * Пришли по ссылке на место внутри страницы (#contacts, #entry-…): показать
 * его и на секунду подсветить. Браузер делает это сам, только если место
 * уже нарисовано, а у нас оно появляется после ответа сервера: тогда и
 * нужен ready.
 */
export function useHashTarget(ready = true) {
  useEffect(() => {
    if (!ready) return;
    const id = window.location.hash.slice(1);
    const target = /^[\w-]+$/.test(id) ? document.getElementById(id) : null;
    if (!target) return;
    const timer = window.setTimeout(() => {
      target.scrollIntoView({ block: 'start' });
      target.classList.add('aj-flash');
    }, 80);
    return () => window.clearTimeout(timer);
  }, [ready]);
}
