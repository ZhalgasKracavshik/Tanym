'use client';

/**
 * Высота экранной клавиатуры в переменной --keyboard на <html>.
 *
 * На iPhone клавиатура ложится поверх страницы, и панель, прижатая к низу
 * экрана, остаётся под ней. С этой переменной поле ответа поднимается
 * вместе с клавиатурой, как в мессенджере.
 */

import { useEffect } from 'react';

/** Меньше этого бывает только адресная строка браузера. */
const KEYBOARD_MIN = 120;

export function useKeyboardInset() {
  useEffect(() => {
    const viewport = window.visualViewport;
    if (!viewport) return;
    const root = document.documentElement;
    const update = () => {
      // При увеличении щипком видимая область тоже меньше окна, но клавиатуры нет.
      const inset = viewport.scale > 1.05 ? 0 : window.innerHeight - viewport.height - viewport.offsetTop;
      const open = inset > KEYBOARD_MIN;
      root.style.setProperty('--keyboard', open ? `${Math.round(inset)}px` : '0px');
      root.toggleAttribute('data-keyboard', open);
    };
    update();
    viewport.addEventListener('resize', update);
    viewport.addEventListener('scroll', update);
    return () => {
      viewport.removeEventListener('resize', update);
      viewport.removeEventListener('scroll', update);
      root.style.removeProperty('--keyboard');
      root.removeAttribute('data-keyboard');
    };
  }, []);
}
