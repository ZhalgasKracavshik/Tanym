import { SchoolHub } from '@/components/school/SchoolHub';
import { sectionMetadata } from '@/lib/pageTitles';

export const generateMetadata = sectionMetadata('school');

export default function SchoolPage() {
  return (
    <div className="mx-auto max-w-[1360px] px-4 py-5 sm:px-6 lg:py-8">
      <SchoolHub />
    </div>
  );
}
