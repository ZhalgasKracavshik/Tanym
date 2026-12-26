'use client';

/**
 * Содержимое заявки: то, что модератор сверяет перед решением.
 *
 * У события каждая отметка стоит рядом с тем, что она подтверждает: срок
 * с источником, ссылка с организатором, цена, текст. Раньше список
 * проверок лежал отдельной колонкой, и на телефоне между ними было три
 * экрана.
 */

import { useState, type ReactNode } from 'react';
import { copy } from '@/app/[lang]/city/copy';
import { Booklet } from '@/components/archive/Booklet';
import { CityArt } from '@/components/city/CityArt';
import { EventCover } from '@/components/EventCover';
import { EventMini } from '@/components/EventMini';
import { Icon } from '@/components/Icon';
import { LinkifiedText } from '@/components/LinkifiedText';
import { ListingCover, listingPlace } from '@/components/ListingCard';
import { MathText } from '@/components/MathText';
import { Button, ButtonLink, MoreLink } from '@/components/ui';
import { CheckRow, SwitchRow } from '@/components/ui/fields';
import { toast } from '@/components/ui/Toast';
import { ARCHIVE_CATEGORIES } from '@/lib/archive';
import { awardFor, districtFor } from '@/lib/city';
import { buildingShot } from '@/lib/cityShot';
import { dateFormat } from '@/lib/dateFormat';
import { EVENT_KIND, daysLeftUntil, eventSubjectTitle, formatEventDate, gradesLabel } from '@/lib/events';
import type { Language } from '@/lib/i18n';
import { LISTING_TYPES, authorRoleText, priceText } from '@/lib/listings';
import { LEVEL_TITLES, PLACE_TITLES, achievementPoints } from '@/lib/portfolio';
import { ROLE_LABELS, type SchoolRole } from '@/lib/roles';
import { normalizeSocialUrl, shortenUrl } from '@/lib/social';
import { rowToEvent, usePublishedEvents } from '@/lib/supabase/events';
import { rowToListing } from '@/lib/supabase/listings';
import { extractTasks, useExtracting } from '@/lib/taskExtraction';
import { proofUrl, type AchievementRow, type Author, type EventRow, type Item, type MaterialRow } from './queue';
import { CHECKS, TEXT, type Check } from './text';

/** Описание длиннее этого сворачивается: до следующего пункта не нужно листать. */
const LONG_TEXT = 420;
const TASKS_SHOWN = 3;

const fullDate = (iso: string, lang: Language) =>
  dateFormat(lang, { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'Asia/Almaty' }).format(new Date(`${iso.slice(0, 10)}T12:00:00+05:00`));

/** Картинка заявки: в списке и в шапке одна и та же. */
export function ItemCover({ item, lang, className }: { item: Item; lang: Language; className: string }) {
  if (item.kind === 'event') return <EventCover event={rowToEvent(item.row)} sizes="96px" className={className} />;
  if (item.kind === 'listing') return <ListingCover listing={rowToListing(item.row)} sizes="96px" className={className} />;
  if (item.kind === 'achievement') return <CityArt shot={buildingShot(districtFor(item.row.category, item.row.title))} sizes="96px" className={className} />;
  return (
    <span className={`grid place-items-center overflow-hidden bg-surface-2 pt-2 ${className}`}>
      <Booklet category={item.row.category ?? 'ent'} year={item.row.year} lang={lang} className="w-[42px] self-start" />
    </span>
  );
}

/** Картинка и рядом название: на широком экране сразу под ними видно, что сверять. */
function Top({
  cover,
  title,
  meta,
  href,
  lang,
  children,
}: {
  cover: ReactNode;
  title: string;
  meta: (string | null | undefined | false)[];
  /** Страница заявки на сайте: какой её увидят все. */
  href?: string;
  lang: Language;
  children?: ReactNode;
}) {
  return (
    <header className="lg:grid lg:grid-cols-[minmax(0,5fr)_minmax(0,6fr)] lg:items-center lg:gap-6">
      {cover}
      <div className="mt-4 min-w-0 lg:mt-0">
        <h2 className="text-balance text-[24px] font-extrabold leading-[1.14] tracking-[-0.025em] text-ink [overflow-wrap:anywhere] sm:text-[28px]">{title}</h2>
        <p className="mt-2 text-[15px] leading-snug text-ink-2">{meta.filter(Boolean).join(' · ')}</p>
        {children}
        {href && (
          <MoreLink href={href} className="-ml-2 mt-1">
            {TEXT[lang].openPage}
          </MoreLink>
        )}
      </div>
    </header>
  );
}

