/**
 * Базовые элементы интерфейса AltynJol.
 *
 * Собраны в одном файле намеренно: это маленькие компоненты по 10–30 строк,
 * и держать под каждый отдельный файл здесь было бы дороже, чем полезнее.
 * Все страницы обязаны использовать именно их — так интерфейс остаётся
 * единым, а отступы, радиусы и цвета не разъезжаются от экрана к экрану.
 */

import type { ButtonHTMLAttributes, ReactNode, Ref } from 'react';
import { Icon } from '@/components/Icon';
import { RingSpinner } from '@/components/Loaders';
import type { IconName } from '@/components/Icon';
import Link from '@/lib/navigation';

/* ------------------------------------------------------------------ */
/*  Кнопка                                                             */
/* ------------------------------------------------------------------ */

export type ButtonVariant = 'primary' | 'soft' | 'secondary' | 'ghost' | 'danger';
type ButtonSize = 'sm' | 'md' | 'lg';

/*
  Кнопка: прямоугольник со скруглением 14, как у полей.

  Основное действие одно на экран, бирюзовое в обеих темах. Если такое же
  действие повторяется в каждой строке списка («Добавить»), оно soft: ряд
  из десяти залитых кнопок спорил бы с основной. Второстепенное — заливка
  на ступень светлее фона, без обводки: кольцо вокруг кнопки читается как
  шаблон. Нажатие, наведение и движение значка —
  общие для всех кнопок сайта (styles/motion.css).
*/
const BUTTON_BASE =
  'aj-btn t-lift inline-flex select-none items-center justify-center gap-2 rounded-[var(--radius-control)] text-center font-bold outline-none focus-visible:ring-2 focus-visible:ring-brand focus-visible:ring-offset-2 focus-visible:ring-offset-bg disabled:cursor-not-allowed disabled:opacity-55 aria-busy:cursor-progress aria-busy:opacity-100';

const BUTTON_VARIANTS: Record<ButtonVariant, string> = {
  primary: 'bg-marker text-on-marker hover:bg-brand-strong',
  soft: 'bg-brand-soft text-brand-ink hover:bg-[color-mix(in_oklab,var(--brand-soft),var(--brand)_14%)]',
  secondary: 'bg-surface-2 text-ink hover:bg-line',
  ghost: 'bg-transparent text-ink-2 hover:bg-surface-2 hover:text-ink',
  danger: 'bg-hot text-on-hot hover:bg-hot-strong',
};

/** Цвет кольца и галочки поверх кнопки: сама подпись в этот момент прозрачна. */
const BUTTON_INK: Record<ButtonVariant, string> = {
  primary: 'text-on-marker',
  soft: 'text-brand-ink',
  secondary: 'text-ink',
  ghost: 'text-ink',
  danger: 'text-on-hot',
};

/*
 * Высоты подобраны под палец, а не под курсор: у среднего и крупного размера
 * область нажатия не ниже 44 пикселей, что считается минимумом для сенсорного
 * экрана. Мелкий размер компактен только под мышью.
 */
const BUTTON_SIZES: Record<ButtonSize, string> = {
  sm: 'min-h-9 px-3.5 py-1.5 text-sm pointer-coarse:min-h-11',
  md: 'min-h-11 px-4 py-2.5 text-[15px]',
  lg: 'min-h-[52px] px-6 py-3 text-base',
};

interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  ref?: Ref<HTMLButtonElement>;
  variant?: ButtonVariant;
  size?: ButtonSize;
  /** Идёт действие: кнопка блокируется и показывает кольцо, ширина не меняется. */
  loading?: boolean;
  /** Действие удалось: вместо подписи на миг рисуется галочка. */
  done?: boolean;
}

