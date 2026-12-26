'use client';

/**
 * Плакат A4 с QR-кодом ссылки для учеников: /school/poster.
 *
 * На листе два языка одним размером, казахский первым: так закон о языках
 * просит оформлять объявления. Размеры внутри листа считаются от его ширины
 * (cqw), поэтому на экране и на бумаге он одинаковый. При печати остаётся
 * только сам лист, ровно одна страница.
 *
 * Перевыпустили ссылку — старый плакат перестаёт работать, нужно
 * распечатать новый.
 */

import { useState } from 'react';
import { Icon } from '@/components/Icon';
import { LoadFailed } from '@/components/LoadFailed';
import { LogoMark } from '@/components/Logo';
import { BackLink, Button, ButtonLink, EmptyState, Skeleton } from '@/components/ui';
import { QrCode } from '@/components/ui/QrCode';
import { Segmented } from '@/components/ui/Segmented';
import { useLang, type Dict } from '@/lib/i18n';
import { formatSchoolCode, schoolInviteUrl } from '@/lib/schools';
import { SITE_NAME, SITE_URL } from '@/lib/site';
import { useMySchool, type MySchool } from '@/lib/supabase/schools';

const TEXT: Dict<{
  back: string;
  title: string;
  text: string;
  look: string;
  city: string;
  plain: string;
  print: string;
  qr: string;
  locked: string;
  lockedText: string;
}> = {
  ru: {
    back: 'Школа',
    title: 'Плакат для школы',
    text: 'Повесьте у расписания или в кабинете. Ученик наведёт камеру, войдёт и сам выберет класс.',
    look: 'Вид плаката',
    city: 'С картинкой',
    plain: 'Без картинки',
    print: 'Печать или PDF',
    qr: 'QR-код со ссылкой для учеников',
    locked: 'Плакат появится вместе со школой',
    lockedText: 'Подключите школу или дождитесь, пока владелец подтвердит вас. После этого здесь будет лист с QR-кодом для учеников.',
  },
  kk: {
    back: 'Мектеп',
    title: 'Мектепке арналған плакат',
    text: 'Сабақ кестесінің қасына не кабинетке іліңіз. Оқушы камераны бағыттап, кіреді де, сыныбын өзі таңдайды.',
    look: 'Плакат түрі',
    city: 'Суретпен',
    plain: 'Суретсіз',
    print: 'Басып шығару не PDF',
    qr: 'Оқушыларға арналған сілтемесі бар QR-код',
    locked: 'Плакат мектеппен бірге шығады',
    lockedText: 'Мектепті қосыңыз немесе иесі сізді растағанша күтіңіз. Содан кейін мұнда оқушыларға арналған QR-коды бар парақ болады.',
  },
  en: {
    back: 'School',
    title: 'School poster',
    text: 'Put it up by the timetable or in a classroom. A student points the camera, logs in and picks their class.',
    look: 'Poster style',
    city: 'With the picture',
    plain: 'No picture',
    print: 'Print or PDF',
    qr: 'QR code with the student link',
    locked: 'The poster comes with a school',
    lockedText: 'Connect a school or wait for the owner to confirm you. After that you get a sheet with a QR code for students here.',
  },
};

/** Шаги на листе: казахский и русский вровень. */
const STEPS: [kk: string, ru: string][] = [
  ['Камераны бағытта', 'Наведи камеру'],
  ['Сыныбыңды таңда', 'Выбери свой класс'],
  ['Іс-шараны сақта', 'Сохрани событие'],
];