const COVER = 'aspect-[16/8] w-full rounded-[22px] lg:aspect-[16/10]';

function AuthorLine({ author, lang }: { author?: Author; lang: Language }) {
  const t = TEXT[lang];
  const role = author && ROLE_LABELS[author.role as SchoolRole]?.[lang];
  return (
    <p className="mt-1.5 flex items-center gap-1.5 text-[15px] leading-snug text-ink-3">
      <Icon name="user" size={16} className="shrink-0" />
      {author ? `${t.author}: ${author.name}${role ? `, ${role.toLowerCase()}` : ''}` : t.noAuthor}
    </p>
  );
}

function Facts({ children, className = '' }: { children: ReactNode; className?: string }) {
  return <dl className={`grid gap-x-6 gap-y-3.5 sm:grid-cols-2 xl:grid-cols-3 ${className}`}>{children}</dl>;
}

function Fact({ label, note, hot = false, children }: { label: string; note?: string; hot?: boolean; children: ReactNode }) {
  return (
    <div className="min-w-0">
      <dt className="text-[14px] leading-snug text-ink-3">{label}</dt>
      <dd className={`mt-0.5 text-[16px] font-bold leading-snug [overflow-wrap:anywhere] ${hot ? 'text-hot' : 'text-ink'}`}>
        {children}
        {note && <span className={`block text-[14px] font-semibold ${hot ? '' : 'text-ink-3'}`}>{note}</span>}
      </dd>
    </div>
  );
}

/** Чужая ссылка: виден адрес, открывается в новой вкладке. */
function Outside({ href, children }: { href: string; children: ReactNode }) {
  return (
    <a
      href={href}
      target="_blank"
      rel="noopener noreferrer nofollow"
      data-press
      className="tap inline-flex max-w-full items-center gap-1.5 rounded-md text-brand-ink underline decoration-brand/35 underline-offset-[3px] outline-none hover:decoration-brand focus-visible:ring-2 focus-visible:ring-brand"
    >
      <span className="min-w-0 [overflow-wrap:anywhere]">{children}</span>
      <Icon name="external" size={16} className="shrink-0" />
    </a>
  );
}

/** Фото автора: открывается целиком. Удалённое или битое видно значком, а не сломанной картинкой. */
function Photo({ src, label }: { src: string; label: string }) {
  const [broken, setBroken] = useState(false);
  return (
    <a
      href={src}
      target="_blank"
      rel="noopener noreferrer"
      aria-label={label}
      data-press
      className="grid h-16 w-24 place-items-center overflow-hidden rounded-[14px] bg-line text-ink-3 outline-none focus-visible:ring-2 focus-visible:ring-brand"
    >
      {broken ? (
        <Icon name="image" size={22} />
      ) : (
        // eslint-disable-next-line @next/next/no-img-element -- обложки из Supabase Storage
        <img src={src} alt="" loading="lazy" onError={() => setBroken(true)} className="h-full w-full object-cover" />
      )}
    </a>
  );
}

function Description({ text, lang }: { text: string | null | undefined; lang: Language }) {
  const t = TEXT[lang];
  const [open, setOpen] = useState(false);
  const body = text?.trim();
  if (!body) return <p className="text-[15px] text-ink-3">{t.noDescription}</p>;
  const long = body.length > LONG_TEXT || body.split('\n').length > 9;
  return (
    <>
      <div className={long && !open ? 'line-clamp-7' : ''}>
        <LinkifiedText text={body} className="text-[16px] leading-relaxed text-ink" />
      </div>
      {long && (
        <button
          type="button"
          aria-expanded={open}
          onClick={() => setOpen(!open)}
          className="-ml-2 mt-1 inline-flex min-h-11 items-center gap-1 rounded-full px-2 text-[15px] font-bold text-brand-ink outline-none focus-visible:ring-2 focus-visible:ring-brand"
        >
          {open ? t.less : t.more}
          <Icon name="chevron-down" size={18} className={`!transition-transform !duration-300 ${open ? 'rotate-180' : ''}`} />
        </button>
      )}
    </>
  );
}

/* ------------------------------------------------------------------ */
/*  Событие                                                            */
/* ------------------------------------------------------------------ */

