'use client';

/**
 * «Опубликовать»: одно место для всего, что человек предлагает.
 *
 * Сверху выбор, что публиковать, ниже «Мои публикации» со статусом. Раньше
 * о судьбе отправленного можно было узнать, только найдя его снова.
 * Отклонённое стоит первым и сразу предлагает исправить: это единственное,
 * что ждёт действия от автора.
 */

import { useEffect, useState, type CSSProperties, type ReactNode } from 'react';
import { Booklet } from '@/components/archive/Booklet';
import { CityArt, type CityShot } from '@/components/city/CityArt';
import { EventCover } from '@/components/EventCover';
import { Icon, type IconName } from '@/components/Icon';
import { ListingCover } from '@/components/ListingCard';
import { LoadFailed } from '@/components/LoadFailed';
import { useStore } from '@/components/StoreProvider';
import { Badge, ButtonLink, EmptyState, Skeleton } from '@/components/ui';
import { PageHeader } from '@/components/ui/PageHeader';
import { Segmented } from '@/components/ui/Segmented';
import type { ArchiveCategory } from '@/lib/archive';
import { dateFormat } from '@/lib/dateFormat';
import type { Dict, Language } from '@/lib/i18n';
import Link from '@/lib/navigation';
import { canPropose, isStaff } from '@/lib/roles';
import { createClient } from '@/lib/supabase/client';
import { rowToEvent, type PublishedEventRow } from '@/lib/supabase/events';
import { rowToListing, type ListingRow } from '@/lib/supabase/listings';
import { useSchoolAuth } from '@/lib/supabase/useSchoolAuth';

type Kind = 'event' | 'listing' | 'material';
type Status = 'pending' | 'approved' | 'rejected';

interface Mine {
  id: string;
  kind: Kind;
  title: string;
  status: Status;
  createdAt: string;
  reason: string | null;
  href: string;
  cover: ReactNode;
}

interface Text {
  title: string;
  lead: string;
  leadStaff: string;
  kinds: Record<Kind, { title: string; text: string }>;
  mine: string;
  all: string;
  status: Record<Status, string>;
  sent: (kind: string, date: string) => string;
  reason: string;
  noReason: Record<Kind, string>;
  fix: string;
  open: string;
  emptyTitle: string;
  emptyText: string;
  review: string;
  steps: [string, string][];
  deniedTitle: string;
  deniedText: string;
  toEvents: string;
}

