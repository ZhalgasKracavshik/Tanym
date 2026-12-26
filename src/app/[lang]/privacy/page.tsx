/**
 * Данные и приватность: что хранится, кто видит, где лежит, как удалить.
 *
 * Продуктом пользуются несовершеннолетние, и текст, который обещает больше
 * или меньше реального, хуже отсутствия текста. Содержание и связь каждой
 * строки с базой описаны в text.ts.
 */

import type { Metadata } from 'next';
import type { ReactNode } from 'react';
import { Icon } from '@/components/Icon';
import { SupportLink } from '@/components/SupportLink';
import { isAiConfigured } from '@/lib/ai/gemini';
import { contactActions } from '@/lib/contact';
import { dateFormat } from '@/lib/dateFormat';
import { localeAlternates } from '@/lib/locale';
import { languageOfParams, pageTitle } from '@/lib/pageTitles';
import { SUPPORT_CONTACT } from '@/lib/site';
import { PrivacySettingsLink } from './PrivacySettingsLink';
import { TEXT, UPDATED, type Fact } from './text';

type Props = { params: Promise<{ lang: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { lang } = await params;
  const t = TEXT[languageOfParams(lang)];
  return { title: pageTitle(t.metaTitle), description: t.metaText, alternates: localeAlternates('/privacy', lang) };
}

export default async function PrivacyPage({ params }: Props) {
  const lang = languageOfParams((await params).lang);
  const t = TEXT[lang];
  const updated = dateFormat(lang, { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' }).format(new Date(UPDATED));
  // Контакт не задан: не обещаем «напишите нам» без кнопки.
  const reachable = contactActions(SUPPORT_CONTACT).length > 0;
  const services = isAiConfigured() ? [...t.whereList, t.mentor] : t.whereList;
  const sections = [
    { id: 'stored', title: t.stored },
    { id: 'browser', title: t.local },
    { id: 'seen', title: t.seen },
    { id: 'where', title: t.where },
    { id: 'minors', title: t.minors },
    { id: 'delete', title: t.remove },
  ];

  return (
    <div className="mx-auto max-w-[1080px] px-4 pb-16 pt-6 sm:px-6 lg:pb-24 lg:pt-12">
      <header className="aj-rise max-w-[720px]">
        <h1 className="text-balance text-[36px] leading-[1.02] text-ink sm:text-[52px]">{t.title}</h1>
        <p className="mt-4 text-pretty text-[17px] leading-relaxed text-ink-2">{t.lead}</p>
        <p className="mt-3 text-sm text-ink-3">
          {t.updated} <time dateTime={UPDATED}>{updated}</time>
        </p>
      </header>

      <ul className="mt-7 grid gap-3 rounded-[28px] bg-brand-soft p-5 sm:p-6 md:grid-cols-3 md:gap-6">
        {t.promises.map((promise) => (
          <li key={promise} className="flex gap-3 text-[15px] font-semibold leading-snug text-ink">
            <Icon name="check" size={20} strokeWidth={2.4} className="shrink-0 text-brand-ink" />
            {promise}
          </li>
        ))}
      </ul>

      <div className="mt-12 grid grid-cols-1 gap-x-14 lg:mt-16 lg:grid-cols-[minmax(0,1fr)_220px]">
        <div className="min-w-0 space-y-12 lg:space-y-16">
          <Part id="stored" title={t.stored}>
            <Facts items={t.storedList} />
          </Part>
          <Part id="browser" title={t.local}>
            <Prose items={t.localText} />
          </Part>
          <Part id="seen" title={t.seen}>
            <Facts items={t.seenList} />
          </Part>
          <Part id="where" title={t.where}>
            <Prose items={[t.whereLead]} />
            <Facts items={services} className="mt-4" />
          </Part>
          <Part id="minors" title={t.minors}>
            <Prose items={t.minorsText} />
          </Part>
          <Part id="delete" title={t.remove}>
            <Prose items={[...t.removeText, reachable ? t.removeContact : t.removeAdmin]} />
            <div className="mt-5 flex flex-wrap gap-2.5 empty:hidden">
              <SupportLink variant="primary" message={t.removeMessage} />
              <PrivacySettingsLink label={t.settings} />
            </div>
          </Part>
        </div>

        <nav aria-label={t.contents} className="hidden self-start lg:sticky lg:top-[92px] lg:block">
          <p className="text-sm font-bold text-ink">{t.contents}</p>
          <ul className="mt-2">
            {sections.map(({ id, title }) => (
              <li key={id}>
                <a
                  href={`#${id}`}
                  className="block rounded-lg py-1.5 text-[15px] leading-snug text-ink-2 outline-none transition-colors hover:text-brand-ink focus-visible:ring-2 focus-visible:ring-brand"
                >
                  {title}
                </a>
              </li>
            ))}
          </ul>
        </nav>
      </div>
    </div>
  );
}

function Part({ id, title, children }: { id: string; title: string; children: ReactNode }) {
  return (
    <section aria-labelledby={id}>
      <h2 id={id} className="scroll-mt-24 text-balance text-[24px] font-extrabold leading-tight tracking-[-0.02em] text-ink sm:text-[28px]">
        {title}
      </h2>
      <div className="mt-4">{children}</div>
    </section>
  );
}

function Facts({ items, className = '' }: { items: Fact[]; className?: string }) {
  return (
    <dl className={`rounded-[28px] bg-surface px-5 py-1.5 sm:px-7 ${className}`}>
      {items.map(([title, text]) => (
        <div key={title} className="grid gap-1 border-b border-line py-4 last:border-0 sm:grid-cols-[180px_minmax(0,1fr)] sm:gap-6">
          <dt className="text-[16px] font-bold leading-snug text-ink">{title}</dt>
          <dd className="text-pretty text-[15px] leading-relaxed text-ink-2">{text}</dd>
        </div>
      ))}
    </dl>
  );
}

function Prose({ items }: { items: string[] }) {
  return (
    <div className="max-w-[68ch] space-y-3 text-pretty text-[16px] leading-relaxed text-ink-2">
      {items.map((item) => (
        <p key={item}>{item}</p>
      ))}
    </div>
  );
}
