'use client';

/**
 * Плашка текущего пункта меню, которая переезжает между пунктами.
 *
 * Раньше подсветка просто перескакивала: старый пункт гас, новый загорался
 * в том же кадре, и глаз не успевал связать нажатие с результатом. Теперь
 * плашка одна на всё меню (общий layoutId) и проезжает от старого пункта
 * к нажатому — сразу по нажатию, ещё до того, как страница загрузилась
 * (активный пункт считается по navPending).
 *
 * Рисуется внутри активного пункта под его содержимым: у пункта должен быть
 * `isolate` (свой контекст наложения), тогда `-z-10` кладёт плашку под
 * значок и подпись, но над фоном панели.
 *
 * «Уменьшить движение» уважается: плашка появляется на новом месте без проезда.
 */

import { motion, useReducedMotion } from 'framer-motion';

import { SPRING } from '@/lib/motion-config';

const SLIDE = SPRING;

export function NavPill({ id, className = '' }: { id: string; className?: string }) {
  const reduce = useReducedMotion();
  return (
    <motion.span
      aria-hidden="true"
      layoutId={reduce ? undefined : id}
      // Едет только при смене пункта: сдвинулась страница — плашка не догоняет.
      layoutDependency={id}
      transition={SLIDE}
      className={`pointer-events-none absolute inset-0 -z-10 bg-marker ${className}`}
    />
  );
}
