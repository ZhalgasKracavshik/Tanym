'use client';

/** Новое событие афиши: предложить (на проверку) или сразу опубликовать. */

import { CreatePageShell } from '@/components/CreatePageShell';
import { EventForm } from '@/components/EventForm';
import { useStore } from '@/components/StoreProvider';
import { toast } from '@/components/ui/Toast';
import type { Dict } from '@/lib/i18n';
import { startNav } from '@/lib/navPending';
import { useRouter } from '@/lib/navigation';
import { isStaff } from '@/lib/roles';

const TEXT: Dict<{ back: string; title: string; description: string; published: string; open: string; sent: string }> = {
  ru: {
    back: 'Афиша',
    title: 'Новое событие',
    description: 'Олимпиада, конкурс или курс, которого ещё нет в афише.',
    published: 'Событие в афише',
    open: 'Открыть',
    sent: 'Отправлено на проверку',
  },
  kk: {
    back: 'Афиша',
    title: 'Жаңа іс-шара',
    description: 'Афишада әлі жоқ олимпиада, байқау немесе курс.',
    published: 'Іс-шара афишада',
    open: 'Ашу',
    sent: 'Тексеруге жіберілді',
  },
  en: {
    back: 'Events',
    title: 'New event',
    description: 'An olympiad, contest or course that is not listed yet.',
    published: 'The event is live',
    open: 'Open',
    sent: 'Sent for review',
  },
};

export default function NewEventPage() {
  const { state } = useStore();
  const router = useRouter();
  const t = TEXT[state.language];

  const go = (to: string) => {
    startNav(to);
    router.push(to);
  };

  return (
    <CreatePageShell backHref="/events" backLabel={t.back} title={t.title} description={t.description} requireRole={['admin', 'moderator', 'teacher', 'student']} wide>
      {(profile) => (
        <EventForm
          profile={profile}
          /*
            Модератора возвращаем к афише: событие уже там. Остальных на
            страницу их события: заявок на проверке в афише нет, и только
            там видно, что она дошла.
          */
          onDone={(eventId) => {
            const page = `/events/${eventId}`;
            if (isStaff(profile.role)) {
              toast(t.published, { action: { label: t.open, onClick: () => go(page) } });
              go('/events');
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
