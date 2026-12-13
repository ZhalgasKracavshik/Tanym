/**
 * Логотип и словесный знак. Имя берётся из SITE_NAME (src/lib/site.ts): сменить
 * название — значит поменять одну константу.
 *
 * Знак собран как SVG, а не подключён присланным PNG, по двум причинам.
 * У файла белый фон, а не прозрачный: на тёмной панели входа он дал бы
 * белый прямоугольник вокруг знака. И это растр — в шапке знак рисуется
 * на 26–30 пикселях, а на экране с удвоенной плотностью такой PNG
 * заметно мылит края. Векторный знак масштабируется без потерь и красится
 * токенами.
 *
 * Словесный знак берёт цвет от родителя (currentColor), а не задаёт свой:
 * он стоит и на белой шапке, и на тёмной колонке входа, и вшитый цвет
 * пришлось бы каждый раз переопределять.
 */

import { useId } from 'react';
import { SITE_NAME } from '@/lib/site';

interface LogoProps {
  size?: number;
  className?: string;
  showText?: boolean;
  /** Капсулы «дышат» — для экрана загрузки (стили t-cap-* в globals.css). */
  animated?: boolean;
}

export function LogoMark({ size = 32, className = '', animated = false }: LogoProps) {
  const gradientId = `aj-fire-${useId().replace(/:/g, '')}`;
  return (
    <svg
      viewBox="0 0 40 40"
      width={size}
      height={size}
      className={`shrink-0 ${className}`}
      aria-hidden="true"
      focusable="false"
      xmlns="http://www.w3.org/2000/svg"
    >
      {/*
        Чернильная капсула и огненная поверх — те же цвета, что у интерфейса:
        белый (в светлой теме чёрный) и оранжевый акцент. Огненная — с тем же
        градиентом янтарь → оранжевый → коралл, что у «визиток» на страницах.
        id у градиента свой у каждого знака (useId): общий ломался, когда
        первый знак на странице скрыт (display: none) — ссылка на его
        определение у остальных переставала рисоваться.
      */}
      <defs>
        <linearGradient id={gradientId} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#ffb020" />
          <stop offset="0.55" stopColor="#ff7a1a" />
          <stop offset="1" stopColor="#ff2e63" />
        </linearGradient>
      </defs>

      {/*
        Две наклонные капсулы: длинная снизу-слева вверх и короткая поверх
        неё справа. Наклон задан одним поворотом на всю группу — так обе
        части гарантированно лежат под одним углом.
      */}
      <g transform="rotate(20 20 20)">
        <rect x="11" y="6" width="11" height="29" rx="5.5" style={{ fill: 'var(--ink)' }} className={animated ? 't-cap-back' : undefined} />
        <rect x="18.5" y="3" width="10" height="18" rx="5" style={{ fill: `url(#${gradientId})` }} className={animated ? 't-cap-front' : undefined} />
      </g>
    </svg>
  );
}

export function Logo({ size = 32, className = '', showText = true }: LogoProps) {
  return (
    <span className={`inline-flex items-center gap-2 ${className}`}>
      <LogoMark size={size} />
      {showText && (
        <span
          className="select-none font-display text-[1.35rem] font-extrabold leading-none tracking-[-0.03em]"
          style={{ fontSize: size * 0.68 }}
        >
          {SITE_NAME}
        </span>
      )}
    </span>
  );
}
