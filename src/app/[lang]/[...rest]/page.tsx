import { notFound } from 'next/navigation';
import { sectionMetadata } from '@/lib/pageTitles';

export const generateMetadata = sectionMetadata('notFound');

/** Любой неизвестный адрес внутри языка — обычная страница 404 этого языка. */
export default function CatchAll() {
  notFound();
}
