'use client';

/**
 * Лендинг AltynJol, направление «Город у моря».
 *
 * Пилот собран вокруг одной проблемы: ученик узнаёт об олимпиаде, когда
 * регистрация уже закрылась. Первый экран — живой город и лента ближайших
 * сроков. Дальше путь ученика (город растёт за прокруткой), экраны учителя и
 * родителя, которые можно понажимать, архив заданий и «предложить событие».
 *
 * Данные только настоящие: сроки и примеры берут события из живой афиши.
 */

import { CityArt } from '@/components/city/CityArt';
import { Icon } from '@/components/Icon';
import { Adults } from '@/components/landing/Adults';
import { Hero } from '@/components/landing/Hero';
import { Journey } from '@/components/landing/Journey';
import { TEXT, type Copy } from '@/components/landing/text';
import { Logo } from '@/components/Logo';
import { Reveal } from '@/components/motion';
import { useLang } from '@/lib/i18n';
import Link from '@/lib/navigation';
import { SITE_NAME } from '@/lib/site';
import { useSchoolAuth } from '@/lib/supabase/useSchoolAuth';

export default function HomePage() {
  const lang = useLang();
  const t = TEXT[lang];
  const { profile } = useSchoolAuth();

  return (
    <div className="overflow-x-clip">
      <div className="t-progress" aria-hidden />
      <Hero t={t} lang={lang} />

      <Journey t={t} lang={lang} cta={profile ? (profile.role === 'student' ? '/city' : null) : '/register'} />
      <Adults t={t} lang={lang} family={profile?.role === 'parent'} />

      {/* --- Архив и «предложить» --- */}
      <section className="mx-auto grid max-w-[1360px] grid-cols-1 gap-5 px-4 py-20 sm:px-6 lg:grid-cols-[1.4fr_1fr] lg:py-28">
        <Reveal className="h-full">
          <Link
            href="/archive"
            className="aj-card grid h-full grid-cols-1 gap-7 rounded-[28px] bg-surface p-7 outline-none focus-visible:ring-2 focus-visible:ring-brand sm:p-10 md:grid-cols-2"
          >
            <span className="flex flex-col">
              <span className="font-display text-[28px] font-extrabold leading-[1.1] tracking-[-0.03em] text-ink sm:text-[34px]">{t.archiveTitle}</span>
              <span className="mt-4 text-base leading-relaxed text-ink-2">{t.archiveText}</span>
              <span className="mt-6 inline-flex items-center gap-2 font-bold text-brand-ink md:mt-auto">
                {t.archiveCta}
                <Icon name="arrow-right" size={18} />
              </span>
            </span>
            <span aria-hidden className="self-center rounded-[22px] bg-brand-soft p-5 text-sm text-ink">
              <span className="block text-[13px] font-semibold text-brand-ink">{t.task}</span>
              <span className="mt-2 block text-[15px] font-semibold leading-relaxed">{t.taskText}</span>
              <span className="mt-4 block rounded-[14px] bg-surface px-3.5 py-3 text-ink-2">{t.hint}</span>
            </span>
          </Link>
        </Reveal>
        <Reveal index={2} className="h-full">
          <Link
            href="/publish"
            className="aj-card relative isolate flex h-full min-h-[380px] flex-col justify-end overflow-hidden rounded-[28px] p-7 text-white outline-none focus-visible:ring-2 focus-visible:ring-brand sm:p-9"
          >
            <CityArt shot="d61" className="absolute inset-0 -z-20" imgClassName="aj-zoom" />
            <span aria-hidden className="absolute inset-0 -z-10 bg-[linear-gradient(180deg,rgb(3_38_52/.05)_15%,rgb(3_38_52/.9)_72%)]" />
            <span className="font-display text-[26px] font-extrabold leading-[1.15] tracking-[-0.03em]">{t.suggestTitle}</span>
            <span className="mt-3 text-[15px] leading-relaxed text-white/85">{t.suggestText}</span>
            <span className="mt-6 inline-flex h-12 items-center gap-2 self-start rounded-[var(--radius-control)] bg-gold px-6 font-bold text-[#3a2500]">{t.suggest}</span>
          </Link>
        </Reveal>
      </section>

      <Footer t={t} />
    </div>
  );
}

function Footer({ t }: { t: Copy }) {
  return (
    <footer className="relative isolate overflow-hidden text-white" style={{ ['--ink' as string]: '#ffffff' }}>
      <CityArt shot="wide" sizes="200vw" className="absolute inset-0 -z-20" imgClassName="object-bottom" />
      <span aria-hidden className="absolute inset-0 -z-10 bg-[linear-gradient(180deg,rgb(3_38_52/.55),rgb(3_38_52/.93)_45%)]" />
      <div className="mx-auto max-w-[1360px] px-4 pb-10 pt-44 sm:px-6">
        <div className="grid grid-cols-2 gap-10 md:grid-cols-[1.4fr_1fr_1fr_1fr]">
          <div className="col-span-2 md:col-span-1">
            <Logo size={28} className="text-white" />
            <p className="mt-4 max-w-[32ch] leading-relaxed text-white/75">{t.footAbout}</p>
          </div>
          {t.footCols.map((col) => (
            <div key={col.title} className="flex flex-col">
              <b className="mb-1.5 text-white">{col.title}</b>
              {col.links.map((link) => (
                <Link key={link.href} href={link.href} className="group inline-flex min-h-10 items-center self-start text-white/85 outline-none hover:text-white focus-visible:ring-2 focus-visible:ring-white pointer-coarse:min-h-11">
                  <span className="t-ul">{link.label}</span>
                </Link>
              ))}
            </div>
          ))}
        </div>
        <div className="mt-12 flex flex-wrap justify-between gap-3 border-t border-white/20 pt-5 text-sm text-white/75">
          <span>
            © {new Date().getFullYear()} {SITE_NAME}
          </span>
          <span>{t.langs}</span>
        </div>
      </div>
    </footer>
  );
}
