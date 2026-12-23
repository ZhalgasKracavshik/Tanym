import type { Metadata } from 'next';
import { SchoolHub } from '@/components/school/SchoolSettings';
import { SITE_NAME } from '@/lib/site';

export const metadata: Metadata = { title: `Школа — ${SITE_NAME}`, robots: { index: false } };

/** Школа: визитка, QR, ссылки-приглашения, классы, рекомендации и учителя. */
export default function SchoolPage() {
  return (
    <div className="mx-auto max-w-[1360px] px-4 py-5 sm:px-6 lg:py-8">
      <SchoolHub />
    </div>
  );
}