export function Button({
  variant = 'primary',
  size = 'md',
  className = '',
  loading = false,
  done = false,
  type = 'button',
  children,
  disabled,
  ...props
}: ButtonProps) {
  const busy = loading || done;
  return (
    <button
      type={type}
      className={`${BUTTON_BASE} ${BUTTON_VARIANTS[variant]} ${BUTTON_SIZES[size]} ${className}`}
      disabled={disabled || loading}
      aria-busy={loading || undefined}
      data-busy={busy || undefined}
      {...props}
    >
      {children}
      {busy && (
        <span className={`aj-btn-state ${BUTTON_INK[variant]}`}>
          {loading ? <RingSpinner size={size === 'sm' ? 16 : 20} /> : <Icon name="check" size={22} strokeWidth={2.6} className="aj-draw" />}
        </span>
      )}
    </button>
  );
}

/** Ссылка, выглядящая как кнопка. Используется для переходов между экранами. */
export function ButtonLink({
  href,
  variant = 'primary',
  size = 'md',
  className = '',
  children,
  external = false,
  label,
  onClick,
}: {
  href: string;
  variant?: ButtonVariant;
  size?: ButtonSize;
  className?: string;
  children: ReactNode;
  /** Имя для программ чтения с экрана, когда подписи на кнопке мало. */
  label?: string;
  /**
   * true — обычный `<a target="_blank">`, а не next/link.
   *
   * Нужен для ссылок, которые вводит не разработчик, а пользователь при
   * публикации (например, адрес внешней регистрации на событие): такой
   * переход должен открываться в новой вкладке и не участвовать в
   * префетче/маршрутизации Next — это чужой домен, а не страница проекта.
   * Ссылки в приложения (tel, mailto, otpauth) вкладку не открывают:
   * после них осталась бы пустая страница.
   */
  external?: boolean;
  onClick?: () => void;
}) {
  const cls = `${BUTTON_BASE} ${BUTTON_VARIANTS[variant]} ${BUTTON_SIZES[size]} ${className}`;

  if (external) {
    return (
      <a
        href={href}
        target={/^https?:/i.test(href) ? '_blank' : undefined}
        rel="noopener noreferrer"
        aria-label={label}
        onClick={onClick}
        data-press
        className={cls}
      >
        {children}
      </a>
    );
  }

  return (
    <Link href={href} aria-label={label} onClick={onClick} data-press className={cls}>
      {children}
    </Link>
  );
}

/**
 * Круглая кнопка из одного значка. Подпись обязательна: она и для чтения с
 * экрана, и всплывает подсказкой под курсором.
 */
export function IconButton({
  icon,
  label,
  tone = 'plain',
  size = 44,
  iconSize = 20,
  tip = true,
  className = '',
  ...props
}: Omit<ButtonHTMLAttributes<HTMLButtonElement>, 'children'> & {
  icon: IconName;
  label: string;
  tone?: 'plain' | 'soft' | 'surface' | 'danger';
  size?: number;
  iconSize?: number;
  /** Подсказка под курсором. Выключается там, где рядом уже есть подпись. */
  tip?: boolean;
}) {
  return (
    <button
      type="button"
      aria-label={label}
      data-tip={tip ? label : undefined}
      style={{ width: size, height: size }}
      className={`grid shrink-0 place-items-center rounded-full outline-none [--press:.88] focus-visible:ring-2 focus-visible:ring-brand disabled:opacity-40 ${ICON_BUTTON_TONES[tone]} ${className}`}
      {...props}
    >
      <Icon name={icon} size={iconSize} />
    </button>
  );
}

const ICON_BUTTON_TONES = {
  plain: 'text-ink-2 hover:bg-surface-2 hover:text-ink',
  soft: 'bg-surface-2 text-ink-2 hover:bg-line hover:text-ink',
  surface: 'bg-surface text-ink-2 hover:text-ink',
  danger: 'text-ink-3 hover:bg-hot-soft hover:text-hot',
} as const;

