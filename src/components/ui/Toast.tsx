'use client';

/**
 * Короткие уведомления: «Ссылка скопирована», «Событие удалено — Вернуть».
 *
 * Вызываются из любого места: `toast('Сохранено')`, `toast.error('…')`,
 * с отменой — `toast('Убрано', { action: { label: 'Вернуть', onClick } })`.
 * На телефоне падают сверху, чтобы не закрывать нижнее меню и кнопки; на
 * широком экране поднимаются снизу. Смахиваются пальцем, ждут под курсором.
 */

import { AnimatePresence, motion, useReducedMotion } from 'framer-motion';
import { useEffect, useRef, useState, useSyncExternalStore } from 'react';
import { useStore } from '@/components/StoreProvider';
import { Icon, type IconName } from '@/components/Icon';
import type { Dict } from '@/lib/i18n';

type ToastTone = 'ok' | 'error' | 'info';

interface ToastOptions {
  tone?: ToastTone;
  icon?: IconName;
  action?: { label: string; onClick: () => void };
  /** Сколько висит, мс. С кнопкой отмены дольше. */
  duration?: number;
}

interface ToastItem extends ToastOptions {
  id: number;
  text: string;
  tone: ToastTone;
  duration: number;
}

const TEXT: Dict<{ region: string; close: string }> = {
  ru: { region: 'Уведомления', close: 'Закрыть уведомление' },
  kk: { region: 'Хабарламалар', close: 'Хабарламаны жабу' },
  en: { region: 'Notifications', close: 'Dismiss notification' },
};

/** Старше третьего уведомления уже не читают. */
const MAX_VISIBLE = 3;
const EMPTY: ToastItem[] = [];

let items: ToastItem[] = EMPTY;
let nextId = 1;
const listeners = new Set<() => void>();

