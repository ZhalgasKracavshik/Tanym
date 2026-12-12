/**
 * Общие кривые и длительности движения.
 *
 * Одно место на весь интерфейс: кнопки, карточки и первый экран двигаются
 * с одной и той же кривой, поэтому интерфейс ощущается цельным. Те же
 * значения продублированы в globals.css как --ease-out-expo, --dur-micro и
 * --dur-enter для CSS-переходов.
 *
 * Правила:
 *  - линейной кривой нет нигде, только Expo Out или пружина;
 *  - микродвижение 150–250 мс, карточки и окна 300–500, первый экран 600–900;
 *  - анимируются только transform и opacity.
 */

import type { Transition } from 'framer-motion';

/** Expo Out: быстрый старт и мягкая посадка. */
export const EASE_OUT_EXPO = [0.22, 1, 0.36, 1] as const;

export const DURATION = {
  micro: 0.18,
  enter: 0.45,
  hero: 0.7,
} as const;

/** Шаг между элементами списка при появлении. */
export const STAGGER = 0.07;

/** Сдвиг при появлении снизу, в пикселях. */
export const RISE = 20;

/** Пружина для нажатий и переключателей. */
export const SPRING: Transition = { type: 'spring', stiffness: 350, damping: 28 };

export const ENTER: Transition = { duration: DURATION.enter, ease: EASE_OUT_EXPO };
export const HERO: Transition = { duration: DURATION.hero, ease: EASE_OUT_EXPO };

/** Появление при прокрутке: один раз, когда видна пятая часть блока. */
export const VIEWPORT = { once: true, amount: 0.2 } as const;
