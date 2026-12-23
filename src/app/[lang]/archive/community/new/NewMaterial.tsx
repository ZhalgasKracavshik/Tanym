'use client';

/** Новый материал архива: от учителя (на проверку) или от модератора (сразу). */

import { MaterialForm } from '@/components/archive/MaterialForm';
import { CreatePageShell } from '@/components/CreatePageShell';
import { useStore } from '@/components/StoreProvider';
import { toast } from '@/components/ui/Toast';
import type { Dict } from '@/lib/i18n';
import { startNav } from '@/lib/navPending';
import { useRouter } from '@/lib/navigation';
import { pluralRu } from '@/lib/plural';
import { isStaff } from '@/lib/roles';
import type { Extraction } from '@/lib/taskExtraction';

const TEXT: Dict<{ back: string; title: string; description: string; denied: string; published: string; sent: string; found: (n: number) => string; empty: string; failed: string }> = {
  ru: {
    back: 'Архив',
    title: 'Новый материал',
    description: 'Сборник, вариант экзамена или задания для подготовки.',
    denied: 'Материалы добавляют учителя и модераторы. Читать и решать их могут все.',
    published: 'Материал опубликован',
    sent: 'Отправлено на проверку',
    found: (n) => `Из файла ${pluralRu(n, 'выписано', 'выписаны', 'выписано')} ${n} ${pluralRu(n, 'задание', 'задания', 'заданий')}`,
    empty: 'Заданий с коротким ответом в файле не нашлось. Ученики смогут его открыть и скачать.',
    failed: 'Выписать задания из файла не получилось. Сам файл открывается и скачивается.',
  },
  kk: {
    back: 'Мұрағат',
    title: 'Жаңа материал',
    description: 'Дайындыққа арналған жинақ, емтихан нұсқасы немесе тапсырмалар.',
    denied: 'Материалды мұғалімдер мен модераторлар қосады. Оқып, шығару бәріне ашық.',
    published: 'Материал жарияланды',
    sent: 'Тексеруге жіберілді',
    found: (n) => `Файлдан ${n} тапсырма жазып алынды`,
    empty: 'Файлдан қысқа жауапты тапсырма табылмады. Оқушылар оны ашып, жүктеп ала алады.',
    failed: 'Файлдан тапсырмаларды жазып алу мүмкін болмады. Файлдың өзі ашылады және жүктеледі.',
  },
  en: {
    back: 'Archive',
    title: 'New material',
    description: 'A booklet, an exam paper or tasks to prepare with.',
    denied: 'Teachers and moderators add materials. Everyone can read and solve them.',
    published: 'The material is live',
    sent: 'Sent for review',
    found: (n) => `${n} ${n === 1 ? 'task' : 'tasks'} picked out of the file`,
    empty: 'There were no tasks with a short answer in the file. Students can still open and download it.',
    failed: 'The tasks could not be picked out of the file. The file itself opens and downloads.',
  },
};

export function NewMaterial({ canExtract }: { canExtract: boolean }) {
  const { state } = useStore();
  const router = useRouter();
  const t = TEXT[state.language];

  function announce({ status, count }: Extraction) {
    if (status === 'done' && count > 0) toast(t.found(count));
    else if (status === 'empty' || status === 'done') toast.info(t.empty, { duration: 8000 });
    else toast.info(t.failed, { duration: 8000 });
  }

  return (
    <CreatePageShell backHref="/archive" backLabel={t.back} title={t.title} description={t.description} denied={t.denied} requireRole={['teacher', 'moderator', 'admin']} wide>
      {(profile) => (
        <MaterialForm
          profile={profile}
          canExtract={canExtract}
          // На страницу материала ведём всех: там видно, что он дошёл и как из файла выписываются задания.
          onDone={(materialId, extraction) => {
            const page = `/archive/community/${materialId}`;
            toast(isStaff(profile.role) ? t.published : t.sent);
            startNav(page);
            router.push(page);
            void extraction?.then(announce);
          }}
        />
      )}
    </CreatePageShell>
  );
}
