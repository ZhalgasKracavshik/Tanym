'use client';

/**
 * Обёртки движения.
 *
 * Появление блоков делает CSS (styles/motion.css): классы aj-rise и
 * aj-reveal не прячут содержимое, если скрипты ещё не загрузились или
 * браузер старый. Отклик на нажатие тоже общий и живёт там же, поэтому
 * отдельных «нажимаемых» кнопок здесь нет.
 */

import { MotionConfig, motion } from 'framer-motion';
import type { CSSProperties, ReactNode } from 'react';
import { Icon } from './Icon';
import { RingSpinner } from './Loaders';

const order = (index: number) => ({ '--i': index }) as CSSProperties;

/**
 * Блок проявляется снизу вверх, когда доезжает до экрана.
 * `immediate` — сразу при показе: для того, что видно с первой секунды.
 */
export function Reveal({
  children,
  index = 0,
  className = '',
  immediate = false,
}: {
  children: ReactNode;
  /** Номер в лесенке: каждый следующий чуть позже. */
  index?: number;
  className?: string;
  immediate?: boolean;
}) {
  return (
    <div className={`${immediate ? 'aj-rise' : 'aj-reveal'} ${className}`} style={index ? order(index) : undefined}>
      {children}
    </div>
  );
}

/** Кольцо загрузки внутри своей кнопки. В обычной кнопке есть loading. */
export function Spinner({ className = '' }: { className?: string }) {
  return <RingSpinner size={18} className={className} />;
}

/** Галочка, которая рисуется росчерком: действие завершилось. */
export function SuccessCheck({ size = 20 }: { size?: number }) {
  return <Icon name="check" size={size} strokeWidth={2.8} className="aj-draw" />;
}

export { motion };

/**
 * Общая настройка framer-motion: при системной настройке «уменьшить
 * движение» сдвиги и масштаб отключаются сами, остаётся прозрачность.
 */
export function MotionRoot({ children }: { children: ReactNode }) {
  return <MotionConfig reducedMotion="user">{children}</MotionConfig>;
}
