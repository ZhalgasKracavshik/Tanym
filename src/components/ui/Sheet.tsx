'use client';

/**
 * Окно поверх страницы: на телефоне шторка снизу, её можно смахнуть вниз,
 * на широком экране карточка по центру.
 *
 * Родной <dialog>: фокус, Esc и недоступность фона даёт браузер, без
 * библиотек. Закрытие тоже плавное: сначала уезжает панель, потом
 * закрывается само окно. Вид — .aj-sheet в styles/controls.css.
 */

import { useEffect, useId, useRef, useState, type MouseEvent, type PointerEvent, type ReactNode } from 'react';
import { useStore } from '@/components/StoreProvider';
import { Icon } from '@/components/Icon';
import type { Dict } from '@/lib/i18n';

const CLOSE_TEXT: Dict<string> = { ru: 'Закрыть', kk: 'Жабу', en: 'Close' };

/** Длительность ухода, та же, что у data-state='closing' в CSS. */
const CLOSE_MS = 240;
/** Смахнули дальше или быстрее — закрываем, иначе шторка возвращается. */
const DRAG_CLOSE_PX = 110;
const DRAG_CLOSE_SPEED = 0.55;

export function Sheet({
  open,
  onClose,
  title,
  description,
  hideHeader = false,
  children,
  footer,
  width = 460,
  role = 'dialog',
}: {
  open: boolean;
  onClose: () => void;
  title: string;
  description?: ReactNode;
  /** Заголовок остаётся только для программ чтения с экрана. */
  hideHeader?: boolean;
  children: ReactNode;
  /** Кнопки, которые не уезжают вместе с длинным содержимым. */
  footer?: ReactNode;
  /** Ширина карточки на широком экране. */
  width?: number;
  role?: 'dialog' | 'alertdialog';
}) {
  const { state } = useStore();
  const titleId = useId();
  const dialogRef = useRef<HTMLDialogElement>(null);
  const panelRef = useRef<HTMLDivElement>(null);
  const drag = useRef<{ y: number; time: number; dy: number } | null>(null);

  // Содержимое живёт, пока шторка уезжает: иначе она закрывалась бы пустой.
  const [mounted, setMounted] = useState(open);
  if (open && !mounted) setMounted(true);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog || !mounted) return;
    if (open) {
      if (!dialog.open) {
        const root = document.documentElement;
        if (!document.querySelector('dialog.aj-sheet[open]')) root.style.setProperty('--scrollbar', `${window.innerWidth - root.clientWidth}px`);
        dialog.showModal();
        // На саму панель, а не на первое поле: клавиатура телефона не выскочит.
        const wanted = dialog.querySelector<HTMLElement>('[data-autofocus]');
        (wanted ?? panelRef.current)?.focus({ preventScroll: true });
        dialog.scrollTop = 0;
      }
      // Кадр с закрытым положением: от него и начинается движение.
      void dialog.offsetWidth;
      dialog.dataset.state = 'open';
      return;
    }
    dialog.dataset.state = 'closing';
    const timer = window.setTimeout(() => {
      dialog.close();
      setMounted(false);
    }, CLOSE_MS);
    return () => window.clearTimeout(timer);
  }, [open, mounted]);

  if (!mounted) return null;

  function onBackdrop(event: MouseEvent<HTMLDialogElement>) {
    if (event.target === event.currentTarget) onClose();
  }

  function onGrab(event: PointerEvent<HTMLDivElement>) {
    if (event.button !== 0 || (event.target as Element).closest('button, a, input')) return;
    if (!window.matchMedia('(max-width: 639px)').matches) return;
    event.currentTarget.setPointerCapture(event.pointerId);
    drag.current = { y: event.clientY, time: event.timeStamp, dy: 0 };
    dialogRef.current!.dataset.drag = 'true';
  }

  function onDrag(event: PointerEvent<HTMLDivElement>) {
    if (!drag.current) return;
    const dy = event.clientY - drag.current.y;
    drag.current.dy = dy;
    // Вверх шторка тянется туго: дальше ехать некуда.
    panelRef.current?.style.setProperty('--sheet-y', `${dy > 0 ? dy : dy / 7}px`);
  }

  function onRelease(event: PointerEvent<HTMLDivElement>) {
    if (!drag.current) return;
    const { dy, time } = drag.current;
    drag.current = null;
    delete dialogRef.current!.dataset.drag;
    panelRef.current?.style.removeProperty('--sheet-y');
    const speed = dy / Math.max(1, event.timeStamp - time);
    if (dy > DRAG_CLOSE_PX || (dy > 24 && speed > DRAG_CLOSE_SPEED)) onClose();
  }

  const grip = { onPointerDown: onGrab, onPointerMove: onDrag, onPointerUp: onRelease, onPointerCancel: onRelease };

  return (
    <dialog
      ref={dialogRef}
      role={role}
      aria-labelledby={titleId}
      className="aj-sheet"
      onClick={onBackdrop}
      onCancel={(event) => {
        // Закрытое без выбора окно файлов тоже шлёт cancel, и он всплывает сюда.
        if (event.target !== event.currentTarget) return;
        event.preventDefault();
        onClose();
      }}
      // Системная кнопка «назад» на Android закрывает окно мимо onCancel.
      onClose={() => {
        if (open) onClose();
      }}
    >
      <div ref={panelRef} tabIndex={-1} className="aj-sheet-panel" style={{ '--sheet-w': `${width}px` } as React.CSSProperties}>
        <div {...grip} className="aj-sheet-grip grid shrink-0 place-items-center pb-1.5 pt-2.5" aria-hidden>
          <span className="h-[5px] w-10 rounded-full bg-line-2" />
        </div>
        {hideHeader ? (
          <h2 id={titleId} className="sr-only">
            {title}
          </h2>
        ) : (
          <div {...grip} className="flex shrink-0 items-start gap-3 px-5 pb-3 pt-1.5 max-sm:touch-none sm:px-7 sm:pt-6">
            <div className="min-w-0 flex-1">
              <h2 id={titleId} className="text-[22px] font-extrabold leading-tight tracking-[-0.02em] text-ink">
                {title}
              </h2>
              {description && <p className="mt-1.5 text-[15px] leading-snug text-ink-3">{description}</p>}
            </div>
            <button
              type="button"
              onClick={onClose}
              aria-label={CLOSE_TEXT[state.language]}
              className="-mr-1.5 -mt-1 grid h-10 w-10 shrink-0 place-items-center rounded-full bg-surface-2 text-ink-2 outline-none [--press:.9] hover:text-ink focus-visible:ring-2 focus-visible:ring-brand"
            >
              <Icon name="close" size={18} />
            </button>
          </div>
        )}
        <div className="aj-sheet-body">{children}</div>
        {footer && <div className="aj-sheet-foot">{footer}</div>}
      </div>
    </dialog>
  );
}
