'use client';

/**
 * Публикация материала архива учителем или администратором.
 */

import { startNav } from '@/lib/navPending';
import { useRouter } from '@/lib/navigation';
import { isStaff } from '@/lib/roles';
import { useStore } from '@/components/StoreProvider';
import { CreatePageShell } from '@/components/CreatePageShell';
import { ArchiveMaterialPublishForm } from '@/components/ArchiveMaterialPublishForm';

export default function NewArchiveMaterialPage() {
  const { state } = useStore();
  const router = useRouter();

  return (
    <CreatePageShell
      backHref="/archive"
      backLabel="В архив"
      kicker="Материалы"
      title="Новый материал"
      description="Материал для подготовки. От учителя он попадает к модератору и появляется в архиве после проверки."
      requireRole={['teacher', 'moderator', 'admin']}
    >
      {(profile) => (
        <ArchiveMaterialPublishForm
          language={state.language}
          userId={profile.id}
          needsReview={!isStaff(profile.role)}
          /*
            После публикации возвращаем к списку, а не оставляем на пустой
            форме: результат находится там, и человеку нужно увидеть, что
            запись появилась, а не гадать, отправилось ли.
          */
          onPublished={() => {
            // Учитель остаётся на форме с сообщением «отправлено на проверку».
            if (isStaff(profile.role)) { startNav('/archive'); router.push('/archive'); }
          }}
        />
      )}
    </CreatePageShell>
  );
}