export function EventDetails({
  row,
  author,
  lang,
  marks,
  missing,
  onMark,
}: {
  row: EventRow;
  author?: Author;
  lang: Language;
  marks: Check[];
  /** Одобрить нажали раньше, чем проверили всё: пропущенное подсвечено. */
  missing: boolean;
  onMark: (check: Check, on: boolean) => void;
}) {
  const t = TEXT[lang];
  const event = rowToEvent(row);
  const photos = event.coverUrls ?? [];
  const left = daysLeftUntil(row.registration_deadline);
  const source = row.source_url ? normalizeSocialUrl(row.source_url) : null;
  const signUp = row.registration_url ? normalizeSocialUrl(row.registration_url) : null;

  const facts: Record<Check, ReactNode> = {
    deadline: (
      <Facts>
        <Fact label={t.deadline} note={t.daysLeft(left)} hot={left < 0}>
          {fullDate(row.registration_deadline, lang)}
        </Fact>
        <Fact label={t.startsAt}>{fullDate(row.starts_at, lang)}</Fact>
        <Fact label={t.source} hot={!source}>
          {source ? <Outside href={source}>{shortenUrl(source)}</Outside> : t.noSource}
        </Fact>
      </Facts>
    ),
    link: (
      <Facts>
        <Fact label={t.organizer} hot={!row.organizer}>
          {row.organizer || t.noSource}
        </Fact>
        <Fact label={t.registration} hot={!signUp}>
          {signUp ? <Outside href={signUp}>{shortenUrl(signUp)}</Outside> : t.noRegistration}
        </Fact>
      </Facts>
    ),
    price: (
      <Facts>
        <Fact label={t.price}>{row.free ? t.free : t.paid}</Fact>
        <Fact label={t.where}>{row.online ? t.online : row.location || t.noPlace}</Fact>
        {row.prize && <Fact label={t.prize}>{row.prize}</Fact>}
      </Facts>
    ),
    content: (
      <>
        <Description text={row.description} lang={lang} />
        {photos.length > 0 && (
          <ul className="mt-3.5 flex flex-wrap gap-2">
            {photos.map((src, index) => (
              <li key={src}>
                <Photo src={src} label={t.photo(index + 1)} />
              </li>
            ))}
          </ul>
        )}
      </>
    ),
  };

  return (
    <>
      <Top
        lang={lang}
        cover={<EventCover event={event} whole className={COVER} />}
        title={row.title}
        meta={[EVENT_KIND[row.type]?.[lang], eventSubjectTitle(row.subject_id ?? undefined, lang), row.grades.length > 0 && `${t.grades}: ${gradesLabel(row.grades, '').trim()}`]}
        href={`/events/${row.id}`}
      >
        <AuthorLine author={author} lang={lang} />
      </Top>
      <ul className="mt-5 space-y-2.5">
        {CHECKS.map((check) => {
          const on = marks.includes(check);
          return (
            <li key={check} className={`rounded-[22px] px-4 pb-2 pt-4 transition-colors duration-200 sm:px-5 ${on ? 'bg-brand-soft' : 'bg-surface-2'}`}>
              {facts[check]}
              <CheckRow checked={on} onChange={(value) => onMark(check, value)} error={missing && !on ? t.tick : null} className="mt-2">
                <span className="font-semibold">{t.checks[check]}</span>
              </CheckRow>
            </li>
          );
        })}
      </ul>
    </>
  );
}

/* ------------------------------------------------------------------ */
/*  Объявление                                                         */
/* ------------------------------------------------------------------ */