const TEXT: Dict<Text> = {
  ru: {
    title: 'Опубликовать',
    lead: 'Публикации сначала проверяет модератор, обычно за 1–2 дня.',
    leadStaff: 'Публикации модераторов выходят сразу.',
    kinds: {
      event: { title: 'Событие', text: 'Олимпиада, конкурс, курс или школьный праздник. Появится в афише.' },
      listing: { title: 'Объявление', text: 'Кружок, курс или услуга. Появится в «Возможностях».' },
      material: { title: 'Материал', text: 'Задания с ответами или PDF. Появится в архиве.' },
    },
    mine: 'Мои публикации',
    all: 'Все',
    status: { pending: 'На проверке', approved: 'Опубликовано', rejected: 'Отклонено' },
    sent: (kind, date) => `${kind}, ${date}`,
    reason: 'Ответ модератора',
    noReason: {
      event: 'Причина не указана. Событие можно исправить и отправить снова.',
      listing: 'Причина не указана. Объявление можно удалить и отправить новое.',
      material: 'Проверка не пройдена. Материал можно удалить и отправить исправленным.',
    },
    fix: 'Исправить',
    open: 'Открыть',
    emptyTitle: 'Пока ничего не отправлено',
    emptyText: 'Нашлась олимпиада, которой нет в афише? Её можно предложить: увидят все.',
    review: 'Как проходит проверка',
    steps: [
      ['Отправка', 'До решения публикацию видят только автор и модераторы.'],
      ['Проверка', 'Модератор открывает источник и сверяет сроки.'],
      ['Ответ', 'Событие появляется в афише. Если что-то не так, здесь будет ответ модератора, и событие можно исправить.'],
    ],
    deniedTitle: 'Публикуют ученики, учителя и модераторы',
    deniedText: 'Для родителей открыты афиша, «Возможности» и страница «Дети».',
    toEvents: 'Открыть афишу',
  },
  kk: {
    title: 'Жариялау',
    lead: 'Жарияланымдарды алдымен модератор тексереді, әдетте 1–2 күнде.',
    leadStaff: 'Модераторлардың жарияланымдары бірден шығады.',
    kinds: {
      event: { title: 'Іс-шара', text: 'Олимпиада, байқау, курс немесе мектеп мерекесі. Афишада шығады.' },
      listing: { title: 'Хабарландыру', text: 'Үйірме, курс немесе қызмет. «Мүмкіндіктер» бөлімінде шығады.' },
      material: { title: 'Материал', text: 'Жауаптары бар тапсырмалар немесе PDF. Мұрағатта шығады.' },
    },
    mine: 'Менің жарияланымдарым',
    all: 'Бәрі',
    status: { pending: 'Тексерілуде', approved: 'Жарияланды', rejected: 'Қабылданбады' },
    sent: (kind, date) => `${kind}, ${date}`,
    reason: 'Модератордың жауабы',
    noReason: {
      event: 'Себебі көрсетілмеген. Іс-шараны түзетіп, қайта жіберуге болады.',
      listing: 'Себебі көрсетілмеген. Хабарландыруды өшіріп, жаңасын жіберуге болады.',
      material: 'Тексеруден өтпеді. Материалды өшіріп, түзетілген нұсқасын жіберуге болады.',
    },
    fix: 'Түзету',
    open: 'Ашу',
    emptyTitle: 'Әзірге ештеңе жіберілмеген',
    emptyText: 'Афишада жоқ олимпиада табылды ма? Оны ұсынуға болады: бәрі көреді.',
    review: 'Тексеру қалай өтеді',
    steps: [
      ['Жіберу', 'Шешім шыққанша жарияланымды тек авторы мен модераторлар көреді.'],
      ['Тексеру', 'Модератор дереккөзді ашып, мерзімдерді салыстырады.'],
      ['Жауап', 'Іс-шара афишада шығады. Бірдеңе дұрыс болмаса, модератордың жауабы осында көрінеді, іс-шараны түзетуге болады.'],
    ],
    deniedTitle: 'Оқушылар, мұғалімдер және модераторлар жариялайды',
    deniedText: 'Ата-аналарға афиша, «Мүмкіндіктер» және «Балалар» беті ашық.',
    toEvents: 'Афишаны ашу',
  },
  en: {
    title: 'Publish',
    lead: 'A moderator checks every post first, usually within 1–2 days.',
    leadStaff: 'Posts by moderators go live right away.',
    kinds: {
      event: { title: 'Event', text: 'An olympiad, contest, course or school day. It appears in Events.' },
      listing: { title: 'Listing', text: 'A club, course or service. It appears in Opportunities.' },
      material: { title: 'Material', text: 'Tasks with answers or a PDF. It appears in the Archive.' },
    },
    mine: 'My posts',
    all: 'All',
    status: { pending: 'In review', approved: 'Published', rejected: 'Declined' },
    sent: (kind, date) => `${kind}, ${date}`,
    reason: 'Moderator’s reply',
    noReason: {
      event: 'No reason was given. You can fix the event and send it again.',
      listing: 'No reason was given. You can delete the listing and send a new one.',
      material: 'It did not pass the review. You can delete the material and send a corrected one.',
    },
    fix: 'Fix',
    open: 'Open',
    emptyTitle: 'Nothing sent yet',
    emptyText: 'Know an olympiad that is not in Events? Suggest it and everyone will see it.',
    review: 'How the review works',
    steps: [
      ['Sending', 'Until the decision, only the author and moderators can see the post.'],
      ['Review', 'A moderator opens the source and checks the dates.'],
      ['Reply', 'The event appears in Events. If something is wrong, the moderator’s reply shows up here and the event can be fixed.'],
    ],
    deniedTitle: 'Students, teachers and moderators publish here',
    deniedText: 'Parents have Events, Opportunities and the Children page.',
    toEvents: 'Open events',
  },
};

