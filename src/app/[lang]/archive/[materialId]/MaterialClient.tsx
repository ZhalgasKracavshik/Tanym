'use client';

/** Готовый материал сайта: содержимое лежит в src/data/archive.ts. */

import { MATERIAL_PAGE, MATERIAL_TEXT, MaterialView } from '@/components/archive/MaterialView';
import { DetailBar } from '@/components/DetailParts';
import { useStore } from '@/components/StoreProvider';
import { BackLink, ButtonLink, EmptyState } from '@/components/ui';
import { getMaterial } from '@/data/archive';
import type { Dict } from '@/lib/i18n';

const TEXT: Dict<{ title: string; text: string; back: string }> = {
  ru: { title: 'Материал не найден', text: 'Возможно, его убрали. Всё, что есть сейчас, лежит в архиве.', back: 'Открыть архив' },
  kk: { title: 'Материал табылмады', text: 'Ол алынып тасталған болуы мүмкін. Қазір бар материалдың бәрі мұрағатта.', back: 'Мұрағатты ашу' },
  en: { title: 'Material not found', text: 'It may have been taken down. Everything current is in the archive.', back: 'Open the archive' },
};

export function MaterialMissing() {
  const { state } = useStore();
  const t = TEXT[state.language];
  return (
    <div className={MATERIAL_PAGE}>
      <DetailBar back={<BackLink href="/archive">{MATERIAL_TEXT[state.language].back}</BackLink>} />
      <EmptyState as="h1" icon="folder" title={t.title} description={t.text} action={<ButtonLink href="/archive">{t.back}</ButtonLink>} />
    </div>
  );
}

export function MaterialClient({ materialId }: { materialId: string }) {
  const material = getMaterial(materialId);
  if (!material || material.tasks.length === 0) return <MaterialMissing />;
  return (
    <MaterialView
      material={{
        id: material.id,
        title: material.title,
        category: material.category,
        year: material.year,
        subject: material.subjectId ?? '',
        grades: material.grades,
        difficulty: material.difficulty,
        source: material.source,
        description: material.description,
        tasks: material.tasks.map((task) => ({ ...task, key: task.id })),
      }}
    />
  );
}
