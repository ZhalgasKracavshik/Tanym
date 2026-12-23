'use client';

/**
 * Страница одного объявления «Возможностей».
 *
 * Раньше объявление существовало только строкой в общей сетке — открыть его
 * отдельно было негде. Это мешало не только читателю: администратор,
 * проверяя заявку в модерации, видел лишь название, автора и категорию —
 * ни описания, ни расписания, ни того, на что он ставит галочку «проверено
 * школой». Решение принималось не глядя на то, что решают.
 *
 * RLS отдаёт эту страницу и одобренным всем, и автору его собственную
 * заявку, и администратору — любую. Никакой отдельной проверки прав в коде
 * поэтому не нужно: если запрос вернул строку, значит смотреть на неё уже
 * можно.
 */

import { startNav } from '@/lib/navPending';
import { LinkifiedText } from '@/components/LinkifiedText';
import { isStaff } from '@/lib/roles';
import { use, useEffect, useState } from 'react';
import Link, { useRouter } from '@/lib/navigation';
import { LISTING_TYPES } from '@/lib/listings';
import type { ListingType } from '@/lib/listings';
import { LISTING_SHOT } from '@/lib/cityShot';
import { CityArt } from '@/components/city/CityArt';
import { CoverPhoto } from '@/components/CoverPhoto';
import type { Dict } from '@/lib/i18n';
import { useStore } from '@/components/StoreProvider';
import { useSchoolAuth } from '@/lib/supabase/useSchoolAuth';
import { createClient } from '@/lib/supabase/client';
import { OwnerActions } from '@/components/OwnerActions';
import { Icon } from '@/components/Icon';
import { normalizeSocialUrl } from '@/lib/social';
import { Badge, Button, ButtonLink, EmptyState, Skeleton } from '@/components/ui';
import { Reveal } from '@/components/motion';

