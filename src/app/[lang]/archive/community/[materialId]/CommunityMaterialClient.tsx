'use client';

/**
 * Материал учителя из базы.
 *
 * Сам разбор тот же, что у готовых материалов (MaterialView). Здесь то,
 * чего у них нет: загрузка, файл, проверка модератором и материал, в
 * котором есть только PDF.
 */

import { useCallback, useEffect, useRef, useState } from 'react';
import { MATERIAL_PAGE, MATERIAL_TEXT, MaterialHeader, MaterialView, type ViewMaterial } from '@/components/archive/MaterialView';
import { DetailBar, LongText, StatusNote } from '@/components/DetailParts';
import { Icon } from '@/components/Icon';
import { OwnerActions } from '@/components/OwnerActions';
import { queueChanged } from '@/components/nav';
import { useStore } from '@/components/StoreProvider';
import { BackLink, Button, ButtonLink, EmptyState, Skeleton } from '@/components/ui';
import { ActionBar } from '@/components/ui/ActionBar';
import { confirmAction } from '@/components/ui/Confirm';
import { toast } from '@/components/ui/Toast';
import type { ArchiveCategory, ArchiveTaskKind } from '@/lib/archive';
import type { Dict } from '@/lib/i18n';
import { startNav } from '@/lib/navPending';
import { useRouter } from '@/lib/navigation';
import { isStaff } from '@/lib/roles';
import { communityTaskKey, knownMaterial } from '@/lib/supabase/archive';
import { createClient } from '@/lib/supabase/client';
import { useSchoolAuth } from '@/lib/supabase/useSchoolAuth';
import { useExtracting } from '@/lib/taskExtraction';
import type { Difficulty } from '@/lib/types';
import { MaterialMissing } from '../../[materialId]/MaterialClient';