const KINDS: { kind: Kind; href: string; shot: CityShot }[] = [
  { kind: 'event', href: '/events/new', shot: 'd12' },
  { kind: 'listing', href: '/marketplace/new', shot: 'd62' },
  { kind: 'material', href: '/archive/community/new', shot: 'd02' },
];

const STATUS: Record<Status, { tone: 'success' | 'accent' | 'danger'; icon: IconName }> = {
  rejected: { tone: 'danger', icon: 'alert' },
  pending: { tone: 'accent', icon: 'clock' },
  approved: { tone: 'success', icon: 'check' },
};
/** Сначала то, что ждёт автора. */
const ORDER: Status[] = ['rejected', 'pending', 'approved'];
/** С этого числа публикаций появляется фильтр по статусу. */
const FILTER_FROM = 6;

const COVER = 'h-[72px] w-[88px] shrink-0 rounded-[16px]';

async function loadMine(userId: string, lang: Language): Promise<Mine[]> {
  const supabase = createClient();
  const [events, listings, materials] = await Promise.all([
    supabase.from('published_events').select('*').eq('admin_id', userId),
    supabase.from('published_listings').select('*').eq('admin_id', userId),
    supabase.from('archive_materials').select('id, title, status, created_at, category, year').eq('teacher_id', userId),
  ]);
  const error = events.error ?? listings.error ?? materials.error;
  if (error) throw new Error(error.message);

  type Common = { id: string; title: string; status: Status; created_at: string; rejection_reason?: string | null };
  const common = (row: Common) => ({ id: row.id, title: row.title, status: row.status, createdAt: row.created_at, reason: row.rejection_reason ?? null });
  return [
    ...((events.data ?? []) as (PublishedEventRow & Common)[]).map((row) => ({
      ...common(row),
      kind: 'event' as const,
      href: `/events/${row.id}`,
      cover: <EventCover event={rowToEvent(row)} className={COVER} />,
    })),
    ...((listings.data ?? []) as (ListingRow & Common)[]).map((row) => ({
      ...common(row),
      kind: 'listing' as const,
      href: `/marketplace/${row.id}`,
      cover: <ListingCover listing={rowToListing(row)} className={COVER} />,
    })),
    ...((materials.data ?? []) as (Common & { category: ArchiveCategory; year: number | null })[]).map((row) => ({
      ...common(row),
      kind: 'material' as const,
      href: `/archive/community/${row.id}`,
      cover: (
        <span className={`grid place-items-center overflow-hidden bg-surface-2 pt-3 ${COVER}`}>
          <Booklet category={row.category} year={row.year} lang={lang} className="w-[58px] self-start" />
        </span>
      ),
    })),
  ].sort((a, b) => ORDER.indexOf(a.status) - ORDER.indexOf(b.status) || b.createdAt.localeCompare(a.createdAt));
}