const TEXT: Dict<{
  back: string;
  notFoundTitle: string;
  notFoundText: string;
  loadErrorTitle: string;
  loadErrorText: string;
  retry: string;
  free: string;
  perLesson: string;
  online: string;
  offline: string;
  both: string;
  schedule: string;
  contact: string;
  verified: string;
  unverified: string;
  unverifiedHint: string;
  pendingTitle: string;
  pendingText: string;
  verifiedToggle: string;
  approve: string;
  approving: string;
  approveFailed: string;
  place: string;
  spots: string;
  signUp: string;
}> = {
  ru: {
    back: 'Назад к возможностям',
    notFoundTitle: 'Объявление не найдено',
    notFoundText: 'Его могли удалить, или ссылка устарела. На «Возможностях» — всё, что есть сейчас.',
    loadErrorTitle: 'Не удалось загрузить',
    loadErrorText: 'Похоже, пропала связь. Проверьте интернет и попробуйте ещё раз.',
    retry: 'Повторить',
    free: 'Бесплатно',
    perLesson: 'тг',
    online: 'Онлайн',
    offline: 'Очно',
    both: 'Очно и онлайн',
    schedule: 'Когда',
    place: 'Где',
    spots: 'Свободных мест',
    contact: 'Как связаться',
    signUp: 'Записаться',
    verified: 'Проверено школой',
    unverified: 'Без проверки школы',
    unverifiedHint: 'Школа не проверяла это предложение. Обсуди с родителями, прежде чем платить.',
    pendingTitle: 'На проверке',
    pendingText: 'Объявление ещё не одобрено и видно только вам и администрации.',
    verifiedToggle: 'Пометить как проверенное школой',
    approve: 'Опубликовать',
    approving: 'Публикуем…',
    approveFailed: 'Не получилось опубликовать. Проверьте вход с кодом из приложения и попробуйте ещё раз.',
  },
  kk: {
    back: 'Мүмкіндіктерге оралу',
    notFoundTitle: 'Хабарландыру табылмады',
    notFoundText: 'Ол жойылған болуы мүмкін немесе сілтеме ескірген. «Мүмкіндіктерде» — қазір барының бәрі.',
    loadErrorTitle: 'Жүктеу мүмкін болмады',
    loadErrorText: 'Байланыс үзілген сияқты. Интернетті тексеріп, қайталап көріңіз.',
    retry: 'Қайталау',
    free: 'Тегін',
    perLesson: 'тг',
    online: 'Онлайн',
    offline: 'Офлайн',
    both: 'Офлайн және онлайн',
    schedule: 'Қашан',
    place: 'Қайда',
    spots: 'Бос орын',
    contact: 'Байланыс',
    signUp: 'Тіркелу',
    verified: 'Мектеп тексерген',
    unverified: 'Мектеп тексермеген',
    unverifiedHint: 'Мектеп бұл ұсынысты тексерген жоқ. Төлемес бұрын ата-анаңмен ақылдас.',
    pendingTitle: 'Тексеруде',
    pendingText: 'Хабарландыру әлі мақұлданбаған, оны тек сіз бен әкімшілік көреді.',
    verifiedToggle: 'Мектеп тексерген деп белгілеу',
    approve: 'Жариялау',
    approving: 'Жариялануда…',
    approveFailed: 'Жариялау мүмкін болмады. Қосымшадағы кодпен кіргеніңізді тексеріп, қайталап көріңіз.',
  },
  en: {
    back: 'Back to opportunities',
    notFoundTitle: 'Listing not found',
    notFoundText: 'It may have been removed, or the link is out of date. Opportunities has everything current.',
    loadErrorTitle: "Couldn't load",
    loadErrorText: 'The connection seems to have dropped. Check your internet and try again.',
    retry: 'Try again',
    free: 'Free',
    perLesson: 'KZT',
    online: 'Online',
    offline: 'In person',
    both: 'In person and online',
    schedule: 'When',
    place: 'Where',
    spots: 'Spots left',
    contact: 'Contact',
    signUp: 'Sign up',
    verified: 'Verified by school',
    unverified: 'Not verified by school',
    unverifiedHint: 'The school has not vetted this offer. Talk to your parents before paying.',
    pendingTitle: 'Pending review',
    pendingText: 'Not approved yet — only you and the school administration can see it.',
    verifiedToggle: 'Mark as verified by school',
    approve: 'Publish',
    approving: 'Publishing…',
    approveFailed: "Couldn't publish. Check that you signed in with the app code and try again.",
  },
};

interface ListingRow {
  id: string;
  admin_id: string;
  type: ListingType;
  title: string;
  author_name: string;
  author_role: string;
  description: string;
  category: string;
  format: 'online' | 'offline' | 'both';
  price: number | null;
  price_note: string | null;
  spots: number | null;
  schedule: string;
  location: string | null;
  registration_url: string | null;
  contact: string;
  verified: boolean;
  status: string;
  cover_path: string | null;
}