function publish(next: ToastItem[]) {
  items = next;
  listeners.forEach((listener) => listener());
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

export function dismissToast(id: number) {
  publish(items.filter((item) => item.id !== id));
}

function show(text: string, options: ToastOptions = {}): number {
  const id = nextId++;
  const tone = options.tone ?? 'ok';
  const duration = options.duration ?? (options.action ? 6500 : tone === 'error' ? 5500 : 3200);
  // Одинаковый текст не копится стопкой: новый заменяет прежний.
  publish([...items.filter((item) => item.text !== text), { ...options, id, text, tone, duration }].slice(-MAX_VISIBLE));
  return id;
}

export const toast = Object.assign(show, {
  error: (text: string, options: ToastOptions = {}) => show(text, { ...options, tone: 'error' }),
  info: (text: string, options: ToastOptions = {}) => show(text, { ...options, tone: 'info' }),
});

const TONE_ICON: Record<ToastTone, IconName> = { ok: 'check', error: 'alert', info: 'info' };
const TONE_CLASS: Record<ToastTone, string> = {
  ok: 'bg-ok-soft text-ok',
  error: 'bg-hot-soft text-hot',
  info: 'bg-brand-soft text-brand-ink',
};

export function Toaster() {
  const { state } = useStore();
  const t = TEXT[state.language];
  const list = useSyncExternalStore(subscribe, () => items, () => EMPTY);
  const hostRef = useRef<HTMLDivElement>(null);
  const [fromTop, setFromTop] = useState(true);
  const newest = list.at(-1)?.id;

  useEffect(() => {
    const media = window.matchMedia('(max-width: 767px)');
    const sync = () => setFromTop(media.matches);
    sync();
    media.addEventListener('change', sync);
    return () => media.removeEventListener('change', sync);
  }, []);

  // Форму отправили снова: прошлый отказ больше не висит рядом с успехом.
  useEffect(() => {
    const retry = () => {
      if (items.some((item) => item.tone === 'error')) publish(items.filter((item) => item.tone !== 'error'));
    };
    document.addEventListener('submit', retry, true);
    return () => document.removeEventListener('submit', retry, true);
  }, []);

  // Верхний слой браузера: уведомление видно и поверх открытой шторки.
  useEffect(() => {
    const host = hostRef.current;
    if (!host?.showPopover || newest === undefined) return;
    if (host.matches(':popover-open')) host.hidePopover();
    host.showPopover();
  }, [newest]);

  return (
    <div ref={hostRef} popover="manual" role="region" aria-label={t.region} aria-live="polite" className="aj-toasts">
      <AnimatePresence>
        {list.map((item, index) => (
          <ToastCard key={item.id} item={item} depth={list.length - 1 - index} fromTop={fromTop} closeLabel={t.close} />
        ))}
      </AnimatePresence>
    </div>
  );
}

function ToastCard({ item, depth, fromTop, closeLabel }: { item: ToastItem; depth: number; fromTop: boolean; closeLabel: string }) {
  const reduce = useReducedMotion();
  const [held, setHeld] = useState(false);
  const left = useRef(item.duration);

  // Под курсором и пальцем время стоит: человек читает или тянется к «Вернуть».
  useEffect(() => {
    if (held) return;
    const started = Date.now();
    const timer = window.setTimeout(() => dismissToast(item.id), left.current);
    return () => {
      window.clearTimeout(timer);
      left.current = Math.max(900, left.current - (Date.now() - started));
    };
  }, [held, item.id]);

  const away = fromTop ? -70 : 70;
  const stack = depth * (fromTop ? 9 : -9);

  return (
    <motion.div
      role={item.tone === 'error' ? 'alert' : 'status'}
      initial={reduce ? { opacity: 0 } : { opacity: 0, y: away, scale: 0.9 }}
      animate={{ opacity: 1, y: stack, scale: 1 - depth * 0.05 }}
      exit={reduce ? { opacity: 0 } : { opacity: 0, y: depth > 0 ? stack : away, scale: 0.92, transition: { duration: 0.2, ease: 'easeIn' } }}
      transition={{ type: 'spring', stiffness: 420, damping: 32 }}
      style={{ zIndex: 10 - depth }}
      drag="y"
      dragSnapToOrigin
      dragElastic={fromTop ? { top: 0.9, bottom: 0.12 } : { top: 0.12, bottom: 0.9 }}
      dragConstraints={{ top: 0, bottom: 0 }}
      onDragEnd={(_, info) => {
        const travel = fromTop ? -info.offset.y : info.offset.y;
        const speed = fromTop ? -info.velocity.y : info.velocity.y;
        if (travel > 34 || speed > 380) dismissToast(item.id);
      }}
      onPointerEnter={() => setHeld(true)}
      onPointerLeave={() => setHeld(false)}
      // Прежние уведомления выглядывают из-под нового только краем: одна ширина, без текста.
      className={`relative flex min-h-[58px] w-full touch-none items-center gap-3 overflow-hidden rounded-[20px] bg-raised py-2.5 pl-3 pr-2.5 text-ink shadow-[var(--shadow-2),0_0_0_1px_var(--line)] md:w-fit md:min-w-[340px] [&>*]:transition-opacity ${depth > 0 ? 'max-h-[58px] [&>*]:opacity-0' : ''}`}
    >
      <span className={`grid h-9 w-9 shrink-0 place-items-center rounded-full ${TONE_CLASS[item.tone]}`}>
        <Icon name={item.icon ?? TONE_ICON[item.tone]} size={18} strokeWidth={2.2} className={item.icon ? '' : 'aj-draw'} />
      </span>
      <span className="min-w-0 flex-1 py-1 text-[15px] font-semibold leading-snug">{item.text}</span>
      {item.action ? (
        <button
          type="button"
          onClick={() => {
            item.action?.onClick();
            dismissToast(item.id);
          }}
          className="ml-1 h-10 shrink-0 rounded-[13px] bg-brand-soft px-3.5 text-sm font-bold text-brand-ink outline-none focus-visible:ring-2 focus-visible:ring-brand"
        >
          {item.action.label}
        </button>
      ) : (
        <button
          type="button"
          aria-label={closeLabel}
          onClick={() => dismissToast(item.id)}
          className="grid h-10 w-8 shrink-0 place-items-center rounded-full text-ink-3 outline-none hover:text-ink focus-visible:ring-2 focus-visible:ring-brand"
        >
          <Icon name="close" size={16} />
        </button>
      )}
      {item.action && (
        <span
          aria-hidden
          className="aj-countdown absolute inset-x-0 bottom-0 h-[3px] origin-left bg-brand"
          style={{ animationDuration: `${item.duration}ms`, animationPlayState: held ? 'paused' : 'running' }}
        />
      )}
    </motion.div>
  );
}
