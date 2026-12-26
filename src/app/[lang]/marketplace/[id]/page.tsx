'use client';

/**
 * Одно объявление «Возможностей».
 *
 * База отдаёт эту страницу и одобренным всем, и автору его заявку, и
 * модератору любую, поэтому отдельной проверки прав на чтение здесь нет.
 * Решение по заявке модератор принимает тут же, глядя на всё объявление,
 * а не на одну строку очереди.
 *
 * Связаться можно одним нажатием: из контакта, который автор написал
 * текстом, достаются номер, WhatsApp, Telegram и почта. На телефоне
 * главное действие стоит в панели под пальцем.
 */

import { use, useEffect, useState } from 'react';
import { BarNote, DETAIL_COVER, DETAIL_H2, DETAIL_TITLE, DetailBar, Fact, Facts, Host, LongText, StatusNote } from '@/components/DetailParts';
import { Icon } from '@/components/Icon';
import { LoadFailed } from '@/components/LoadFailed';
import { ListingCover, listingPlace, spotsText } from '@/components/ListingCard';
import { ListingForm, listingDraft } from '@/components/ListingForm';
import { OwnerActions } from '@/components/OwnerActions';
import { queueChanged } from '@/components/nav';
import { useStore } from '@/components/StoreProvider';
import { BackLink, Button, ButtonLink, EmptyState, IconButton, Skeleton } from '@/components/ui';
import { ActionBar } from '@/components/ui/ActionBar';
import { confirmAction } from '@/components/ui/Confirm';
import { CopyIconButton } from '@/components/ui/CopyButton';
import { SwitchRow } from '@/components/ui/fields';
import { toast } from '@/components/ui/Toast';
import { contactActions, type ContactKind } from '@/lib/contact';
import type { Dict } from '@/lib/i18n';
import { LISTING_TYPES, authorRoleText, isFree, priceParts, priceText } from '@/lib/listings';
import { startNav } from '@/lib/navPending';
import { useLocale, useRouter, useSearchParams } from '@/lib/navigation';
import { isStaff } from '@/lib/roles';
import { shareLink } from '@/lib/share';
import { SITE_URL } from '@/lib/site';
import { normalizeSocialUrl } from '@/lib/social';
import { createClient } from '@/lib/supabase/client';
import { forgetListing, knownListing, rowToListing, type ListingRow } from '@/lib/supabase/listings';
import { useSchoolAuth } from '@/lib/supabase/useSchoolAuth';
import { glue } from '@/lib/typo';
import { useMedia } from '@/lib/useMedia';
import { isUuid } from '@/lib/uuid';

interface PageText {
  crumbs: string;
  share: string;
  copied: string;
  edit: string;
  editTitle: string;
  editDone: string;
  notFoundTitle: string;
  notFoundText: string;
  failTitle: string;
  back: string;
  ad: string;
  about: string;
  when: string;
  where: string;
  topic: string;
  spots: string;
  price: string;
  contactTitle: string;
  signUp: string;
  actions: Record<ContactKind, string>;
  short: Record<ContactKind, string>;
  copy: string;
  greeting: (title: string) => string;
  safety: string;
  safetyAdult: string;
  verified: string;
  verifiedText: string;
  unverified: string;
  unverifiedText: string;
  pending: string;
  pendingStaff: string;
  review: string;
  verifiedToggle: string;
  verifiedHint: string;
  approve: string;
  approved: string;
  approveFailed: string;
  reject: string;
  rejectTitle: string;
  rejectText: string;
  rejected: string;
  rejectFailed: string;
}