export default function ListingPage({ params }: PageProps<'/[lang]/marketplace/[id]'>) {
  const { id } = use(params);
  const { state } = useStore();
  const router = useRouter();
  const { profile } = useSchoolAuth();
  const t = TEXT[state.language];

  const [row, setRow] = useState<ListingRow | null | undefined>(undefined);
  const [refreshKey, setRefreshKey] = useState(0);
  const [verifiedDraft, setVerifiedDraft] = useState<boolean | null>(null);
  const [publishing, setPublishing] = useState(false);
  const [approveFailed, setApproveFailed] = useState(false);
  const [loadFailed, setLoadFailed] = useState(false);

  useEffect(() => {
    let cancelled = false;
    createClient()
      .from('published_listings')
      .select('*')
      .eq('id', id)
      .maybeSingle()
      .then(({ data, error }) => {
        if (cancelled) return;
        // Сбой сети или базы — не «объявление не найдено»: даём повторить.
        setLoadFailed(Boolean(error));
        setRow((data as ListingRow | null) ?? null);
      });
    return () => {
      cancelled = true;
    };
  }, [id, refreshKey]);

  if (row === undefined) {
    return (
      <div className="mx-auto max-w-5xl space-y-5 px-4 py-5 sm:px-6 lg:py-8">
        <Skeleton className="aspect-[16/9] w-full sm:aspect-[5/2]" />
        <Skeleton className="h-12 w-2/3" />
        <Skeleton className="h-24 w-full" />
      </div>
    );
  }

  if (row === null) {
    return (
      <div className="mx-auto max-w-3xl px-4 py-16 sm:px-6">
        <EmptyState
          icon="backpack"
          title={loadFailed ? t.loadErrorTitle : t.notFoundTitle}
          description={loadFailed ? t.loadErrorText : t.notFoundText}
          action={
            loadFailed ? (
              <Button variant="secondary" onClick={() => {
                  setRow(undefined);
                  setRefreshKey((key) => key + 1);
                }}>
                {t.retry}
              </Button>
            ) : (
              <ButtonLink href="/marketplace" variant="secondary">
                {t.back}
              </ButtonLink>
            )
          }
        />
      </div>
    );
  }

  const meta = LISTING_TYPES.find((item) => item.id === row.type);
  const coverUrl = row.cover_path
    ? createClient().storage.from('card-covers').getPublicUrl(row.cover_path).data.publicUrl
    : null;
  const signUpUrl = row.registration_url ? normalizeSocialUrl(row.registration_url) : null;
  const isAdmin = isStaff(profile?.role);
  const formatLabel = { online: t.online, offline: t.offline, both: t.both };
  const verified = verifiedDraft ?? row.verified;

  const city = <CityArt shot={LISTING_SHOT[row.type] ?? 'd02'} className="absolute inset-0" />;
  const facts = [
    { icon: 'calendar' as const, label: t.schedule, value: row.schedule },
    { icon: 'school' as const, label: t.place, value: [formatLabel[row.format], row.location].filter(Boolean).join(' · ') },
    { icon: 'users' as const, label: t.spots, value: row.spots },
    { icon: 'mail' as const, label: t.contact, value: row.contact },
  ].filter(({ value }) => value !== null && value !== undefined && value !== '');

  async function approve() {
    setPublishing(true);
    setApproveFailed(false);
    const { data, error } = await createClient()
      .from('published_listings')
      .update({ status: 'approved', verified })
      .eq('id', id)
      .select('id');
    setPublishing(false);
    // Отказ RLS (например, без второго фактора) приходит пустым ответом без ошибки.
    if (error || !data?.length) {
      setApproveFailed(true);
      return;
    }
    setRefreshKey((key) => key + 1);
  }

  return (
    <div className="mx-auto max-w-5xl px-4 py-5 sm:px-6 lg:py-8">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Link
          href="/marketplace"
          className="inline-flex items-center gap-2 rounded-lg text-sm font-semibold text-ink-500 outline-none transition-colors duration-150 hover:text-brand-600 focus-visible:ring-2 focus-visible:ring-brand-500"
        >
          <Icon name="arrow-left" size={16} />
          {t.back}
        </Link>

        {/*
          Убрать карточку может её автор или администрация — и делают это
          отсюда, со страницы самой карточки. Раньше для этого нужно было
          знать про раздел «Контент» в админке, а автор туда не ходит вовсе.
        */}
        <OwnerActions
          table="published_listings"
          id={row.id}
          /*
            Удалять карточки витрины политика базы разрешает только
            администрации (staff delete listings), поэтому автору кнопку не
            показываем: она ничего бы не сделала.
          */
          authorId={null}
          onRemoved={() => { startNav('/marketplace'); router.push('/marketplace'); }}
        />
      </div>

      {row.status === 'pending' && (
        <div className="mt-5 flex items-start gap-3 rounded-[var(--radius-card)] bg-gold-soft p-5 text-ink">
          <Icon name="clock" size={18} className="mt-0.5 shrink-0" />
          <div>
            <p className="text-[15px] font-bold">{t.pendingTitle}</p>
            <p className="mt-1 text-sm">{t.pendingText}</p>
          </div>
        </div>
      )}

      <Reveal immediate>
        <div className="relative mt-5 aspect-[16/9] w-full overflow-hidden rounded-[28px] sm:aspect-[5/2]">
          {coverUrl ? <CoverPhoto src={coverUrl} whole fallback={city} /> : city}
          <span className="absolute left-4 top-4 rounded-full bg-surface px-4 py-2 text-sm font-semibold text-ink">
            {meta?.title[state.language]}
          </span>
        </div>
      </Reveal>

      <div className="mt-6 grid items-start gap-6 lg:grid-cols-[minmax(0,1fr)_340px] lg:gap-10">
        <div className="min-w-0">
          <h1 className="text-[32px] leading-[1.08] text-ink sm:text-[44px]">{row.title}</h1>
          <p className="mt-3 text-[15px] text-ink-3">{[row.author_name, row.author_role].filter(Boolean).join(' · ')}</p>
          {row.description && (
            <LinkifiedText text={row.description} className="mt-6 text-[17px] leading-relaxed text-ink-2" />
          )}
        </div>

        <aside className="rounded-[var(--radius-card)] bg-surface p-6 lg:sticky lg:top-24">
          <p className="text-[28px] font-extrabold leading-tight tabular-nums text-ink">
            {row.price === null
              ? t.free
              : `${row.price.toLocaleString('ru-RU')} ${t.perLesson}${row.price_note ? ` / ${row.price_note}` : ''}`}
          </p>

          {/*
            Ссылка ведёт наружу, поэтому проверяется ещё раз здесь.
            Записи в базе старше проверки в форме, и доверять им как безопасным
            нельзя: href с чужой схемой — это исполняемый код на нашей странице.
          */}
          {signUpUrl && (
            <a
              className="t-lift mt-4 inline-flex h-12 items-center gap-2 rounded-[var(--radius-control)] bg-brand px-6 text-[15px] font-bold text-on-brand outline-none hover:brightness-110 focus-visible:ring-2 focus-visible:ring-brand focus-visible:ring-offset-2"
              href={signUpUrl}
              target="_blank"
              rel="noopener noreferrer nofollow"
            >
              {t.signUp}
              <Icon name="arrow-right" size={16} />
            </a>
          )}

          <dl className="mt-5 space-y-4 text-[15px]">
            {facts.map(({ icon, label, value }) => (
              <div key={label} className="flex gap-3">
                <Icon name={icon} size={18} className="mt-0.5 shrink-0 text-brand" />
                <div className="min-w-0">
                  <dt className="text-[13px] text-ink-3">{label}</dt>
                  <dd className="font-semibold text-ink [overflow-wrap:anywhere]">{value}</dd>
                </div>
              </div>
            ))}
          </dl>

          <div className="mt-5">
            <Badge tone={row.verified ? 'success' : 'neutral'}>
              <Icon name={row.verified ? 'check' : 'close'} size={13} />
              {row.verified ? t.verified : t.unverified}
            </Badge>
            {!row.verified && row.status === 'approved' && <p className="mt-2 text-[13px] text-ink-3">{t.unverifiedHint}</p>}
          </div>
        </aside>
      </div>

      {/*
        Решение о галочке принимается здесь же, а не заранее в форме
        публикации. Форма фиксировала «проверено школой» ещё до того, как
        кто-то из школы это увидел — по сути, автор сам себе её ставил.
        Теперь это решает администратор, глядя на полное объявление, а не
        на одну строку в очереди.
      */}
      {isAdmin && row.status === 'pending' && (
        <div className="mt-8 space-y-4 rounded-[var(--radius-card)] bg-surface p-6">
          <label className="flex items-center gap-2 text-sm font-semibold text-ink-800">
            <input
              type="checkbox"
              checked={verified}
              onChange={(event) => setVerifiedDraft(event.target.checked)}
            />
            {t.verifiedToggle}
          </label>
          <Button onClick={approve} disabled={publishing}>
            <Icon name="check" size={16} />
            {publishing ? t.approving : t.approve}
          </Button>
          {approveFailed && <p className="w-full text-xs font-medium text-danger-600">{t.approveFailed}</p>}
        </div>
      )}
    </div>
  );
}
