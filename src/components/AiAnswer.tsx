'use client';

/**
 * Ответ наставника: разметка вместо сплошного текста и регулировка кегля.
 *
 * Было: один <p> с whitespace-pre-line. Модель отвечает заголовками,
 * списками и шагами решения, но вся эта разметка выводилась сырым текстом —
 * звёздочки, решётки и дефисы прямо в абзаце. Отсюда ощущение «сплошной
 * документации»: у ответа не было ни ритма, ни уровней, ни возможности
 * зацепиться взглядом за нужный шаг.
 *
 * Размер шрифта отдан читателю и запоминается. Ответ наставника читают в
 * двух разных режимах — бегло с телефона и вдумчиво с разбором на большом
 * экране, — и один кегль не годится обоим.
 */

import { useCallback, useMemo, useSyncExternalStore } from 'react';
import { parseAiText } from '@/lib/aiText';
import type { Block, Inline } from '@/lib/aiText';
import { MathText } from '@/components/MathText';
import type { Dict } from '@/lib/i18n';
import { useStore } from './StoreProvider';

export type AiTextScale = 's' | 'm' | 'l';

const STORAGE_KEY = 'tanym.aiTextScale';

const SCALE_CLASS: Record<AiTextScale, { body: string; h2: string; h3: string; code: string }> = {
  s: { body: 'text-[14px] leading-[1.6]', h2: 'text-[16px]', h3: 'text-[15px]', code: 'text-[13px]' },
  m: { body: 'text-[16px] leading-[1.6]', h2: 'text-[18px]', h3: 'text-[17px]', code: 'text-[14px]' },
  l: { body: 'text-[19px] leading-[1.55]', h2: 'text-[22px]', h3: 'text-[20px]', code: 'text-[17px]' },
};

const NEXT_SCALE: Record<AiTextScale, AiTextScale> = { s: 'm', m: 'l', l: 's' };

const SCALE_TEXT: Dict<{ label: string } & Record<AiTextScale, string>> = {
  ru: { label: 'Размер текста', s: 'мелкий', m: 'обычный', l: 'крупный' },
  kk: { label: 'Мәтін өлшемі', s: 'ұсақ', m: 'қалыпты', l: 'ірі' },
  en: { label: 'Text size', s: 'small', m: 'normal', l: 'large' },
};

/*
  Подписчики на смену размера.

  Ответов на странице много, каждый рисует свой блок. Без общей рассылки
  переключатель поменял бы кегль только у того ответа, рядом с которым его
  нажали, а остальные остались бы прежними — настройка выглядела бы
  сломанной. localStorage здесь только хранилище, а рассылка — способ
  уведомить уже смонтированные блоки.
*/
const listeners = new Set<(scale: AiTextScale) => void>();

function readScale(): AiTextScale {
  if (typeof window === 'undefined') return 'm';
  try {
    const saved = window.localStorage.getItem(STORAGE_KEY);
    return saved === 's' || saved === 'm' || saved === 'l' ? saved : 'm';
  } catch {
    return 'm';
  }
}

/*
  Кэш снимка. useSyncExternalStore спрашивает значение часто, и лазить в
  localStorage на каждый вызов незачем: хранилище меняем только мы сами.
*/
let currentScale: AiTextScale | null = null;

function getSnapshot(): AiTextScale {
  if (currentScale === null) currentScale = readScale();
  return currentScale;
}

/*
  На сервере localStorage нет, и снимок обязан быть детерминированным —
  иначе серверная и клиентская разметка разойдутся. Реальное значение
  приедет сразу после гидратации.
*/
function getServerSnapshot(): AiTextScale {
  return 'm';
}

function subscribe(notify: () => void): () => void {
  const wrapped = () => notify();
  listeners.add(wrapped);
  return () => {
    listeners.delete(wrapped);
  };
}

function writeScale(scale: AiTextScale) {
  currentScale = scale;
  try {
    window.localStorage.setItem(STORAGE_KEY, scale);
  } catch {
    // Приватный режим или запрет на хранилище: настройка не переживёт
    // перезагрузку, но в текущей сессии обязана работать.
  }
  listeners.forEach((notify) => notify(scale));
}

/**
 * Внешнее хранилище вместо состояния с эффектом.
 *
 * Значение живёт вне React (localStorage плюс рассылка подписчикам), и
 * useSyncExternalStore — ровно тот инструмент, что для этого предназначен:
 * он сам разводит серверный и клиентский снимок, поэтому не нужен ни
 * эффект, ни лишний кадр с чужим кеглем после гидратации.
 */
export function useAiTextScale(): [AiTextScale, (scale: AiTextScale) => void] {
  const scale = useSyncExternalStore(subscribe, getSnapshot, getServerSnapshot);
  const update = useCallback((next: AiTextScale) => writeScale(next), []);
  return [scale, update];
}