/** Возврат к списку: одинаковый на всех вложенных страницах, слева сверху. */
export function BackLink({ href, children, className = '' }: { href: string; children: ReactNode; className?: string }) {
  return (
    <Link
      href={href}
      data-press
      className={`-ml-2 inline-flex min-h-11 items-center gap-1.5 rounded-full pl-2 pr-3.5 text-[15px] font-semibold text-ink-2 outline-none hover:text-ink focus-visible:ring-2 focus-visible:ring-brand ${className}`}
    >
      <Icon name="chevron-left" size={20} />
      {children}
    </Link>
  );
}

/** Ссылка «Вся афиша →» у заголовка раздела: стрелка едет вперёд. */
export function MoreLink({ href, children, className = '' }: { href: string; children: ReactNode; className?: string }) {
  return (
    <Link
      href={href}
      data-press
      className={`-mx-2 inline-flex min-h-11 shrink-0 items-center gap-1 whitespace-nowrap rounded-full px-2 text-[15px] font-bold text-brand-ink outline-none hover:text-brand focus-visible:ring-2 focus-visible:ring-brand ${className}`}
    >
      {children}
      <Icon name="chevron-right" size={18} />
    </Link>
  );
}

/* ------------------------------------------------------------------ */
/*  Карточка                                                           */
/* ------------------------------------------------------------------ */

export function Card({
  children,
  className = '',
  as: Tag = 'div',
}: {
  children: ReactNode;
  className?: string;
  as?: 'div' | 'section' | 'article' | 'li';
}) {
  return (
    <Tag className={`rounded-[var(--radius-card)] bg-surface p-5 sm:p-6 ${className}`}>
      {children}
    </Tag>
  );
}

export function CardTitle({ children, className = '' }: { children: ReactNode; className?: string }) {
  return <h2 className={`text-lg font-bold text-ink-900 ${className}`}>{children}</h2>;
}

/* ------------------------------------------------------------------ */
/*  Бейдж                                                              */
/* ------------------------------------------------------------------ */

type BadgeTone = 'neutral' | 'brand' | 'success' | 'danger' | 'accent';

const BADGE_TONES: Record<BadgeTone, string> = {
  neutral: 'bg-ink-100 text-ink-700',
  brand: 'bg-brand-50 text-brand-700',
  success: 'bg-success-50 text-success-700',
  danger: 'bg-danger-50 text-danger-700',
  accent: 'bg-accent-50 text-accent-700',
};