export function ListingDetails({
  item,
  author,
  lang,
  verified,
  onVerified,
}: {
  item: Extract<Item, { kind: 'listing' }>;
  author?: Author;
  lang: Language;
  verified: boolean;
  onVerified: (value: boolean) => void;
}) {
  const t = TEXT[lang];
  const { row } = item;
  const listing = rowToListing(row);
  const url = row.registration_url ? normalizeSocialUrl(row.registration_url) : null;
  const kind = LISTING_TYPES.find((type) => type.id === row.type);
  const host = [row.author_name, row.author_role && authorRoleText(row.author_role, lang)].filter(Boolean).join(', ');
  return (
    <>
      <Top lang={lang} cover={<ListingCover listing={listing} whole className={COVER} />} title={row.title} meta={[kind?.one[lang], host]} href={`/marketplace/${row.id}`}>
        <AuthorLine author={author} lang={lang} />
      </Top>
      <Facts className="mt-5 rounded-[22px] bg-surface-2 p-4 sm:p-5">
        <Fact label={t.price}>{priceText(listing, lang)}</Fact>
        {row.schedule && <Fact label={t.when}>{row.schedule}</Fact>}
        <Fact label={t.where}>{listingPlace(listing, lang)}</Fact>
        {row.category && <Fact label={t.topic}>{row.category}</Fact>}
        {row.spots !== null && <Fact label={t.spots}>{row.spots}</Fact>}
        {row.contact.trim() && <Fact label={t.contact}>{row.contact}</Fact>}
        {url && (
          <Fact label={t.link}>
            <Outside href={url}>{shortenUrl(url)}</Outside>
          </Fact>
        )}
      </Facts>
      <div className="mt-2.5 rounded-[22px] bg-surface-2 p-4 sm:p-5">
        <Description text={row.description} lang={lang} />
      </div>
      <SwitchRow
        icon="shieldCheck"
        label={t.verified}
        hint={t.verifiedHint}
        checked={verified}
        onChange={onVerified}
        className={`mt-2.5 rounded-[22px] px-4 !py-4 transition-colors duration-200 sm:px-5 [&>span:first-child]:!bg-surface ${verified ? 'bg-brand-soft' : 'bg-surface-2'}`}
      />
    </>
  );
}

/* ------------------------------------------------------------------ */
/*  Материал                                                           */
/* ------------------------------------------------------------------ */

export function MaterialDetails({
  row,
  author,
  lang,
  fileUrl,
  onExtracted,
}: {
  row: MaterialRow;
  author?: Author;
  lang: Language;
  fileUrl: string | null;
  /** Файл прочитали заново: задания в базе уже другие. */
  onExtracted: () => void;
}) {
  const t = TEXT[lang];
  const [all, setAll] = useState(false);
  const reading = useExtracting(row.id);
  const tasks = row.tasks ?? [];
  const category = ARCHIVE_CATEGORIES.find((entry) => entry.id === row.category);
  const grades = gradesLabel(row.grades ?? [], '').trim();
  const status = row.extraction_status && t.extraction[row.extraction_status];

  async function readAgain() {
    const result = await extractTasks(row.id);
    if (result.status === 'done') toast(t.extracted(result.count));
    else if (result.status === 'empty' || result.status === 'unavailable') toast.info(t.extraction[result.status]);
    else toast.error(t.extractFailed);
    onExtracted();
  }

  return (
    <>
      <Top
        lang={lang}
        cover={
          <div className={`grid place-items-center overflow-hidden bg-surface-2 ${COVER}`}>
            <Booklet category={row.category ?? 'ent'} year={row.year} lang={lang} className="w-[104px] lg:w-[128px]" />
          </div>
        }
        title={row.title}
        meta={[category?.title[lang], row.subject && (eventSubjectTitle(row.subject, lang) ?? row.subject), grades && `${t.grades}: ${grades}`]}
        href={`/archive/community/${row.id}`}
      >
        <AuthorLine author={author} lang={lang} />
      </Top>

      <div className="mt-5 rounded-[22px] bg-surface-2 p-4 sm:p-5">
        <Description text={row.description} lang={lang} />
        {row.source?.trim() && <p className="mt-3 text-[15px] text-ink-2">{`${t.source}: ${row.source}`}</p>}
        {fileUrl && (
          <div className="mt-4 flex flex-wrap gap-2.5 max-sm:*:grow">
            <ButtonLink href={fileUrl} external variant="soft">
              <Icon name="file" size={18} />
              {t.file}
            </ButtonLink>
            <Button variant="secondary" className="!bg-surface hover:!bg-line" loading={reading} onClick={() => void readAgain()}>
              <Icon name="refresh" size={18} />
              {t.extract}
            </Button>
          </div>
        )}
      </div>

      <section className="mt-2.5 rounded-[22px] bg-surface-2 p-4 sm:p-5">
        <h3 className="text-[16px] font-bold leading-snug text-ink">{tasks.length ? t.tasks(tasks.length) : t.noTasks}</h3>
        {(reading || status) && <p className="mt-0.5 text-[14px] text-ink-3">{reading ? t.extraction.pending : status}</p>}
        {tasks.length > 0 && (
          <ol className="mt-3 divide-y divide-line">
            {(all ? tasks : tasks.slice(0, TASKS_SHOWN)).map((task, index) => (
              <li key={task.id} className="flex gap-3 py-3 first:pt-0 last:pb-0">
                <span aria-hidden className="w-5 shrink-0 text-[15px] font-extrabold text-ink-3">
                  {index + 1}
                </span>
                <div className="min-w-0 text-[15px] leading-relaxed text-ink [overflow-wrap:anywhere]">
                  <MathText>{task.prompt}</MathText>
                  {task.answer && (
                    <p className="mt-1 text-ink-2">
                      {`${t.answer}: `}
                      <b className="font-bold text-ink">
                        <MathText>{`${task.answer}${task.unit ? ` ${task.unit}` : ''}`}</MathText>
                      </b>
                    </p>
                  )}
                </div>
              </li>
            ))}
          </ol>
        )}
        {!all && tasks.length > TASKS_SHOWN && (
          <Button variant="secondary" className="mt-3 !bg-surface hover:!bg-line" onClick={() => setAll(true)}>
            {t.allTasks(tasks.length)}
          </Button>
        )}
      </section>
    </>
  );
}

