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
  /*
    Свои id градиентов у каждого экземпляра. С общими id второй знак на
    странице ссылался на градиент первого, а первый лежит в мобильной
    полосе, скрытой на ПК (display:none), — и знак в боковом меню
    пропадал целиком.
  */
  const uid = useId().replace(/[^a-zA-Z0-9_-]/g, '');
  const back = `aj-mark-back-${uid}`;
  const front = `aj-mark-front-${uid}`;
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
      <defs>
        {/*
          Градиент идёт сверху-справа вниз-влево, повторяя наклон самого
          знака: так переход цвета читается вдоль
          штриха, а не поперёк него.
        */}
        <linearGradient id={back} x1="72%" y1="0%" x2="18%" y2="100%">
          <stop offset="0%" stopColor="#2D4FB8" />
          <stop offset="52%" stopColor="#2D4FB8" />
          <stop offset="100%" stopColor="#2D4FB8" />
        </linearGradient>
        {/* Ровные цвета без перелива: синие чернила держат палитру, золото — «Altyn» в названии. */}
        <linearGradient id={front} x1="65%" y1="0%" x2="25%" y2="100%">
          <stop offset="0%" stopColor="#FFD23F" />
          <stop offset="55%" stopColor="#FFD23F" />
          <stop offset="100%" stopColor="#FFD23F" />
        </linearGradient>
      </defs>

      {/*
        Две наклонные капсулы: длинная снизу-слева вверх и короткая поверх
        неё справа. Наклон задан одним поворотом на всю группу — так обе
        части гарантированно лежат под одним углом.
      */}
      <g transform="rotate(20 20 20)">
        <rect x="11" y="6" width="11" height="29" rx="5.5" fill={`url(#${back})`} className={animated ? 't-cap-back' : undefined} />
        <rect x="18.5" y="3" width="10" height="18" rx="5" fill={`url(#${front})`} className={animated ? 't-cap-front' : undefined} />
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
          className="select-none text-[1.35rem] font-medium leading-none tracking-[-0.02em]"
          style={{ fontSize: size * 0.72 }}
        >
          {SITE_NAME}
        </span>
      )}
    </span>
  );
}
