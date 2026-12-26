/**
 * Текст организатора с кликабельными ссылками.
 *
 * В описаниях событий почти всегда есть адрес регистрации (Google Forms,
 * Telegram), и раньше он был просто текстом: на телефоне его не нажать,
 * а длинный адрес без пробелов растягивал страницу на сотни пикселей
 * вправо. Здесь ссылки становятся ссылками, а любая длинная строка
 * переносится в любом месте (overflow-wrap: anywhere).
 *
 * Ссылкой становится только http/https — через тот же safeExternalUrl,
 * что и остальные внешние адреса: javascript: и data: остаются текстом.
 */

import { Fragment } from 'react';
import { safeExternalUrl } from '@/lib/safeUrl';

// Адрес до пробела; хвостовую пунктуацию (точка, запятая, скобка) отрезаем ниже.
const URL_PATTERN = /(https?:\/\/[^\s<>"]+)/g;
const TRAILING = /[.,;:!?)\]»"']+$/;

export function LinkifiedText({ text, className = '' }: { text: string; className?: string }) {
  const parts = text.split(URL_PATTERN);
  return (
    <p className={`whitespace-pre-line [overflow-wrap:anywhere] ${className}`}>
      {parts.map((part, index) => {
        if (index % 2 === 0) return <Fragment key={index}>{part}</Fragment>;
        const tail = part.match(TRAILING)?.[0] ?? '';
        const raw = tail ? part.slice(0, -tail.length) : part;
        const href = safeExternalUrl(raw);
        if (!href) return <Fragment key={index}>{part}</Fragment>;
        return (
          <Fragment key={index}>
            <a
              href={href}
              target="_blank"
              rel="noopener noreferrer nofollow ugc"
              className="font-semibold text-brand-ink underline decoration-brand/35 underline-offset-[3px] transition-[text-decoration-color] hover:decoration-brand"
            >
              {raw.replace(/^https?:\/\//, '')}
            </a>
            {tail}
          </Fragment>
        );
      })}
    </p>
  );
}