export default function PublishPage() {
  const lang = useStore().state.language;
  const t = TEXT[lang];
  const { profile, loading } = useSchoolAuth();
  const [mine, setMine] = useState<Mine[] | 'failed' | null>(null);
  const [attempt, setAttempt] = useState(0);
  const userId = profile?.id ?? null;
  const role = profile?.role;
  const allowed = canPropose(role);

  useEffect(() => {
    if (!userId || !allowed) return;
    let cancelled = false;
    loadMine(userId, lang).then(
      (rows) => !cancelled && setMine(rows),
      (error: Error) => {
        console.error('my posts:', error.message);
        if (!cancelled) setMine('failed');
      },
    );
    return () => {
      cancelled = true;
    };
  }, [userId, allowed, lang, attempt]);

  if (loading || !profile) return null;
  if (!allowed) {
    return (
      <div className="mx-auto max-w-3xl px-4 py-5 sm:px-6 lg:py-10">
        <EmptyState as="h1" icon="calendar" title={t.deniedTitle} description={t.deniedText} action={<ButtonLink href="/events" size="lg">{t.toEvents}</ButtonLink>} />
      </div>
    );
  }

  // Материалы принимает архив только от учителей и модераторов: ученику эту карточку не показываем.
  const kinds = KINDS.filter(({ kind }) => kind !== 'material' || role === 'teacher' || isStaff(role));

  return (
    <div className="mx-auto max-w-[1180px] px-4 py-5 sm:px-6 lg:py-10">
      <PageHeader title={t.title} text={isStaff(role) ? t.leadStaff : t.lead} className="aj-rise" />

      <ul className={`mt-6 grid grid-cols-1 gap-3 ${kinds.length === 3 ? 'sm:grid-cols-3' : 'sm:grid-cols-2'}`}>
        {kinds.map(({ kind, href, shot }, order) => (
          <li key={kind} className="aj-rise" style={{ '--i': order + 1 } as CSSProperties}>
            <Link
              href={href}
              data-press
              className="aj-card group flex h-full items-center gap-4 rounded-[24px] bg-surface p-3 outline-none max-[339px]:gap-3 focus-visible:ring-2 focus-visible:ring-brand sm:flex-col sm:items-stretch sm:gap-0"
            >
              <CityArt shot={shot} imgClassName="aj-zoom" className="h-[84px] w-[84px] shrink-0 rounded-[18px] max-[339px]:h-16 max-[339px]:w-16 sm:h-40 sm:w-full lg:h-48" />
              <span className="flex min-w-0 flex-1 items-center gap-3 sm:items-start sm:px-2 sm:pb-2 sm:pt-4">
                <span className="min-w-0 flex-1">
                  <span className="block text-[19px] font-extrabold leading-tight tracking-[-0.02em] text-ink max-[339px]:text-[16px] sm:text-[22px]">{t.kinds[kind].title}</span>
                  <span className="mt-1 block text-pretty text-[14px] leading-snug text-ink-2 sm:text-[15px]">{t.kinds[kind].text}</span>
                </span>
                <span className="grid h-10 w-10 shrink-0 place-items-center rounded-full bg-brand-soft text-brand-ink transition-colors group-hover:bg-marker group-hover:text-on-marker">
                  <Icon name="plus" size={20} strokeWidth={2.2} />
                </span>
              </span>
            </Link>
          </li>
        ))}
      </ul>

      <div className="mt-10 grid grid-cols-1 gap-x-8 gap-y-10 lg:mt-14 lg:grid-cols-[minmax(0,1fr)_340px] lg:items-start">
        <section aria-labelledby="mine-title" className="min-w-0">
          <h2 id="mine-title" className="text-[22px] font-extrabold leading-tight tracking-[-0.02em] text-ink sm:text-[26px]">
            {t.mine}
          </h2>
          <div className="mt-4">
            {mine === 'failed' ? (
              <LoadFailed
                onRetry={() => {
                  setMine(null);
                  setAttempt((value) => value + 1);
                }}
              />
            ) : mine === null ? (
              <div className="space-y-2.5">
                {[0, 1, 2].map((row) => (
                  <Skeleton key={row} className="h-[104px] w-full !rounded-[24px]" />
                ))}
              </div>
            ) : mine.length === 0 ? (
              <EmptyState icon="send" title={t.emptyTitle} description={t.emptyText} />
            ) : (
              <Posts rows={mine} lang={lang} />
            )}
          </div>
        </section>

        {!isStaff(role) && (
          <aside aria-labelledby="review-title" className="rounded-[24px] bg-surface p-5 sm:p-6 lg:sticky lg:top-[92px]">
            <h2 id="review-title" className="text-[18px] font-extrabold leading-tight tracking-[-0.01em] text-ink">
              {t.review}
            </h2>
            <ol className="mt-4">
              {t.steps.map(([title, text], index) => (
                <li key={title} className="relative flex gap-3.5 pb-5 last:pb-0">
                  {index < t.steps.length - 1 && <span aria-hidden className="absolute bottom-1 left-[13px] top-9 w-0.5 rounded-full bg-line" />}
                  <span aria-hidden className="grid h-7 w-7 shrink-0 place-items-center rounded-full bg-surface-2 text-sm font-extrabold text-ink-2">
                    {index + 1}
                  </span>
                  <span className="min-w-0 pt-0.5">
                    <span className="block text-[15px] font-bold leading-snug text-ink">{title}</span>
                    <span className="mt-0.5 block text-pretty text-[14px] leading-snug text-ink-2">{text}</span>
                  </span>
                </li>
              ))}
            </ol>
          </aside>
        )}
      </div>
    </div>
  );
}

