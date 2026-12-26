'use client';

/**
 * Шторка, которую тянут за верхнюю часть: едет за пальцем, вверх туго.
 *
 * Обработчики вешаются на зону захвата, а сдвиг пишется в переменную
 * --sheet-y самой шторки. Пока её держат, у неё стоит data-drag: в CSS он
 * выключает плавность, чтобы шторка не отставала от пальца.
 */

import { useRef, type PointerEvent, type RefObject } from 'react';

export function useSheetDrag(
  panel: RefObject<HTMLElement | null>,
  {
    enabled,
    onRelease,
  }: {
    /** Шторкой окно бывает только на узком экране. */
    enabled: () => boolean;
    /** Сдвиг в пикселях (вниз — больше нуля) и скорость, px/мс. */
    onRelease: (shift: number, speed: number) => void;
  },
) {
  const held = useRef<{ y: number; time: number; shift: number } | null>(null);

  function onPointerDown(event: PointerEvent<HTMLElement>) {
    if (event.button !== 0 || (event.target as Element).closest('button, a, input') || !enabled()) return;
    event.currentTarget.setPointerCapture(event.pointerId);
    held.current = { y: event.clientY, time: event.timeStamp, shift: 0 };
    panel.current?.setAttribute('data-drag', 'true');
  }

  function onPointerMove(event: PointerEvent<HTMLElement>) {
    if (!held.current) return;
    const shift = event.clientY - held.current.y;
    held.current.shift = shift;
    panel.current?.style.setProperty('--sheet-y', `${shift > 0 ? shift : shift / 7}px`);
  }

  function onPointerUp(event: PointerEvent<HTMLElement>) {
    if (!held.current) return;
    const { shift, time } = held.current;
    held.current = null;
    panel.current?.removeAttribute('data-drag');
    panel.current?.style.removeProperty('--sheet-y');
    onRelease(shift, shift / Math.max(1, event.timeStamp - time));
  }

  return { onPointerDown, onPointerMove, onPointerUp, onPointerCancel: onPointerUp };
}
