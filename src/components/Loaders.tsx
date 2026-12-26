/**
 * Индикаторы загрузки: кольцо, значок меню с кольцом и лоадер страницы.
 *
 * Все анимации — на CSS (globals.css, блок «Отклик на нажатия»): им не
 * нужен JS-таймер, они работают и в серверных компонентах, а при
 * prefers-reduced-motion спокойно сводятся к статичному виду.
 */

import { Icon, type IconName } from './Icon';
import { LoadingLabel } from './LoadingLabel';
import { LogoMark } from './Logo';

/** Кольцо-спиннер. Цвет — currentColor, размер — в пикселях. */
export function RingSpinner({ size = 16, className = '' }: { size?: number; className?: string }) {
  return (
    <svg
      viewBox="0 0 24 24"
      width={size}
      height={size}
      fill="none"
      aria-hidden="true"
      focusable="false"
      className={`t-ring ${className}`}
    >
      <circle cx="12" cy="12" r="9" stroke="currentColor" strokeOpacity="0.22" strokeWidth="2.6" />
      <path d="M21 12a9 9 0 0 0-9-9" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" />
    </svg>
  );
}

/**
 * Значок пункта меню. Пока переход в этот пункт не завершён, поверх значка
 * (с небольшой задержкой, чтобы быстрые переходы не мигали) появляется кольцо.
 * Размер не меняется — меню не «прыгает».
 */
export function NavIcon({
  name,
  size = 19,
  pending = false,
  className = '',
}: {
  name: IconName;
  size?: number;
  pending?: boolean;
  className?: string;
}) {
  return (
    <span className="t-navicon" data-pending={pending ? 'true' : undefined} style={{ width: size, height: size }}>
      <Icon name={name} size={size} className={className} />
      <span className="t-navicon-spin" aria-hidden="true">
        <RingSpinner size={size} />
      </span>
    </span>
  );
}

/** Знак AltynJol, капсулы которого «дышат». Для экранов ожидания. */
export function LogoLoader({ size = 44 }: { size?: number }) {
  return <LogoMark size={size} animated />;
}

/**
 * Лоадер страницы: по центру знак, под ним подпись. Появляется с задержкой
 * ~200 мс: если страница открылась быстрее, человек его не увидит вовсе.
 */
export function PageLoader({ label, fill = false }: { label?: string; fill?: boolean }) {
  return (
    <div
      role="status"
      aria-live="polite"
      className={`t-pageloader flex flex-col items-center justify-center gap-3 px-6 ${fill ? 'min-h-[60vh] flex-1' : 'py-24'}`}
    >
      <LogoLoader />
      <span className="text-sm font-medium text-ink-3">{label ?? <LoadingLabel />}</span>
    </div>
  );
}
