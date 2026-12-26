'use client';

/**
 * «Страница не найдена» и «что-то пошло не так».
 *
 * Без них человек видел стандартный экран Next.js на английском, без единой
 * ссылки обратно. Картинка та же, что на всём сайте: пустой остров, где
 * ещё ничего не построено.
 */

import type { ReactNode } from 'react';
import { CityArt } from '@/components/city/CityArt';
import { Icon, type IconName } from '@/components/Icon';

export function ErrorScreen({
  icon,
  tone = 'brand',
  title,
  text,
  actions,
}: {
  icon: IconName;
  /** hot: сбой, а не просто неверный адрес. */
  tone?: 'brand' | 'hot';
  title: string;
  text: string;
  actions: ReactNode;
}) {
  return (
    <div className="mx-auto flex w-full max-w-[600px] flex-col items-center px-4 pb-16 pt-5 text-center sm:px-6 sm:pt-10">
      <CityArt shot="grow0" priority className="aj-rise aspect-[16/9] w-full rounded-[28px]" />
      {/* Кружок цвета фона «вырезает» значок из нижнего края картинки. */}
      <span className="aj-pop relative -mt-11 grid h-[88px] w-[88px] place-items-center rounded-full bg-bg">
        <span className={`grid h-[72px] w-[72px] place-items-center rounded-full ${tone === 'hot' ? 'bg-hot-soft text-hot' : 'bg-marker text-on-marker'}`}>
          <Icon name={icon} size={32} />
        </span>
      </span>
      <h1 className="mt-3 text-balance text-[34px] leading-[1.05] text-ink sm:text-[44px]">{title}</h1>
      <p className="mt-3 max-w-[44ch] text-pretty text-[16px] leading-relaxed text-ink-2">{text}</p>
      <div className="mt-7 flex w-full flex-col gap-2.5 sm:w-auto sm:flex-row">{actions}</div>
    </div>
  );
}