/** На бумагу идёт только лист: ни меню, ни отступов, ни пустых страниц вокруг. */
const PRINT_CSS = `
@page { size: A4 portrait; margin: 0; }
@media print {
  html, body { margin: 0 !important; padding: 0 !important; background: #fff !important; }
  body :not(:has(#school-poster)):not(#school-poster):not(#school-poster *) { display: none !important; }
  body :has(#school-poster) { display: block !important; position: static !important; margin: 0 !important; padding: 0 !important; width: auto !important; max-width: none !important; min-height: 0 !important; height: auto !important; overflow: visible !important; transform: none !important; }
  #school-poster { position: static !important; width: 210mm !important; max-width: none !important; height: 296.5mm !important; aspect-ratio: auto !important; margin: 0 !important; border-radius: 0 !important; box-shadow: none !important; break-inside: avoid; }
}
`;

export default function SchoolPosterPage() {
  const t = TEXT[useLang()];
  const { school, failed, reload } = useMySchool();

  if (failed) {
    return (
      <Shell>
        <LoadFailed as="h1" onRetry={() => void reload()} />
      </Shell>
    );
  }
  if (school === undefined) {
    return (
      <Shell>
        <Skeleton className="h-12 w-2/3" />
        <Skeleton className="mt-6 aspect-[210/297] w-full max-w-[640px] rounded-[28px]" />
      </Shell>
    );
  }
  if (!school?.studentCode) {
    return (
      <Shell>
        <EmptyState
          as="h1"
          icon="qr"
          title={t.locked}
          description={t.lockedText}
          action={
            <ButtonLink href="/school" size="lg">
              {t.back}
            </ButtonLink>
          }
        />
      </Shell>
    );
  }
  return <Poster school={school} code={school.studentCode} />;
}

function Shell({ children }: { children: React.ReactNode }) {
  const t = TEXT[useLang()];
  return (
    <div className="mx-auto max-w-[1080px] px-4 py-3 sm:px-6 lg:py-6">
      <BackLink href="/school" className="mb-3">
        {t.back}
      </BackLink>
      {children}
    </div>
  );
}

function Poster({ school, code }: { school: MySchool; code: string }) {
  const t = TEXT[useLang()];
  const [look, setLook] = useState<'city' | 'plain'>('city');

  return (
    <Shell>
      <style>{PRINT_CSS}</style>
      <div className="grid grid-cols-1 items-start gap-6 lg:grid-cols-[minmax(0,1fr)_340px] lg:gap-10">
        <div className="lg:sticky lg:top-[92px] lg:order-2">
          <h1 className="text-balance text-[34px] leading-[1.04] text-ink sm:text-[44px]">{t.title}</h1>
          <p className="mt-2.5 text-pretty text-[15px] leading-snug text-ink-2">{t.text}</p>
          <Segmented
            fill
            label={t.look}
            value={look}
            onChange={setLook}
            options={[
              { value: 'city' as const, label: t.city },
              { value: 'plain' as const, label: t.plain },
            ]}
            className="mt-5 !bg-surface"
          />
          <Button size="lg" className="mt-3 w-full" onClick={() => window.print()}>
            <Icon name="download" size={20} />
            {t.print}
          </Button>
        </div>
        <PosterSheet school={school.name} code={code} picture={look === 'city'} qr={t.qr} />
      </div>
    </Shell>
  );
}