function renderInline(spans: Inline[], keyPrefix: string, codeClass: string) {
  return spans.map((span, index) => {
    const key = keyPrefix + '-' + index;
    if (span.kind === 'bold') {
      return (
        <strong key={key} className="font-bold text-ink">
          <MathText>{span.text}</MathText>
        </strong>
      );
    }
    if (span.kind === 'italic') {
      return (
        <em key={key} className="italic">
          <MathText>{span.text}</MathText>
        </em>
      );
    }
    if (span.kind === 'code') {
      return (
        <code
          key={key}
          className={
            'rounded-md bg-surface-2 px-1.5 py-0.5 font-mono text-brand-ink ' + codeClass
          }
        >
          <MathText plain>{span.text}</MathText>
        </code>
      );
    }
    return <MathText key={key}>{span.text}</MathText>;
  });
}

function renderBlock(block: Block, index: number, scale: AiTextScale) {
  const s = SCALE_CLASS[scale];
  const key = 'b' + index;

  if (block.kind === 'heading') {
    return block.level === 2 ? (
      <h3 key={key} className={'mt-4 mb-1.5 font-bold text-ink first:mt-0 ' + s.h2}>
        {renderInline(block.spans, key, s.code)}
      </h3>
    ) : (
      <h4 key={key} className={'mt-3 mb-1 font-bold text-ink first:mt-0 ' + s.h3}>
        {renderInline(block.spans, key, s.code)}
      </h4>
    );
  }

  if (block.kind === 'bullets') {
    return (
      <ul key={key} className="my-2 space-y-1.5 pl-1">
        {block.items.map((item, i) => (
          <li key={key + '-' + i} className="flex gap-2.5">
            <span aria-hidden className="mt-[0.6em] h-1.5 w-1.5 shrink-0 rounded-full bg-brand" />
            <span className="min-w-0 flex-1">{renderInline(item, key + '-' + i, s.code)}</span>
          </li>
        ))}
      </ul>
    );
  }

  if (block.kind === 'numbers') {
    return (
      <ol key={key} className="my-2 space-y-1.5">
        {block.items.map((item, i) => (
          <li key={key + '-' + i} className="flex gap-2.5">
            <span
              aria-hidden
              className="mt-[0.05em] grid h-6 min-w-6 shrink-0 place-items-center rounded-full bg-brand-soft px-1 text-[13px] font-bold tabular-nums text-brand-ink"
            >
              {block.start + i}
            </span>
            <span className="min-w-0 flex-1">{renderInline(item, key + '-' + i, s.code)}</span>
          </li>
        ))}
      </ol>
    );
  }

  if (block.kind === 'quote') {
    return (
      <blockquote
        key={key}
        className="my-2.5 rounded-[var(--radius-control)] bg-brand-soft px-3.5 py-2 text-brand-ink"
      >
        {renderInline(block.spans, key, s.code)}
      </blockquote>
    );
  }

  if (block.kind === 'code') {
    return (
      <pre
        key={key}
        className={
          'my-2.5 overflow-x-auto rounded-[var(--radius-control)] bg-surface-2 p-3 font-mono text-ink ' + s.code
        }
      >
        <code>{block.text}</code>
      </pre>
    );
  }

  return (
    <p key={key} className="my-2 first:mt-0 last:mb-0">
      {renderInline(block.spans, key, s.code)}
    </p>
  );
}

/**
 * Размер текста одной кнопкой: каждое нажатие берёт следующий из трёх.
 * Одна на весь разговор, поэтому стоит в его шапке, а не в каждом ответе.
 */
export function AiTextScaleControl({
  scale,
  onChange,
  className = '',
}: {
  scale: AiTextScale;
  onChange: (scale: AiTextScale) => void;
  className?: string;
}) {
  const { state } = useStore();
  const t = SCALE_TEXT[state.language];
  return (
    <button
      type="button"
      aria-label={`${t.label}: ${t[scale]}`}
      data-tip={t.label}
      data-tip-align="end"
      onClick={() => onChange(NEXT_SCALE[scale])}
      className={`flex h-11 min-w-11 items-baseline justify-center gap-px rounded-full px-2.5 font-bold leading-[44px] text-ink-2 outline-none [--press:.9] hover:bg-surface-2 hover:text-ink focus-visible:ring-2 focus-visible:ring-brand ${className}`}
    >
      <span aria-hidden className={`text-[13px] transition-colors duration-200 ${scale === 's' ? 'text-brand-ink' : ''}`}>
        А
      </span>
      <span aria-hidden className={`text-[17px] transition-colors duration-200 ${scale === 'm' ? 'text-brand-ink' : ''}`}>
        А
      </span>
      <span aria-hidden className={`text-[22px] transition-colors duration-200 ${scale === 'l' ? 'text-brand-ink' : ''}`}>
        А
      </span>
    </button>
  );
}

export function AiAnswer({ text, scale }: { text: string; scale: AiTextScale }) {
  // Разбор кэшируем: ответы длинные, а перерисовок при смене кегля много.
  const blocks = useMemo(() => parseAiText(text), [text]);
  return (
    <div className={SCALE_CLASS[scale].body + ' text-ink [overflow-wrap:anywhere]'}>
      {blocks.map((block, index) => renderBlock(block, index, scale))}
    </div>
  );
}