const TEXT: Dict<{
  file: string;
  fileShort: string;
  onlyFile: string;
  onlyFileText: string;
  reading: string;
  readingText: string;
  refresh: string;
  fromTeacher: (name: string) => string;
  failTitle: string;
  failText: string;
  retry: string;
  pending: string;
  pendingStaff: string;
  rejected: string;
  approve: string;
  approved: string;
  reject: string;
  rejectTitle: string;
  rejectText: string;
  rejectedDone: string;
  reviewFailed: string;
}> = {
  ru: {
    file: 'Открыть файл',
    fileShort: 'Файл',
    onlyFile: 'Этот материал — файл',
    onlyFileText: 'Его можно открыть, скачать и решать в тетради. Заданий для разбора с наставником здесь нет.',
    reading: 'Задания ещё выписываются',
    readingText: 'Обычно это занимает около минуты. Файл уже можно открыть.',
    refresh: 'Проверить ещё раз',
    fromTeacher: (name) => (name ? `От учителя: ${name}` : 'От учителя'),
    failTitle: 'Материал не загрузился',
    failText: 'Похоже, пропала связь. Проверь интернет и попробуй ещё раз.',
    retry: 'Загрузить снова',
    pending: 'На проверке. Материал увидят все, когда его одобрит модератор.',
    pendingStaff: 'Ждёт проверки. Пока его видят только автор и модераторы.',
    rejected: 'Модератор не опубликовал этот материал. Его видишь только ты.',
    approve: 'Опубликовать',
    approved: 'Материал опубликован',
    reject: 'Отклонить',
    rejectTitle: 'Отклонить материал?',
    rejectText: 'Он не появится в архиве. Автор увидит, что материал не опубликован.',
    rejectedDone: 'Материал отклонён',
    reviewFailed: 'Решение не сохранилось. Проверьте, что вошли с кодом из приложения, и попробуйте ещё раз.',
  },
  kk: {
    file: 'Файлды ашу',
    fileShort: 'Файл',
    onlyFile: 'Бұл материал — файл',
    onlyFileText: 'Оны ашып, жүктеп алып, дәптерде шығаруға болады. Тәлімгермен талдайтын тапсырма мұнда жоқ.',
    reading: 'Тапсырмалар әлі жазылып жатыр',
    readingText: 'Әдетте бұл бір минуттай уақыт алады. Файлды қазір-ақ ашуға болады.',
    refresh: 'Қайта тексеру',
    fromTeacher: (name) => (name ? `Мұғалімнен: ${name}` : 'Мұғалімнен'),
    failTitle: 'Материал жүктелмеді',
    failText: 'Байланыс үзілген сияқты. Интернетті тексеріп, қайталап көр.',
    retry: 'Қайта жүктеу',
    pending: 'Тексеруде. Модератор мақұлдағанда материалды бәрі көреді.',
    pendingStaff: 'Тексеруді күтіп тұр. Әзірге оны автор мен модераторлар ғана көреді.',
    rejected: 'Модератор бұл материалды жарияламады. Оны тек сен көресің.',
    approve: 'Жариялау',
    approved: 'Материал жарияланды',
    reject: 'Қабылдамау',
    rejectTitle: 'Материалды қабылдамау керек пе?',
    rejectText: 'Ол мұрағатта шықпайды. Автор материалдың жарияланбағанын көреді.',
    rejectedDone: 'Материал қабылданбады',
    reviewFailed: 'Шешім сақталмады. Қосымшадағы кодпен кіргеніңізді тексеріп, қайталап көріңіз.',
  },
  en: {
    file: 'Open the file',
    fileShort: 'File',
    onlyFile: 'This material is a file',
    onlyFileText: 'Open it, download it and solve it on paper. It has no tasks to work through with the mentor.',
    reading: 'Tasks are still being picked out',
    readingText: 'It usually takes about a minute. You can open the file already.',
    refresh: 'Check again',
    fromTeacher: (name) => (name ? `From a teacher: ${name}` : 'From a teacher'),
    failTitle: 'The material did not load',
    failText: 'The connection seems to be down. Check your internet and try again.',
    retry: 'Load again',
    pending: 'Under review. Everyone will see the material once a moderator approves it.',
    pendingStaff: 'Waiting for review. For now only the author and moderators see it.',
    rejected: 'A moderator did not publish this material. Only you can see it.',
    approve: 'Publish',
    approved: 'The material is live',
    reject: 'Reject',
    rejectTitle: 'Reject this material?',
    rejectText: 'It will not appear in the archive. The author will see that it was not published.',
    rejectedDone: 'The material was rejected',
    reviewFailed: 'The decision was not saved. Check that you signed in with the app code and try again.',
  },
};

interface Row {
  id: string;
  teacher_id: string;
  status: 'pending' | 'approved' | 'rejected';
  title: string;
  category: ArchiveCategory | null;
  subject: string | null;
  source: string | null;
  description: string | null;
  difficulty: number | null;
  year: number | null;
  grades: number[] | null;
  tasks: { id: string; kind?: ArchiveTaskKind; options?: string[]; prompt: string; unit?: string; opening?: string; explanation: string }[] | null;
  file_path: string | null;
  extraction_status: string | null;
}