const TEXT: Dict<PageText> = {
  ru: {
    crumbs: 'Возможности',
    share: 'Поделиться',
    copied: 'Ссылка скопирована',
    edit: 'Редактировать',
    editTitle: 'Правка объявления',
    editDone: 'Изменения сохранены',
    notFoundTitle: 'Объявление не найдено',
    notFoundText: 'Его могли снять с публикации. Всё актуальное есть в «Возможностях».',
    failTitle: 'Объявление не загрузилось',
    back: 'Все возможности',
    ad: 'Реклама',
    about: 'О предложении',
    when: 'Когда',
    where: 'Где',
    topic: 'Направление',
    spots: 'Свободных мест',
    price: 'Стоимость',
    contactTitle: 'Как связаться',
    signUp: 'Записаться',
    actions: { phone: 'Позвонить', whatsapp: 'Написать в WhatsApp', telegram: 'Написать в Telegram', instagram: 'Открыть Instagram', email: 'Написать письмо', link: 'Открыть сайт' },
    short: { phone: 'Позвонить', whatsapp: 'WhatsApp', telegram: 'Telegram', instagram: 'Instagram', email: 'Письмо', link: 'Сайт' },
    copy: 'Скопировать контакт',
    greeting: (title) => `Здравствуйте! Пишу по объявлению «${title}» на AltynJol.`,
    safety: 'Не переводи деньги вперёд и не встречайся с незнакомым человеком без взрослых. Сначала расскажи родителям.',
    safetyAdult: 'Не переводите деньги вперёд незнакомым людям и не отпускайте ребёнка на встречу без взрослых.',
    verified: 'Проверено школой',
    verifiedText: 'Школа знает того, кто это предлагает.',
    unverified: 'Школа не проверяла',
    unverifiedText: 'Обсуди с родителями, прежде чем платить или встречаться.',
    pending: 'На проверке. Объявление увидят все, когда его одобрит модератор.',
    pendingStaff: 'Ждёт проверки. Пока его видят только автор и модераторы.',
    review: 'Проверка',
    verifiedToggle: 'Проверено школой',
    verifiedHint: 'Включайте, если школа знает автора. На карточке появится зелёный щит.',
    approve: 'Опубликовать',
    approved: 'Объявление опубликовано',
    approveFailed: 'Не получилось опубликовать. Проверьте вход с кодом из приложения и попробуйте ещё раз.',
    reject: 'Отклонить',
    rejectTitle: 'Отклонить объявление?',
    rejectText: 'Заявка удалится. Автор сможет исправить её и отправить новую.',
    rejected: 'Объявление отклонено',
    rejectFailed: 'Не получилось отклонить. Проверьте вход с кодом из приложения и попробуйте ещё раз.',
  },
  kk: {
    crumbs: 'Мүмкіндіктер',
    share: 'Бөлісу',
    copied: 'Сілтеме көшірілді',
    edit: 'Өңдеу',
    editTitle: 'Хабарландыруды өңдеу',
    editDone: 'Өзгерістер сақталды',
    notFoundTitle: 'Хабарландыру табылмады',
    notFoundText: 'Ол жарияланымнан алынған болуы мүмкін. Өзектінің бәрі «Мүмкіндіктерде».',
    failTitle: 'Хабарландыру жүктелмеді',
    back: 'Барлық мүмкіндіктер',
    ad: 'Жарнама',
    about: 'Ұсыныс туралы',
    when: 'Қашан',
    where: 'Қайда',
    topic: 'Бағыты',
    spots: 'Бос орын',
    price: 'Құны',
    contactTitle: 'Қалай байланысуға болады',
    signUp: 'Жазылу',
    actions: { phone: 'Қоңырау шалу', whatsapp: 'WhatsApp-қа жазу', telegram: 'Telegram-ға жазу', instagram: 'Instagram ашу', email: 'Хат жазу', link: 'Сайтты ашу' },
    short: { phone: 'Қоңырау', whatsapp: 'WhatsApp', telegram: 'Telegram', instagram: 'Instagram', email: 'Хат', link: 'Сайт' },
    copy: 'Байланысты көшіру',
    greeting: (title) => `Сәлеметсіз бе! AltynJol сайтындағы «${title}» хабарландыруы бойынша жазып тұрмын.`,
    safety: 'Ақшаны алдын ала аударма және бейтаныс адаммен жалғыз кездеспе. Алдымен ата-анаңа айт.',
    safetyAdult: 'Бейтаныс адамдарға ақшаны алдын ала аудармаңыз және баланы кездесуге ересексіз жібермеңіз.',
    verified: 'Мектеп тексерген',
    verifiedText: 'Мектеп ұсынып отырған адамды біледі.',
    unverified: 'Мектеп тексермеген',
    unverifiedText: 'Төлемес немесе кездеспес бұрын ата-анаңмен ақылдас.',
    pending: 'Тексеруде. Модератор мақұлдағанда хабарландыруды бәрі көреді.',
    pendingStaff: 'Тексеруді күтіп тұр. Әзірге оны автор мен модераторлар ғана көреді.',
    review: 'Тексеру',
    verifiedToggle: 'Мектеп тексерген',
    verifiedHint: 'Мектеп авторды білсе ғана қосыңыз. Карточкада жасыл қалқан пайда болады.',
    approve: 'Жариялау',
    approved: 'Хабарландыру жарияланды',
    approveFailed: 'Жариялау мүмкін болмады. Қосымшадағы кодпен кіргеніңізді тексеріп, қайталап көріңіз.',
    reject: 'Қабылдамау',
    rejectTitle: 'Хабарландыруды қабылдамау керек пе?',
    rejectText: 'Өтінім өшіріледі. Автор түзетіп, жаңасын жібере алады.',
    rejected: 'Хабарландыру қабылданбады',
    rejectFailed: 'Қабылдамау мүмкін болмады. Қосымшадағы кодпен кіргеніңізді тексеріп, қайталап көріңіз.',
  },
  en: {
    crumbs: 'Opportunities',
    share: 'Share',
    copied: 'Link copied',
    edit: 'Edit',
    editTitle: 'Edit the offer',
    editDone: 'Changes saved',
    notFoundTitle: 'Offer not found',
    notFoundText: 'It may have been taken down. Everything current is in Opportunities.',
    failTitle: 'The offer did not load',
    back: 'All opportunities',
    ad: 'Ad',
    about: 'About the offer',
    when: 'When',
    where: 'Where',
    topic: 'Field',
    spots: 'Spots left',
    price: 'Price',
    contactTitle: 'How to get in touch',
    signUp: 'Sign up',
    actions: { phone: 'Call', whatsapp: 'Message on WhatsApp', telegram: 'Message on Telegram', instagram: 'Open Instagram', email: 'Send an email', link: 'Open the website' },
    short: { phone: 'Call', whatsapp: 'WhatsApp', telegram: 'Telegram', instagram: 'Instagram', email: 'Email', link: 'Website' },
    copy: 'Copy contact',
    greeting: (title) => `Hello! I am writing about “${title}” on AltynJol.`,
    safety: 'Never send money upfront and never meet a stranger alone. Tell your parents first.',
    safetyAdult: 'Never send money upfront to people you do not know, and do not let a child meet them without an adult.',
    verified: 'Checked by school',
    verifiedText: 'The school knows who is offering this.',
    unverified: 'Not checked by school',
    unverifiedText: 'Talk to your parents before you pay or meet.',
    pending: 'Under review. Everyone will see the offer once a moderator approves it.',
    pendingStaff: 'Waiting for review. For now only the author and moderators see it.',
    review: 'Review',
    verifiedToggle: 'Checked by school',
    verifiedHint: 'Turn on if the school knows the author. The card gets a green shield.',
    approve: 'Publish',
    approved: 'The offer is live',
    approveFailed: 'Could not publish. Check that you signed in with the app code and try again.',
    reject: 'Reject',
    rejectTitle: 'Reject this offer?',
    rejectText: 'The submission will be deleted. The author can fix it and send a new one.',
    rejected: 'The offer was rejected',
    rejectFailed: 'Could not reject. Check that you signed in with the app code and try again.',
  },
};

