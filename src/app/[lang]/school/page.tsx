import type { Metadata } from 'next';
import { SchoolHub } from '@/components/school/SchoolHub';
import { SITE_NAME } from '@/lib/site';

const TITLE = { ru: 'Школа', kz: 'Мектеп', en: 'School' } as const;

export async function generateMetadata({ params }: { params: Promise<{ lang: string }> }): Promise<Metadata> {
  const { lang } = await params;
  return { title: `${TITLE[lang as keyof typeof TITLE] ?? TITLE.ru} | ${SITE_NAME}`, robots: { index: false } };
}

export default function SchoolPage() {
  return (
    <div className="mx-auto max-w-[1360px] px-4 py-5 sm:px-6 lg:py-8">
      <SchoolHub />
    </div>
  );
}