export function Badge({
  children,
  tone = 'neutral',
  className = '',
}: {
  children: ReactNode;
  tone?: BadgeTone;
  className?: string;
}) {
  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-semibold leading-5 ${BADGE_TONES[tone]} ${className}`}
    >
      {children}
    </span>
  );
}

/* ------------------------------------------------------------------ */
/*  Прогресс                                                           */
/* ------------------------------------------------------------------ */

/**
 * Полоса прогресса. Значение — доля от 0 до 1.
 * Цвет меняется по уровню: красный → жёлтый → зелёный, чтобы состояние
 * читалось без чтения цифры.
 */
export function ProgressBar({
  value,
  label,
  showPercent = true,
  className = '',
}: {
  value: number;
  label?: string;
  showPercent?: boolean;
  className?: string;
}) {
  const percent = Math.round(Math.min(1, Math.max(0, value)) * 100);
  const tone = percent >= 80 ? 'bg-success-500' : percent >= 50 ? 'bg-accent-400' : 'bg-danger-500';

  return (
    <div className={className}>
      {(label || showPercent) && (
        <div className="mb-1.5 flex items-baseline justify-between gap-2">
          {label && <span className="text-sm font-medium text-ink-700">{label}</span>}
          {showPercent && <span className="text-sm font-semibold tabular-nums text-ink-500">{percent}%</span>}
        </div>
      )}
      <div
        className="h-2 w-full overflow-hidden rounded-full bg-ink-100"
        role="progressbar"
        aria-valuenow={percent}
        aria-valuemin={0}
        aria-valuemax={100}
        aria-label={label ?? 'Прогресс'}
      >
        <div className={`h-full rounded-full transition-all duration-500 ${tone}`} style={{ width: `${percent}%` }} />
      </div>
    </div>
  );
}

/* ------------------------------------------------------------------ */
/*  Служебные состояния                                                */
/* ------------------------------------------------------------------ */

export function Skeleton({ className = '' }: { className?: string }) {
  return <div aria-hidden className={`aj-skeleton rounded-[20px] ${className}`} />;
}

/**
 * Пустое состояние.
 *
 * Иконка задаётся именем из общего набора, а не произвольной строкой: так она
 * подчиняется цвету и толщине линий остального интерфейса и одинаково выглядит
 * на любой системе.
 */
export function EmptyState({
  icon = 'folder',
  title,
  description,
  action,
  as: Heading = 'h2',
}: {
  icon?: IconName;
  title: string;
  description?: string;
  action?: ReactNode;
  /** h1 — когда на странице, кроме этого, ничего нет. */
  as?: 'h1' | 'h2';
}) {
  return (
    <div className="flex flex-col items-center rounded-[28px] bg-surface px-6 py-12 text-center sm:py-14">
      <span className="aj-pop grid h-16 w-16 place-items-center rounded-[22px] bg-brand-soft text-brand-ink">
        <Icon name={icon} size={30} />
      </span>
      <Heading className="mt-5 text-balance text-xl font-extrabold text-ink">{title}</Heading>
      {description && <p className="mt-2 max-w-sm text-pretty text-[15px] leading-relaxed text-ink-2">{description}</p>}
      {action && <div className="mt-6">{action}</div>}
    </div>
  );
}

type AlertTone = 'info' | 'success' | 'danger';

const ALERT_TONES: Record<AlertTone, { box: string; icon: IconName }> = {
  info: { box: 'bg-brand-soft text-brand-ink', icon: 'info' },
  success: { box: 'bg-ok-soft text-ok', icon: 'check' },
  danger: { box: 'bg-hot-soft text-hot', icon: 'alert' },
};

/** Сообщение на странице. Для короткого «сохранено» есть toast(). */
export function Alert({ tone = 'info', children, className = '' }: { tone?: AlertTone; children: ReactNode; className?: string }) {
  const look = ALERT_TONES[tone];
  return (
    <div role={tone === 'danger' ? 'alert' : 'status'} className={`aj-rise flex items-start gap-3 rounded-[18px] p-4 text-[15px] font-medium leading-snug ${look.box} ${className}`}>
      <Icon name={look.icon} size={20} className="mt-px" />
      <div className="min-w-0 flex-1">{children}</div>
    </div>
  );
}

/* ------------------------------------------------------------------ */
/*  Статистика                                                         */
/* ------------------------------------------------------------------ */

/**
 * Карточка метрики.
 *
 * Порядок элементов важен: сначала мелкая подпись, потом крупное число.
 * Взгляд идёт по числам сверху вниз, а подписи читаются только там, где число
 * заинтересовало. Если поменять местами, глазу придётся каждый раз
 * перепрыгивать через текст.
 *
 * Необязательная полоса внизу показывает долю от предела. Она появляется только
 * когда предел действительно есть: полоса без верхней границы ничего не значит.
 */
export function Stat({
  label,
  value,
  hint,
  icon,
  progress,
  progressNote,
}: {
  label: string;
  value: ReactNode;
  hint?: string;
  icon?: IconName;
  /** Доля заполнения 0..1. Без неё полоса не рисуется. */
  progress?: number;
  /** Подпись справа под полосой, обычно вида «7 из 10». */
  progressNote?: string;
}) {
  const percent = progress === undefined ? null : Math.round(Math.min(1, Math.max(0, progress)) * 100);

  return (
    <div className="rounded-[var(--radius-card)] bg-surface p-4">
      <div className="flex items-start justify-between gap-2">
        <span className="text-[13px] font-medium text-ink-400">{label}</span>
        {icon && <Icon name={icon} size={16} className="text-ink-300" />}
      </div>

      <div className="mt-1 font-display text-2xl font-extrabold tabular-nums text-ink-900">{value}</div>
      {hint && <div className="mt-0.5 text-xs text-ink-400">{hint}</div>}

      {percent !== null && (
        <>
          <div className="mt-4 h-1.5 overflow-hidden rounded-full bg-ink-100">
            <div
              className="h-full rounded-full bg-brand-500 transition-all duration-500"
              style={{ width: `${percent}%` }}
            />
          </div>
          <div className="mt-2 flex items-center justify-between text-xs">
            <span className="font-semibold tabular-nums text-brand-600">{percent}%</span>
            {progressNote && <span className="tabular-nums text-ink-400">{progressNote}</span>}
          </div>
        </>
      )}
    </div>
  );
}

/** Заголовок раздела страницы. */
export function SectionHeader({
  title,
  description,
  action,
}: {
  title: string;
  description?: string;
  action?: ReactNode;
}) {
  return (
    <div className="mb-3 flex min-h-11 flex-wrap items-center justify-between gap-x-4 gap-y-2">
      <div>
        <h2 className="text-[22px] font-extrabold leading-tight tracking-[-0.02em] text-ink sm:text-[26px]">{title}</h2>
        {description && <p className="mt-1 text-[15px] text-ink-3">{description}</p>}
      </div>
      {action}
    </div>
  );
}

/* ------------------------------------------------------------------ */
/*  Поверхности помимо карточки                                        */
/* ------------------------------------------------------------------ */

type RailTone = 'brand' | 'accent' | 'success' | 'danger' | 'neutral';

/** Тон строки — едва заметная подложка; смысл всегда продублирован словами. */
const RAIL_TONES: Record<RailTone, string> = {
  brand: 'bg-brand-50',
  accent: 'bg-gold-soft',
  success: 'bg-ok-soft',
  danger: 'bg-hot-soft',
  neutral: 'bg-surface',
};

/**
 * Строка списка: темы, задания, объявления. Компактнее карточки и держит
 * несколько соседних строк одним списком.
 */
export function RailRow({
  tone = 'neutral',
  interactive = false,
  className = '',
  children,
}: {
  tone?: RailTone;
  /** true добавляет отклик на наведение. Ставится только у кликабельных строк. */
  interactive?: boolean;
  className?: string;
  children: ReactNode;
}) {
  return (
    <div className={`relative overflow-hidden rounded-[20px] px-5 py-4 ${RAIL_TONES[tone]} ${interactive ? 'aj-card' : ''} ${className}`}>
      {children}
    </div>
  );
}

/**
 * Панель для плотных данных.
 *
 * Отличается от карточки отсутствием тени и меньшим внутренним отступом.
 * Таблице тень не нужна: она и так читается как отдельный объект за счёт
 * собственной сетки, а лишняя глубина делает страницу тяжелее.
 */
export function Panel({ className = '', children }: { className?: string; children: ReactNode }) {
  return <div className={`rounded-[var(--radius-control)] bg-surface ${className}`}>{children}</div>;
}

/**
 * Микроподпись над крупным заголовком раздела.
 *
 * Существует, чтобы страницы открывались по-разному. Когда каждый экран начинается
 * одинаковым заголовком с серой строкой под ним, продукт выглядит собранным
 * по шаблону.
 */
/*
  Подпись раздела — спокойная, а не оранжевая капслоком с разрядкой.

  Прежний вариант (11 пикселей, всё прописными, разрядка 0.2em, фирменный
  оранжевый) — самый узнаваемый «надзаголовок» типовых интерфейсов. Он
  кричит на каждом разделе одинаково громко, и из-за этого перестаёт
  выделять хоть что-нибудь: страница с шестью такими подписями выглядит
  как страница без единой.

  Прописные буквы вдобавок плохо служат кириллице: разрядка в 0.2em
  разваливает казахские слова с диакритикой сильнее, чем латиницу, ради
  которой этот приём и придуман.
*/
export function Kicker({ children }: { children: ReactNode }) {
  return <p className="text-[13px] font-medium text-ink-500">{children}</p>;
}
