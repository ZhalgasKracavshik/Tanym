import type { Metadata } from 'next';
import { SITE_NAME } from '@/lib/site';
import { localeAlternates } from '@/lib/locale';

export async function generateMetadata({ params }: LayoutProps<'/[lang]/events'>): Promise<Metadata> {
  const { lang } = await params;
  return {
  title: `Афиша олимпиад, конкурсов и курсов для школьников — ${SITE_NAME}`,
  description:
    'Олимпиады, конкурсы, хакатоны и курсы для школьников Казахстана с датой окончания регистрации. Фильтр по классу, напоминания о дедлайнах.',
  alternates: localeAlternates('/events', lang),
  };
}

export default function EventsLayout({ children }: LayoutProps<'/[lang]/events'>) {
  return children;
}