export function CommunityMaterialClient({ materialId }: { materialId: string }) {
  const { state } = useStore();
  const lang = state.language;
  const t = TEXT[lang];
  const router = useRouter();
  const { profile } = useSchoolAuth();

  // undefined: ещё грузим, null: такой строки нет.
  const [row, setRow] = useState<Row | null | undefined>(undefined);
  const [failed, setFailed] = useState(false);
  const [teacher, setTeacher] = useState('');
  const [refreshKey, setRefreshKey] = useState(0);
  const [refreshing, setRefreshing] = useState(false);
  const [preview] = useState(() => knownMaterial(materialId));

  useEffect(() => {
    let cancelled = false;
    const supabase = createClient();
    async function load() {
      const { data, error } = await supabase
        .from('archive_materials')
        .select('id, teacher_id, status, title, category, subject, source, description, difficulty, year, grades, tasks, file_path, extraction_status')
        .eq('id', materialId)
        .maybeSingle();
      if (cancelled) return;
      if (error) console.error('archive material:', error.message);
      // Сбой сети или базы — не «материал не найден»: даём повторить.
      setFailed(Boolean(error));
      setRow((data as Row | null) ?? null);
      setRefreshing(false);
      if (!data) return;
      const { data: author } = await supabase.from('profiles').select('name').eq('id', (data as Row).teacher_id).maybeSingle();
      if (!cancelled) setTeacher((author as { name: string } | null)?.name ?? '');
    }
    void load();
    return () => {
      cancelled = true;
    };
  }, [materialId, refreshKey]);

  const refresh = useCallback(() => {
    setRefreshing(true);
    setRefreshKey((key) => key + 1);
  }, []);

  // Разбор файла закончился: страница обновляется сама.
  const extracting = useExtracting(materialId);
  const wasExtracting = useRef(extracting);
  useEffect(() => {
    if (wasExtracting.current && !extracting) setRefreshKey((key) => key + 1);
    wasExtracting.current = extracting;
  }, [extracting]);

  // Разбор идёт на сервере, но начат не здесь: заглядываем сами, пока он не кончится (предел роута — минута).
  const pendingElsewhere = row?.extraction_status === 'pending' && !extracting;
  useEffect(() => {
    if (!pendingElsewhere || refreshKey > 12) return;
    const timer = window.setTimeout(() => setRefreshKey((key) => key + 1), 7000);
    return () => window.clearTimeout(timer);
  }, [pendingElsewhere, refreshKey, row]);

  const back = <BackLink href="/archive">{MATERIAL_TEXT[lang].back}</BackLink>;

  if (row === undefined) {
    return (
      <div className={MATERIAL_PAGE}>
        <DetailBar back={back} />
        {preview ? (
          <MaterialHeader material={{ ...preview, source: preview.teacher === null ? '' : t.fromTeacher(preview.teacher) }} />
        ) : (
          <div className="flex items-center gap-4 sm:gap-6">
            <Skeleton className="h-[112px] w-[84px] shrink-0 !rounded-xl sm:h-[150px] sm:w-[112px]" />
            <Skeleton className="h-16 min-w-0 flex-1" />
          </div>
        )}
        <div className="mt-8 grid gap-5 lg:grid-cols-2 lg:gap-10">
          <Skeleton className="h-52 !rounded-[28px]" />
          <Skeleton className="h-40 !rounded-[28px]" />
        </div>
      </div>
    );
  }

  if (row === null && failed) {
    return (
      <div className={MATERIAL_PAGE}>
        <DetailBar back={back} />
        <EmptyState
          icon="alert"
          title={t.failTitle}
          description={t.failText}
          action={
            <Button
              onClick={() => {
                setRow(undefined);
                refresh();
              }}
            >
              <Icon name="undo" size={18} />
              {t.retry}
            </Button>
          }
        />
      </div>
    );
  }
  if (row === null) return <MaterialMissing />;

  const fileUrl = row.file_path ? createClient().storage.from('archive-materials').getPublicUrl(row.file_path).data.publicUrl : null;
  const staff = isStaff(profile?.role);
  const material: ViewMaterial = {
    id: row.id,
    title: row.title,
    category: row.category ?? 'ent',
    year: row.year,
    subject: row.subject ?? '',
    grades: row.grades ?? [],
    difficulty: (row.difficulty ?? 3) as Difficulty,
    // Источником часто записано имя самого учителя: дважды его не повторяем.
    source: [t.fromTeacher(teacher), row.source?.trim()].filter((part) => part && part !== teacher).join('. '),
    description: row.description?.trim() ?? '',
    tasks: (Array.isArray(row.tasks) ? row.tasks : []).map((task) => ({
      key: communityTaskKey(row.id, task.id),
      kind: task.kind,
      options: task.options,
      prompt: task.prompt,
      unit: task.unit,
      opening: task.opening ?? '',
      explanation: task.explanation,
    })),
  };

  const notice =
    row.status === 'approved' ? null : (
      <>
        <StatusNote tone={row.status === 'pending' ? 'pending' : 'rejected'} title={row.status === 'rejected' ? t.rejected : staff ? t.pendingStaff : t.pending} />
        {staff && <Review id={row.id} canReject={row.status === 'pending'} t={t} onDecided={refresh} />}
      </>
    );

  const actions = (
    <>
      {fileUrl && material.tasks.length > 0 && (
        <ButtonLink href={fileUrl} external variant="secondary" size="sm">
          <Icon name="file" size={16} />
          {t.fileShort}
        </ButtonLink>
      )}
      <OwnerActions
        compact
        table="archive_materials"
        id={row.id}
        authorId={row.teacher_id}
        className="-mr-2"
        onRemoved={() => {
          startNav('/archive');
          router.push('/archive');
        }}
      />
    </>
  );

  if (material.tasks.length > 0) return <MaterialView material={material} actions={actions} notice={notice} />;
  if (!fileUrl) return <MaterialMissing />;

  // Материал без заданий — не «не найдено»: у него есть файл.
  const reading = extracting || row.extraction_status === 'pending';
  return (
    <article className={MATERIAL_PAGE}>
      <DetailBar back={back}>{actions}</DetailBar>
      {notice}
      <MaterialHeader material={material} />
      <div className="mt-6 flex flex-col gap-5 rounded-[28px] bg-surface p-5 sm:mt-8 sm:flex-row sm:items-center sm:gap-6 sm:p-7">
        <span className={`relative grid h-16 w-16 shrink-0 place-items-center overflow-hidden rounded-[22px] bg-brand-soft text-brand-ink ${reading ? 'aj-scan' : ''}`}>
          <Icon name="file" size={30} />
        </span>
        <div className="min-w-0 flex-1">
          <h2 className="text-[21px] font-extrabold leading-tight tracking-[-0.02em] text-ink">{reading ? t.reading : t.onlyFile}</h2>
          <p className="mt-1.5 max-w-[60ch] text-[16px] leading-relaxed text-ink-2">{reading ? t.readingText : t.onlyFileText}</p>
        </div>
        <div className="flex flex-wrap gap-2.5">
          {reading && !extracting && (
            <Button size="lg" variant="secondary" loading={refreshing} onClick={refresh}>
              {t.refresh}
            </Button>
          )}
          <ButtonLink href={fileUrl} external size="lg" className="max-lg:hidden">
            {t.file}
            <Icon name="external" size={18} />
          </ButtonLink>
        </div>
      </div>
      {material.description && <LongText text={material.description} />}
      <ActionBar>
        <ButtonLink href={fileUrl} external size="lg" className="w-full">
          {t.file}
          <Icon name="external" size={18} />
        </ButtonLink>
      </ActionBar>
    </article>
  );
}

