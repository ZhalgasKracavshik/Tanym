'use client';

import { ErrorScreen } from '@/components/ErrorScreen';
import { homeHref } from '@/components/nav';
import { ButtonLink } from '@/components/ui';
import { useLang, type Dict } from '@/lib/i18n';
import { useSchoolAuth } from '@/lib/supabase/useSchoolAuth';

const TEXT: Dict<{ title: string; text: string; events: string; home: string }> = {
  ru: {
    title: 'Здесь ничего нет',
    text: 'Ссылка устарела, или в адресе опечатка. Олимпиады, конкурсы и курсы собраны в афише.',
    events: 'Открыть афишу',
    home: 'На главную',
  },
  kk: {
    title: 'Мұнда ештеңе жоқ',
    text: 'Сілтеме ескірген немесе мекенжайда қате бар. Олимпиадалар, байқаулар мен курстар афишада жиналған.',
    events: 'Афишаны ашу',
    home: 'Басты бетке',
  },
  en: {
    title: 'Nothing here',
    text: 'The link is out of date or the address has a typo. Olympiads, contests and courses are all in Events.',
    events: 'Open events',
    home: 'Home',
  },
};

export default function NotFound() {
  const t = TEXT[useLang()];
  const { profile } = useSchoolAuth();
  return (
    <ErrorScreen
      icon="compass"
      title={t.title}
      text={t.text}
      actions={
        <>
          <ButtonLink href="/events" size="lg">
            {t.events}
          </ButtonLink>
          <ButtonLink href={profile ? homeHref(profile.role) : '/'} size="lg" variant="secondary" className="!bg-surface hover:!bg-line">
            {t.home}
          </ButtonLink>
        </>
      }
    />
  );
}