const PAGE = 'mx-auto max-w-[1360px] px-4 pt-2 sm:px-6 md:max-lg:pb-16 lg:pb-8 lg:pt-5';

export default function ListingPage({ params }: PageProps<'/[lang]/marketplace/[id]'>) {
  const { id } = use(params);
  const { state } = useStore();
  const { language } = state;
  const t = TEXT[language];
  const locale = useLocale();
  const router = useRouter();
  const { profile } = useSchoolAuth();
  // На узком экране главное действие уже стоит в панели снизу.
  const wide = useMedia('(min-width: 1024px)');

  // undefined: ещё грузим, null: такой строки нет.
  const [row, setRow] = useState<ListingRow | null | undefined>(() => (isUuid(id) ? undefined : null));
  const [refreshKey, setRefreshKey] = useState(0);
  const [loadFailed, setLoadFailed] = useState(false);
  // Из «Контента» объявление открывается сразу на правке.
  const [editing, setEditing] = useState(useSearchParams().get('edit') === '1');
  const [preview] = useState(() => knownListing(id));

  useEffect(() => {
    if (!isUuid(id)) return;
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

  const refresh = () => setRefreshKey((key) => key + 1);
  const back = <BackLink href="/marketplace">{t.crumbs}</BackLink>;

  if (row === undefined) {
    return (
      <div className={PAGE}>
        <DetailBar back={back} />
        {preview ? <ListingCover listing={preview} morph whole className={DETAIL_COVER} /> : <Skeleton className={DETAIL_COVER} />}
        <div className="mt-6 lg:max-w-[calc(100%-420px)] lg:pt-2">
          {preview ? <h1 className={DETAIL_TITLE}>{glue(preview.title)}</h1> : <Skeleton className="h-10 w-2/3" />}
          <Skeleton className="mt-5 h-40 w-full !rounded-[var(--radius-card)]" />
        </div>
      </div>
    );
  }

  if (row === null) {
    return (
      <div className={PAGE}>
        <DetailBar back={back} />
        {loadFailed ? (
          <LoadFailed
            as="h1"
            title={t.failTitle}
            guestCasual
            onRetry={() => {
              setRow(undefined);
              refresh();
            }}
          />
        ) : (
          <EmptyState as="h1" icon="backpack" title={t.notFoundTitle} description={t.notFoundText} action={<ButtonLink href="/marketplace">{t.back}</ButtonLink>} />
        )}
      </div>
    );
  }

  // Форма длиннее страницы: и туда, и обратно начинаем сверху.
  const showEditor = (open: boolean) => {
    setEditing(open);
    window.scrollTo({ top: 0, behavior: 'instant' });
    if (!open && window.location.search) window.history.replaceState(null, '', window.location.pathname);
  };

  if (editing && profile && isStaff(profile.role)) {
    return (
      <div className="mx-auto max-w-[1180px] px-4 pb-5 pt-5 sm:px-6 lg:py-10">
        <h1 className="aj-rise text-[32px] leading-tight text-ink sm:text-[44px]">{t.editTitle}</h1>
        <div className="mt-6">
          <ListingForm
            profile={profile}
            edit={{ id: row.id, draft: listingDraft(row), onCancel: () => showEditor(false) }}
            onDone={() => {
              toast(t.editDone);
              showEditor(false);
              refresh();
            }}
          />
        </div>
      </div>
    );
  }

  const listing = rowToListing(row);
  const kind = LISTING_TYPES.find((item) => item.id === row.type);
  const staff = isStaff(profile?.role);
  const pending = row.status === 'pending';
  const signUpUrl = row.registration_url ? normalizeSocialUrl(row.registration_url) : null;
  const contacts = contactActions(row.contact, t.greeting(row.title));
  const price = priceText(listing, language);
  const parts = priceParts(listing, language);

  const share = () => void shareLink({ url: `${SITE_URL}/${locale}/marketplace/${id}`, title: row.title, copied: t.copied });

  const contactCard = (
    <div className="rounded-[28px] bg-surface p-5 sm:p-7">
      <p className="text-[14px] text-ink-3">{t.price}</p>
      <p className={`mt-0.5 text-[26px] font-extrabold leading-tight tracking-[-0.02em] ${isFree(listing) ? 'text-ok' : 'text-ink'}`}>{price}</p>

      {(signUpUrl || contacts.length > 0) && (
        <div className="mt-5 grid gap-2.5">
          {signUpUrl && (
            <ButtonLink href={signUpUrl} external size="lg" className="w-full max-lg:hidden">
              {t.signUp}
              <Icon name="external" size={18} />
            </ButtonLink>
          )}
          {contacts.map((action, index) => (
            <ButtonLink key={action.kind} href={action.href} external size="lg" variant={!signUpUrl && index === 0 && wide ? 'primary' : 'secondary'} className="w-full">
              <Icon name={action.icon} size={19} />
              {t.actions[action.kind]}
            </ButtonLink>
          ))}
        </div>
      )}

      {row.contact.trim() && (
        <div className="mt-5 flex items-center gap-3 rounded-2xl bg-surface-2 py-2 pl-4 pr-2">
          <div className="min-w-0 flex-1 py-1">
            <p className="text-[13px] text-ink-3">{t.contactTitle}</p>
            <p className="text-[15px] font-bold leading-snug text-ink [overflow-wrap:anywhere]">{row.contact}</p>
          </div>
          <CopyIconButton value={row.contact} label={t.copy} />
        </div>
      )}

      <p className="mt-5 flex items-start gap-2.5 text-[14px] leading-snug text-ink-2">
        <Icon name={row.verified ? 'shieldCheck' : 'info'} size={20} className={`shrink-0 ${row.verified ? 'text-ok' : 'text-gold-ink'}`} />
        <span>
          <b className={`font-bold ${row.verified ? 'text-ok' : 'text-gold-ink'}`}>{row.verified ? t.verified : t.unverified}.</b>{' '}
          {row.verified ? t.verifiedText : t.unverifiedText}
        </span>
      </p>
      <p className="mt-3 text-[14px] leading-snug text-ink-3">{profile && profile.role !== 'student' ? t.safetyAdult : t.safety}</p>
    </div>
  );

  // Панель под пальцем: одно главное действие и одно запасное квадратом.
  const [first, second] = contacts;
  const spare = signUpUrl ? first : second;

  return (
    <article className={PAGE}>
      <DetailBar back={back}>
        {staff && (
          <>
            <Button variant="secondary" size="sm" onClick={() => showEditor(true)} className="max-sm:hidden">
              <Icon name="pencil" size={16} />
              {t.edit}
            </Button>
            <IconButton icon="pencil" label={t.edit} onClick={() => showEditor(true)} className="sm:hidden" />
          </>
        )}
        <OwnerActions
          compact
          table="published_listings"
          id={row.id}
          authorId={row.admin_id}
          onRemoved={() => {
            forgetListing(row.id);
            startNav('/marketplace');
            router.push('/marketplace');
          }}
        />
        <IconButton icon="share" label={t.share} data-tip-align="end" onClick={share} className="-mr-2" />
      </DetailBar>

      {pending && <StatusNote tone="pending" title={staff ? t.pendingStaff : t.pending} />}
      {pending && staff && (
        <Review
          id={row.id}
          verified={row.verified}
          t={t}
          onApproved={refresh}
          onRejected={() => {
            startNav('/admin/moderation');
            router.push('/admin/moderation');
          }}
        />
      )}

      <ListingCover listing={listing} morph whole className={DETAIL_COVER} />

      <div className="lg:grid lg:grid-cols-[minmax(0,1fr)_380px] lg:items-start lg:gap-10">
        <div className="min-w-0 pt-6 lg:pt-8">
          <p className="flex flex-wrap items-center gap-x-4 gap-y-1.5 text-[15px] font-semibold text-ink-2">
            {kind && (
              <span className="inline-flex items-center gap-1.5 text-brand-ink">
                <Icon name={kind.icon} size={18} />
                {kind.one[language]}
              </span>
            )}
            {row.type === 'external-center' && <span>{t.ad}</span>}
          </p>
          <h1 className={`mt-3 ${DETAIL_TITLE}`}>{glue(row.title)}</h1>
          {row.author_name && (
            <div className="mt-5">
              <Host name={row.author_name}>{row.author_role && <p className="text-[14px] text-ink-3">{authorRoleText(row.author_role, language)}</p>}</Host>
            </div>
          )}

          <Facts>
            {row.schedule && <Fact icon="calendar" label={t.when} value={row.schedule} />}
            <Fact icon={row.format === 'online' ? 'monitor' : 'pin'} label={t.where} value={listingPlace(listing, language)} />
            {row.category && <Fact icon="tag" label={t.topic} value={row.category} />}
            {row.spots !== null && <Fact icon="users" label={t.spots} value={row.spots > 0 ? String(row.spots) : spotsText(0, language)} tone={row.spots > 0 ? undefined : 'bg-hot-soft text-hot'} />}
          </Facts>

          {row.description && (
            <section className="mt-10">
              <h2 className={DETAIL_H2}>{t.about}</h2>
              <LongText text={row.description} />
            </section>
          )}
          <div className="mt-10 lg:hidden">{contactCard}</div>
        </div>

        <aside className="sticky top-[92px] z-10 -mt-28 hidden lg:block">{contactCard}</aside>
      </div>

      <ActionBar className="pl-5">
        <BarNote top={parts.note ?? (row.spots !== null ? spotsText(row.spots, language) : t.price)} main={parts.main} />
        {signUpUrl ? (
          <ButtonLink href={signUpUrl} external size="lg" className="min-h-12 min-w-0 flex-1 !px-3">
            {t.signUp}
            <Icon name="external" size={17} className="max-[339px]:hidden" />
          </ButtonLink>
        ) : first ? (
          <ButtonLink href={first.href} external size="lg" className="min-h-12 min-w-0 flex-1 !px-3">
            <Icon name={first.icon} size={19} />
            {t.short[first.kind]}
          </ButtonLink>
        ) : (
          <ButtonLink href="/marketplace" variant="secondary" size="lg" className="min-h-12 min-w-0 flex-1 !px-3">
            {t.back}
          </ButtonLink>
        )}
        {spare && (
          <a
            href={spare.href}
            target={spare.kind === 'phone' || spare.kind === 'email' ? undefined : '_blank'}
            rel="noopener noreferrer nofollow"
            data-press
            aria-label={t.actions[spare.kind]}
            className="grid h-12 w-12 shrink-0 place-items-center rounded-[var(--radius-control)] bg-surface-2 text-ink outline-none [--press:.9] focus-visible:ring-2 focus-visible:ring-brand"
          >
            <Icon name={spare.icon} size={21} />
          </a>
        )}
      </ActionBar>
    </article>
  );
}

/**
 * Решение модератора по заявке. Отметку школы ставит он, а не автор.
 * Статуса «отклонено» у объявлений в базе нет, поэтому отказ удаляет заявку.
 */
function Review({ id, verified, t, onApproved, onRejected }: { id: string; verified: boolean; t: PageText; onApproved: () => void; onRejected: () => void }) {
  const [checked, setChecked] = useState(verified);
  const [busy, setBusy] = useState<'approve' | 'reject' | null>(null);

  async function decide(kind: 'approve' | 'reject') {
    if (kind === 'reject' && !(await confirmAction({ title: t.rejectTitle, text: t.rejectText, confirm: t.reject }))) return;
    setBusy(kind);
    const table = createClient().from('published_listings');
    const { data, error } = await (kind === 'approve' ? table.update({ status: 'approved', verified: checked }) : table.delete()).eq('id', id).select('id');
    setBusy(null);
    // Отказ базы (например, без второго фактора) приходит пустым ответом без ошибки.
    if (error || !data?.length) {
      if (error) console.error('listing review:', error.message);
      toast.error(kind === 'approve' ? t.approveFailed : t.rejectFailed, { duration: 8000 });
      return;
    }
    queueChanged();
    if (kind === 'approve') {
      toast(t.approved);
      onApproved();
    } else {
      toast(t.rejected, { icon: 'trash' });
      onRejected();
    }
  }

  return (
    <section aria-label={t.review} className="mb-4 rounded-[28px] bg-surface p-5 sm:flex sm:items-center sm:gap-8 sm:px-7">
      <SwitchRow className="min-w-0 flex-1 !pt-0 sm:!py-0" label={t.verifiedToggle} hint={t.verifiedHint} checked={checked} onChange={setChecked} />
      <div className="mt-4 flex gap-2.5 sm:mt-0 sm:shrink-0">
        <Button size="lg" loading={busy === 'approve'} disabled={busy === 'reject'} onClick={() => void decide('approve')} className="min-w-0 flex-1 !px-5">
          <Icon name="check" size={19} />
          {t.approve}
        </Button>
        <Button size="lg" variant="secondary" loading={busy === 'reject'} disabled={busy === 'approve'} onClick={() => void decide('reject')} className="!px-5">
          {t.reject}
        </Button>
      </div>
    </section>
  );
}