/* ------------------------------------------------------------------ */
/*  Достижение                                                         */
/* ------------------------------------------------------------------ */

export function AchievementDetails({ row, student, lang }: { row: AchievementRow; student: string; lang: Language }) {
  const t = TEXT[lang];
  const site = districtFor(row.category, row.title);
  const url = proofUrl(row.proof_url);
  const listed = usePublishedEvents()?.find((event) => awardFor(event, [row]));
  const source = proofUrl(listed?.sourceUrl ?? listed?.registrationUrl ?? null);
  return (
    <>
      <Top lang={lang} cover={<CityArt shot={buildingShot(site)} className={COVER} />} title={row.title} meta={[copy[lang].topics[site], row.organizer]}>
        <p className="mt-3 text-[15px] font-bold leading-snug text-gold-ink">{`+${t.points(achievementPoints(row.level, row.place))}. ${t.grows(copy[lang].sites[site])}`}</p>
      </Top>
      <Facts className="mt-5 rounded-[22px] bg-surface-2 p-4 sm:p-5">
        <Fact label={t.student}>{student || t.noStudent}</Fact>
        <Fact label={t.happened}>{fullDate(row.happened_on, lang)}</Fact>
        <Fact label={t.result} note={LEVEL_TITLES[row.level][lang]}>
          {PLACE_TITLES[row.place][lang]}
        </Fact>
      </Facts>
      {row.description?.trim() && (
        <div className="mt-2.5 rounded-[22px] bg-surface-2 p-4 sm:p-5">
          <Description text={row.description} lang={lang} />
        </div>
      )}
      {listed && (
        <section className="aj-rise mt-2.5 rounded-[22px] bg-surface-2 p-4 sm:p-5">
          <h3 className="text-[16px] font-bold leading-snug text-ink">{t.listed}</h3>
          <p className={`mt-0.5 text-[15px] leading-snug ${listed.startsAt === row.happened_on ? 'text-ink-2' : 'font-semibold text-gold-ink'}`}>
            {listed.startsAt === row.happened_on ? t.listedSame : t.listedOther(formatEventDate(listed.startsAt, lang))}
          </p>
          <div className="mt-3 flex flex-wrap items-center gap-x-5 gap-y-3">
            <div className="min-w-0 max-w-full">
              <EventMini event={listed} lang={lang} status="participated" />
            </div>
            {source && (
              <span className="text-[15px] font-bold">
                <Outside href={source.href}>{t.listedSource}</Outside>
              </span>
            )}
          </div>
        </section>
      )}
      <section className={`mt-2.5 rounded-[22px] p-4 sm:p-5 ${row.proof_path || url ? 'bg-surface-2' : 'bg-hot-soft'}`}>
        <h3 className="text-[16px] font-bold leading-snug text-ink">{t.proof}</h3>
        <p className={`mt-0.5 text-[15px] leading-snug ${row.proof_path || url ? 'text-ink-2' : 'text-hot'}`}>{row.proof_path || url ? t.proofHint : t.noProof}</p>
        {(row.proof_path || url) && (
          <div className="mt-3.5 flex flex-wrap items-center gap-x-5 gap-y-3">
            {row.proof_path && (
              <ButtonLink href={`/api/city/proof/${encodeURIComponent(row.id)}`} external variant="soft">
                <Icon name="file" size={18} />
                {t.file}
              </ButtonLink>
            )}
            {url && (
              <span className="text-[15px] font-bold">
                <Outside href={url.href}>{url.host}</Outside>
              </span>
            )}
          </div>
        )}
      </section>
    </>
  );
}