/** Решение модератора прямо на странице: материал уже прочитан, искать его в очереди незачем. */
function Review({ id, canReject, t, onDecided }: { id: string; canReject: boolean; t: (typeof TEXT)['ru']; onDecided: () => void }) {
  const [busy, setBusy] = useState<'approved' | 'rejected' | null>(null);

  async function decide(status: 'approved' | 'rejected') {
    if (status === 'rejected' && !(await confirmAction({ title: t.rejectTitle, text: t.rejectText, confirm: t.reject, icon: 'close' }))) return;
    setBusy(status);
    const { data, error } = await createClient().from('archive_materials').update({ status }).eq('id', id).select('id');
    setBusy(null);
    // Отказ базы (например, без второго фактора) приходит пустым ответом без ошибки.
    if (error || !data?.length) {
      if (error) console.error('material review:', error.message);
      toast.error(t.reviewFailed, { duration: 8000 });
      return;
    }
    queueChanged();
    toast(status === 'approved' ? t.approved : t.rejectedDone, status === 'approved' ? undefined : { icon: 'close' });
    onDecided();
  }

  return (
    <div className="mb-5 flex gap-2.5">
      <Button size="lg" loading={busy === 'approved'} disabled={busy === 'rejected'} onClick={() => void decide('approved')} className="max-sm:flex-1">
        <Icon name="check" size={19} />
        {t.approve}
      </Button>
      {canReject && (
        <Button size="lg" variant="secondary" loading={busy === 'rejected'} disabled={busy === 'approved'} onClick={() => void decide('rejected')} className="max-sm:flex-1">
          {t.reject}
        </Button>
      )}
    </div>
  );
}