function Posts({ rows, lang }: { rows: Mine[]; lang: Language }) {
  const t = TEXT[lang];
  const [filter, setFilter] = useState<Status | 'all'>('all');
  const present = ORDER.filter((status) => rows.some((row) => row.status === status));
  const shown = filter === 'all' ? rows : rows.filter((row) => row.status === filter);
  const dates = dateFormat(lang, { day: 'numeric', month: 'long', timeZone: 'Asia/Almaty' });

  return (
    <>
      {rows.length >= FILTER_FROM && present.length > 1 && (
        <Segmented
          tone="soft"
          label={t.mine}
          value={filter}
          onChange={setFilter}
          className="mb-3"
          options={[
            { value: 'all', label: t.all, count: rows.length },
            ...present.map((status) => ({ value: status, label: t.status[status], count: rows.filter((row) => row.status === status).length })),
          ]}
        />
      )}
      <ul key={filter} className="space-y-2.5">
        {shown.map((row, order) => {
          const status = STATUS[row.status] ?? STATUS.pending;
          const kind = t.kinds[row.kind].title;
          const fixable = row.status === 'rejected';
          return (
            <li key={`${row.kind}-${row.id}`} className="aj-rise" style={{ '--i': Math.min(order, 8) } as CSSProperties}>
              <article className="aj-card group relative rounded-[24px] bg-surface p-3.5 sm:p-4">
                <div className="flex gap-4">
                  {row.cover}
                  <div className="min-w-0 flex-1">
                    <Badge tone={status.tone}>
                      <Icon name={status.icon} size={14} strokeWidth={2.2} />
                      {t.status[row.status] ?? t.status.pending}
                    </Badge>
                    <h3 className="mt-1.5 text-[16px] font-bold leading-[1.25] text-ink">
                      <Link
                        href={row.href}
                        className="outline-none after:absolute after:inset-0 after:rounded-[24px] focus-visible:after:ring-2 focus-visible:after:ring-brand"
                      >
                        <span className="line-clamp-2 [overflow-wrap:anywhere]">{row.title}</span>
                      </Link>
                    </h3>
                    <p className="mt-1 text-[13px] text-ink-3">{t.sent(kind, dates.format(new Date(row.createdAt)))}</p>
                  </div>
                </div>
                {fixable && (
                  <div className="mt-3.5 rounded-[18px] bg-surface-2 p-4">
                    {row.reason && <p className="text-[13px] font-semibold text-ink-3">{t.reason}</p>}
                    <p className="mt-0.5 whitespace-pre-line text-pretty text-[15px] leading-snug text-ink [overflow-wrap:anywhere]">{row.reason || t.noReason[row.kind]}</p>
                    <ButtonLink href={row.kind === 'event' ? `${row.href}?edit=1` : row.href} variant="soft" className="relative z-[1] mt-3.5">
                      {row.kind === 'event' && <Icon name="pencil" size={18} />}
                      {row.kind === 'event' ? t.fix : t.open}
                    </ButtonLink>
                  </div>
                )}
              </article>
            </li>
          );
        })}
      </ul>
    </>
  );
}