function PosterSheet({ school, code, picture, qr }: { school: string; code: string; picture: boolean; qr: string }) {
  const url = schoolInviteUrl(SITE_URL, code);
  const headline = 'text-balance text-[4.9cqw] font-extrabold leading-[1.1] tracking-[-0.025em]';
  const address = url.replace(/^https?:\/\//, '');
  return (
    <div
      id="school-poster"
      className="@container aspect-[210/297] w-full max-w-[640px] overflow-hidden rounded-[20px] bg-white text-[#0b2733] shadow-[var(--shadow-1)] [-webkit-print-color-adjust:exact] [print-color-adjust:exact]"
    >
      <div className="flex h-full flex-col">
        <header className={`relative isolate flex flex-col justify-between px-[6.5cqw] ${picture ? 'h-[40cqw] pb-[5cqw] pt-[5.5cqw] text-white' : 'pb-[4cqw] pt-[7cqw]'}`}>
          {picture && (
            <>
              {/* eslint-disable-next-line @next/next/no-img-element -- кадр для печати, всегда дневной */}
              <img src="/city/wide-day.webp" alt="" className="absolute inset-0 -z-20 h-full w-full object-cover object-[60%_50%]" />
              <span className="absolute inset-0 -z-10 bg-[linear-gradient(90deg,rgb(3_38_52/.86),rgb(3_38_52/.5)_55%,rgb(3_38_52/.12))]" />
            </>
          )}
          <span className={`flex items-center gap-[1.6cqw] text-[3.6cqw] font-extrabold tracking-[-0.02em] ${picture ? '[--ink:#fff]' : '[--ink:#0b2733]'}`}>
            <LogoMark size={64} className="h-[5cqw] w-[5cqw]" />
            {SITE_NAME}
          </span>
          <p className={`text-balance text-[6.4cqw] font-extrabold leading-[1.05] tracking-[-0.03em] [overflow-wrap:anywhere] ${picture ? 'max-w-[62cqw]' : 'mt-[5cqw]'}`}>{school}</p>
        </header>

        <div className={`grid grid-cols-2 gap-[5cqw] px-[6.5cqw] ${picture ? 'pt-[6.5cqw]' : 'pt-[2cqw]'}`}>
          <p lang="kk" className={headline}>
            Олимпиадалар мен байқаулар мерзімімен бір жерде
          </p>
          <p lang="ru" className={headline}>
            Олимпиады и&nbsp;конкурсы со&nbsp;сроками в&nbsp;одном месте
          </p>
        </div>

        <div className="flex flex-1 items-center gap-[5.5cqw] px-[6.5cqw]">
          <QrCode value={url} label={qr} className="w-[43cqw] shrink-0 !rounded-none !p-0" />
          <ol className="min-w-0 flex-1 space-y-[5cqw]">
            {STEPS.map(([kk, ru], index) => (
              <li key={ru} className="flex items-center gap-[2.4cqw]">
                <span className="grid h-[7.6cqw] w-[7.6cqw] shrink-0 place-items-center rounded-[2.4cqw] bg-[#ffb21c] text-[4.2cqw] font-extrabold leading-none text-[#3a2500]">{index + 1}</span>
                <span className="min-w-0 text-[2.95cqw] font-bold leading-[1.3]">
                  <span lang="kk" className="block">
                    {kk}
                  </span>
                  <span lang="ru" className="block font-medium text-[#3d5560]">
                    {ru}
                  </span>
                </span>
              </li>
            ))}
          </ol>
        </div>

        <footer className="mx-[6.5cqw] mb-[6.5cqw] flex items-end justify-between gap-[3cqw] rounded-[3.4cqw] bg-[#eaf3f5] px-[4cqw] py-[3.2cqw]">
          <span className="min-w-0 text-[2.5cqw] font-medium leading-snug text-[#3d5560]">
            <span lang="kk" className="block">
              Камера болмаса, сілтемені ашыңыз
            </span>
            <span lang="ru" className="block">
              Нет камеры? Откройте ссылку
            </span>
            {/* Адрес перенабирают вручную: он всегда в одну строку, сколько бы знаков в нём ни было. */}
            <span className="mt-[1cqw] block whitespace-nowrap font-bold leading-none text-[#0b2733]" style={{ fontSize: `${Math.min(2.9, 86 / address.length)}cqw` }}>
              {address}
            </span>
          </span>
          <span className="shrink-0 text-right">
            <span className="block text-[2.5cqw] font-medium leading-snug text-[#3d5560]">Код</span>
            <span className="mt-[1cqw] block whitespace-nowrap text-[4.5cqw] font-extrabold leading-[0.8] tracking-[0.05em]">{formatSchoolCode(code)}</span>
          </span>
        </footer>
      </div>
    </div>
  );
}
