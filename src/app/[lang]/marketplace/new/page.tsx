'use client';

/** Новое объявление: своё (на проверку) или от имени школы (сразу). */

import { CreatePageShell } from '@/components/CreatePageShell';
import { ListingForm } from '@/components/ListingForm';
import { useStore } from '@/components/StoreProvider';
import { toast } from '@/components/ui/Toast';
import type { Dict } from '@/lib/i18n';
import { startNav } from '@/lib/navPending';
import { useRouter } from '@/lib/navigation';
import { isStaff } from '@/lib/roles';

const TEXT: Dict<{ back: string; title: string; description: string; published: string; open: string; sent: string }> = {
  ru: {
    back: 'Возможности',
    title: 'Новое объявление',
    description: 'Курс, кружок, помощь с предметом или волонтёрство.',
    published: 'Объявление опубликовано',
    open: 'Открыть',
    sent: 'Отправлено на проверку',
  },
  kk: {
    back: 'Мүмкіндіктер',
    title: 'Жаңа хабарландыру',
    description: 'Курс, үйірме, пәннен көмек немесе еріктілік.',
    published: 'Хабарландыру жарияланды',
    open: 'Ашу',
    sent: 'Тексеруге жіберілді',
  },
  en: {
    back: 'Opportunities',
    title: 'New offer',
    description: 'A course, a club, help with a subject or volunteering.',
    published: 'The offer is live',
    open: 'Open',
    sent: 'Sent for review',
  },
};

export default function NewListingPage() {
  const { state } = useStore();
  const router = useRouter();
  const t = TEXT[state.language];

  const go = (to: string) => {
    startNav(to);
    router.push(to);
  };

  return (
    <CreatePageShell backHref="/marketplace" backLabel={t.back} title={t.title} description={t.description} requireRole={['student', 'teacher', 'center', 'moderator', 'admin']} wide>
      {(profile) => (
        <ListingForm
          profile={profile}
          // Как в афише: модератора — к списку, остальных — на своё объявление, там видно, что оно дошло.
          onDone={(listingId) => {
            const page = `/marketplace/${listingId}`;
            if (isStaff(profile.role)) {
              toast(t.published, { action: { label: t.open, onClick: () => go(page) } });
              go('/marketplace');
            } else {
              toast(t.sent);
              go(page);
            }
          }}
        />
      )}
    </CreatePageShell>
  );
}
