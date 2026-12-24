/**
 * Общие части главных экранов: «Моего пути» ученика и главной учителя.
 * Самое важное на обоих выглядит одинаково: сколько дней до конца
 * регистрации и что с этим сделать.
 */

import type { ReactNode } from 'react';
import { dateFormat } from '@/lib/dateFormat';
import { daysLeftUntil, formatEventDate, kkUntil } from '@/lib/events';
import type { Dict, Language } from '@/lib/i18n';
import Link from '@/lib/navigation';
import { pluralRu } from '@/lib/plural';
import { Icon, type IconName } from './Icon';
import { MoreLink } from './ui';

/** Приветствие и сегодняшнее число: сроки ниже считаются от него. */
export function HomeHeader({ title, lang }: { title: string; lang: Language }) {
  const today = dateFormat(lang, { weekday: 'long', day: 'numeric', month: 'long', timeZone: 'Asia/Almaty' }).format(new Date());
  return (
    <header>
      <h1 className="text-balance text-[36px] leading-none text-ink sm:text-[52px]">{title}</h1>
      <p className="mt-2.5 text-[15px] text-ink-3 first-letter:uppercase">{today}</p>
    </header>
  );
}

/** Заголовок раздела: крупная подпись, рядом тихое уточнение, справа «ещё». */
export function SectionHead({ title, sub, link }: { title: string; sub?: string; link?: { href: string; label: ReactNode } }) {
  return (
    <div className="mb-3 flex items-center justify-between gap-3">
      <h2 className="flex min-w-0 flex-wrap items-baseline gap-x-2.5 text-[22px] font-extrabold tracking-[-0.02em] text-ink sm:text-[26px]">
        {title}
        {sub && <span className="text-[15px] font-medium tracking-normal text-ink-3">{sub}</span>}
      </h2>
      {link && <MoreLink href={link.href}>{link.label}</MoreLink>}
    </div>
  );
}

const DAYS: Dict<{ today: string; lastDay: string; days: (n: number) => string; until: (date: string) => string }> = {
  ru: { today: 'Сегодня', lastDay: 'последний день регистрации', days: (n) => pluralRu(n, 'день', 'дня', 'дней'), until: (date) => `до ${date}` },
  kk: { today: 'Бүгін', lastDay: 'тіркеудің соңғы күні', days: () => 'күн', until: (date) => kkUntil(date) },
  en: { today: 'Today', lastDay: 'the last day to register', days: (n) => (n === 1 ? 'day' : 'days'), until: (date) => `by ${date}` },
};

/** Подпись над числом дней. Точка краснеет, когда осталось до трёх. */
export function DaysCaption({ deadline, children }: { deadline: string; children: string }) {
  return (
    <p className="flex items-center gap-2.5 text-[15px] font-bold text-ink-2">
      <span aria-hidden className={`h-2.5 w-2.5 shrink-0 rounded-full ${daysLeftUntil(deadline) <= 3 ? 't-live-dot bg-hot' : 'bg-gold'}`} />
      {children}
    </p>
  );
}

/** Сколько дней осталось, самым крупным на экране. */
export function BigDays({ deadline, lang }: { deadline: string; lang: Language }) {
  const t = DAYS[lang];
  const days = daysLeftUntil(deadline);
  if (days <= 0) {
    return (
      <div className="mt-4">
        <span className="block font-display text-[52px] font-extrabold leading-[0.95] tracking-[-0.045em] text-hot sm:text-[72px]">{t.today}</span>
        <span className="mt-2 block text-[15px] text-ink-3">{t.lastDay}</span>
      </div>
    );
  }
  return (
    <div className="mt-4 flex items-end gap-3">
      <span className={`font-display text-[88px] font-extrabold leading-[0.8] tracking-[-0.05em] sm:text-[112px] ${days <= 3 ? 'text-hot' : 'text-ink'}`}>{days}</span>
      <span className="pb-0.5">
        <span className="block text-[20px] font-extrabold leading-tight text-ink">{t.days(days)}</span>
        <span className="block text-[15px] text-ink-3">{t.until(formatEventDate(deadline, lang))}</span>
      </span>
    </div>
  );
}

/** Плитки «куда ещё»: то, ради чего заходят реже. */
export function QuickTiles({ items }: { items: { href: string; label: string; icon: IconName }[] }) {
  return (
    <div className="grid grid-cols-2 gap-2">
      {items.map((item) => (
        <Link
          key={item.href}
          href={item.href}
          className="aj-card flex min-h-[104px] flex-col justify-between gap-3 rounded-[var(--radius-card)] bg-surface p-4 text-[15px] font-bold leading-[1.2] text-ink outline-none focus-visible:ring-2 focus-visible:ring-brand"
        >
          <Icon name={item.icon} size={22} className="text-brand-ink" />
          {item.label}
        </Link>
      ))}
    </div>
  );
}
