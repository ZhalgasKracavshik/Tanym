'use client';

import { dateFormat } from '@/lib/dateFormat';
import { useEffect, useRef, useState, useTransition, type FormEvent } from 'react';
import { Icon, type IconName } from '@/components/Icon';
import { Badge, Button, Card } from '@/components/ui';
import { CITY_CATEGORIES } from '@/lib/city';
import { MAX_PROOF_BYTES } from '@/lib/cityProof';
import Link, { useRouter } from '@/lib/navigation';
import {
  LEVELS,
  PLACES,
  LEVEL_TITLES,
  PLACE_TITLES,
  achievementPoints,
  type AchievementLevel,
  type AchievementPlace,
  type AchievementStatus,
} from '@/lib/portfolio';
import { safeExternalUrl } from '@/lib/safeUrl';
import { useSchoolAuth } from '@/lib/supabase/useSchoolAuth';
import type { Language } from '@/lib/types';
import { copy } from '../copy';
import { labels } from './labels';

type Category = (typeof CITY_CATEGORIES)[number];
export type Submission = {
  id: string;
  title: string;
  category: string;
  happened_on: string;
  created_at: string;
  status: AchievementStatus;
  points: number;
  review_note: string | null;
  level: AchievementLevel;
  place: AchievementPlace;
  description: string;
  organizer: string | null;
  proof_url: string | null;
};

type Props = {
  language: Language;
  owner: string;
  rows: Submission[];
  today: string;
  district?: Category;
};

const icons: IconName[] = ['cap', 'star', 'code', 'palette', 'trophy', 'biology', 'heart'];
const tones = { approved: 'success', pending: 'accent', rejected: 'danger' } as const;
const inputClass =
  't-input mt-1.5 block w-full min-w-0 rounded-[var(--radius-control)] bg-surface-2 px-3 py-3 text-base font-normal text-ink outline-none focus-visible:ring-2 focus-visible:ring-ink sm:text-sm';
const fieldClass = 'block min-w-0 text-sm font-semibold';
const types = ['application/pdf', 'image/jpeg', 'image/png', 'image/webp'];

function fileError(file: File, t: (typeof labels)[Language]) {
  if (!file.size || !types.includes(file.type)) return t.errors.invalid_file;
  return file.size > MAX_PROOF_BYTES ? t.errors.too_large : '';
}

export default function Submissions({ owner, ...props }: Props) {
  const { profile, loading } = useSchoolAuth();
  const router = useRouter();
  const current = profile?.id === owner && profile.role === 'student';
  useEffect(() => {
    if (!loading && !current) router.refresh();
  }, [current, loading, router]);
  return current ? <StudentPage {...props} /> : null;
}

function StudentPage({ rows, language, today, district }: Omit<Props, 'owner'>) {
  const t = labels[language];
  const city = copy[language];
  const router = useRouter();
  const [refreshing, refresh] = useTransition();
  const [editing, setEditing] = useState<Submission | null>(null);
  const [submitted, setSubmitted] = useState(false);
  const [sending, setSending] = useState(false);
  const heading = useRef<HTMLHeadingElement>(null);
  const dates = dateFormat(language, {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
    timeZone: 'UTC',
  });
  function reload() {
    refresh(() => router.refresh());
  }
  function start(item: Submission | null) {
    setSubmitted(false);
    setEditing(item);
    heading.current?.focus();
  }

  return (
    <div className="mx-auto w-full max-w-[1360px] px-4 py-5 text-ink sm:px-6 lg:py-8">
      <div className="mb-4 flex items-center justify-between gap-3 text-sm font-semibold">
        <Link href="/city" prefetch={false} className="inline-flex items-center gap-2 py-1.5 hover:underline">
          <Icon name="arrow-left" size={18} />
          {city.title}
        </Link>
        <a href="#history" className="inline-flex items-center gap-1.5 rounded-full bg-surface px-3 py-2 lg:hidden">
          {t.history} · {rows.length}
          <Icon name="chevron-down" size={14} />
        </a>
      </div>
      <div className="grid items-start gap-5 lg:grid-cols-[minmax(0,1.5fr)_minmax(0,1fr)]">
        <div className="min-w-0">
          <h1
            className="scroll-mt-20 text-3xl leading-tight font-extrabold tracking-[-0.035em] outline-none sm:text-4xl"
            tabIndex={-1}
            ref={heading}
          >
            {submitted ? t.success : editing ? t.resubmit : t.heading}
          </h1>
          {submitted ? (
            <Card className="mt-4 space-y-4">
              <Icon name="shieldCheck" className="text-ok" size={36} />
              <p className="text-ink-2" role="status">
                {t.sent}
              </p>
              <Button type="button" onClick={() => start(null)}>
                <Icon name="plus" size={17} />
                {t.more}
              </Button>
            </Card>
          ) : (
            <>
              <p className="mt-2 mb-5 text-sm leading-relaxed text-ink-2">{t.intro}</p>
              <Editor
                key={editing?.id ?? district ?? 'new'}
                initial={editing}
                district={district}
                language={language}
                today={today}
                sending={sending}
                setSending={setSending}
                cancel={() => start(null)}
                onSuccess={() => {
                  setSubmitted(true);
                  setEditing(null);
                  reload();
                  heading.current?.focus();
                }}
              />
            </>
          )}
        </div>
        <Card as="section" className="min-w-0 scroll-mt-20">
          <div id="history" className="flex scroll-mt-24 items-center justify-between gap-3">
            <h2 className="text-xl font-bold tracking-tight">
              {t.history} <span className="text-ink-3">{rows.length}</span>
            </h2>
            <Button
              type="button"
              size="sm"
              variant="ghost"
              aria-label={t.refresh}
              title={t.refresh}
              disabled={sending}
              loading={refreshing}
              onClick={reload}
            >
              {!refreshing && <Icon name="undo" size={19} />}
            </Button>
          </div>
          {!rows.length && <p className="mt-3 text-sm leading-relaxed text-ink-2">{t.empty}</p>}
          <ol className="mt-1 divide-y divide-line">
            {rows.map((row) => {
              const index = CITY_CATEGORIES.findIndex((value) => value === row.category);
              return (
                <li id={`entry-${row.id}`} className="scroll-mt-24 space-y-2 py-4 [overflow-wrap:anywhere] last:pb-0" key={row.id}>
                  <div className="flex flex-wrap items-center justify-between gap-1">
                    <Badge tone={tones[row.status]}>{t[row.status]}</Badge>
                    <time dateTime={row.happened_on} className="text-xs font-medium text-ink-2">
                      {dates.format(new Date(row.happened_on))}
                    </time>
                  </div>
                  <h3 className="font-bold">{row.title}</h3>
                  <p className="text-sm text-ink-2">
                    {LEVEL_TITLES[row.level][language]} · {PLACE_TITLES[row.place][language]}
                  </p>
                  {index >= 0 && (
                    <p className="flex items-center gap-2 text-sm font-semibold">
                      <Icon name={icons[index]} size={16} />
                      {city.sites[index]}
                      {row.status === 'approved' && (
                        <span className="text-ok">
                          +{row.points} {city.points}
                        </span>
                      )}
                    </p>
                  )}
                  {row.review_note && (
                    <p className="rounded-xl bg-surface-2 p-3 text-sm whitespace-pre-line">{row.review_note}</p>
                  )}
                  {row.status === 'rejected' && (
                    <Button
                      type="button"
                      size="sm"
                      variant="secondary"
                      disabled={sending || editing?.id === row.id}
                      onClick={() => start(row)}
                    >
                      <Icon name="pencil" size={15} />
                      {t.fix}
                    </Button>
                  )}
                  {row.status === 'approved' && (
                    <Link
                      href="/city"
                      prefetch={false}
                      className="inline-flex items-center gap-2 py-1 text-sm font-semibold hover:underline"
                    >
                      {city.title}
                      <Icon name="arrow-right" size={16} />
                    </Link>
                  )}
                </li>
              );
            })}
          </ol>
        </Card>
      </div>
    </div>
  );
}

type EditorProps = Pick<Props, 'language' | 'district' | 'today'> & {
  initial: Submission | null;
  sending: boolean;
  setSending: (busy: boolean) => void;
  onSuccess: () => void;
  cancel: () => void;
};

function Editor({ initial, language, district, today, sending, setSending, onSuccess, cancel }: EditorProps) {
  const t = labels[language];
  const city = copy[language];
  const [category, setCategory] = useState(
    CITY_CATEGORIES.find((c) => c === initial?.category) ?? district ?? CITY_CATEGORIES[0],
  );
  const [level, setLevel] = useState<AchievementLevel>(initial?.level ?? 'school');
  const [place, setPlace] = useState<AchievementPlace>(initial?.place ?? 'participant');
  const [file, setFile] = useState<File | null>(null);
  const [error, setError] = useState('');
  const input = useRef<HTMLInputElement>(null);
  const lock = useRef(false);
  const index = CITY_CATEGORIES.indexOf(category);
  const invalidFile = file ? fileError(file, t) : '';

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (lock.current || invalidFile) return;
    const data = new FormData(event.currentTarget);
    if (!file) data.delete('file');
    const link = String(data.get('proof_url') ?? '').trim();
    if (!file && !link) return setError(t.missing);
    if (link && (!/^https:\/\//i.test(link) || !safeExternalUrl(link))) return setError(t.invalidLink);
    for (const key of ['title', 'description', 'proof_url', 'organizer']) {
      const value = String(data.get(key) ?? '').trim();
      if (key === 'title' && value.length < 3) return setError(t.errors.invalid);
      if (value) data.set(key, value);
      else data.delete(key);
    }

    lock.current = true;
    setSending(true);
    setError('');
    try {
      const response = await fetch('/api/city/submissions', { method: 'POST', body: data });
      if (response.status === 413) return setError(t.errors.too_large);
      if (response.status === 429) return setError(t.errors.limit);
      if (response.status === 401 || response.status === 403) return setError(t.errors.unauthorized);
      const body = await response.json();
      if (response.ok && body?.ok === true) {
        onSuccess();
      } else {
        const code = Object.hasOwn(t.errors, body?.error) ? (body.error as keyof typeof t.errors) : 'failed';
        setError(t.errors[code]);
      }
    } catch {
      setError(t.errors.failed);
    } finally {
      lock.current = false;
      setSending(false);
    }
  }

  return (
    <form onSubmit={submit} onChange={() => setError('')} encType="multipart/form-data" autoComplete="off">
      <fieldset disabled={sending} className="min-w-0 space-y-4">
        {initial && (
          <div className="rounded-[var(--radius-card)] bg-gold-soft p-4 text-sm text-gold-ink [overflow-wrap:anywhere]">
            {initial.review_note && <p className="mb-1 font-semibold">{initial.review_note}</p>}
            {t.attachAgain}
          </div>
        )}
        <Card className="space-y-4">
          <label className={fieldClass}>
            {t.title}
            <input
              className={inputClass}
              name="title"
              required
              minLength={3}
              maxLength={140}
              defaultValue={initial?.title}
              placeholder={t.example}
            />
          </label>
          <div className="grid gap-4 sm:grid-cols-2">
            <label className={fieldClass}>
              {t.category}
              <select
                className={inputClass}
                name="category"
                required
                value={category}
                onChange={(e) => setCategory(e.target.value as Category)}
              >
                {CITY_CATEGORIES.map((c, i) => (
                  <option key={c} value={c}>
                    {city.topics[i]}
                  </option>
                ))}
              </select>
            </label>
            <label className={fieldClass}>
              {t.date}
              <input
                type="date"
                className={inputClass}
                name="happened_on"
                required
                min="2000-01-01"
                max={today}
                defaultValue={initial?.happened_on}
              />
            </label>
            <label className={fieldClass}>
              {t.level}
              <select
                className={inputClass}
                name="level"
                value={level}
                required
                onChange={(e) => setLevel(e.target.value as AchievementLevel)}
              >
                {LEVELS.map((l) => (
                  <option key={l} value={l}>
                    {LEVEL_TITLES[l][language]}
                  </option>
                ))}
              </select>
            </label>
            <label className={fieldClass}>
              {t.place}
              <select
                className={inputClass}
                name="place"
                value={place}
                required
                onChange={(e) => setPlace(e.target.value as AchievementPlace)}
              >
                {PLACES.map((p) => (
                  <option key={p} value={p}>
                    {PLACE_TITLES[p][language]}
                  </option>
                ))}
              </select>
            </label>
          </div>
          <div
            aria-live="polite"
            className="flex items-center gap-3 rounded-xl bg-gold-soft px-4 py-3 text-gold-ink"
          >
            <Icon name={icons[index]} size={25} className="shrink-0" />
            <div className="grow">
              <p className="text-xs font-medium">{t.after}</p>
              <p className="font-bold">{city.sites[index]}</p>
            </div>
            <strong className="text-base whitespace-nowrap">
              +{achievementPoints(level, place)} {city.points}
            </strong>
          </div>
          <label className={fieldClass}>
            {t.organizer} <span className="font-normal text-ink-3">· {t.optional}</span>
            <input
              className={inputClass}
              name="organizer"
              maxLength={120}
              defaultValue={initial?.organizer ?? ''}
            />
          </label>
          <label className={fieldClass}>
            {t.description} <span className="font-normal text-ink-3">· {t.optional}</span>
            <textarea
              className={inputClass}
              name="description"
              rows={2}
              maxLength={600}
              defaultValue={initial?.description}
            />
          </label>
        </Card>
        <Card className="space-y-4">
          <div>
            <h2 className="text-xl font-bold tracking-tight">{t.proof}</h2>
            <p className="mt-1 text-sm leading-relaxed text-ink-2">{t.proofHint}</p>
          </div>
          <div className="flex items-center gap-2 rounded-xl bg-surface-2 p-2">
            <label className="flex min-w-0 grow cursor-pointer items-center gap-3 rounded-xl p-2 focus-within:ring-2 focus-within:ring-ink">
              <Icon name={file ? 'file' : 'image'} size={24} className="shrink-0" />
              <span className="min-w-0">
                <span className="block text-sm font-bold [overflow-wrap:anywhere]">{file?.name || t.upload}</span>
                <span className="text-xs text-ink-2">{t.formats}</span>
              </span>
              <input
                ref={input}
                className="sr-only"
                type="file"
                aria-label={t.upload}
                name="file"
                accept={types.join(',')}
                onChange={(e) => setFile(e.target.files?.[0] ?? null)}
              />
            </label>
            {file && (
              <Button
                variant="ghost"
                type="button"
                aria-label={t.remove}
                onClick={() => {
                  if (input.current) input.current.value = '';
                  setFile(null);
                  setError('');
                }}
              >
                <Icon name="close" size={17} />
              </Button>
            )}
          </div>
          {invalidFile && (
            <p className="text-sm font-semibold text-hot" role="alert">
              {invalidFile}
            </p>
          )}
          <label className={fieldClass}>
            {t.url}
            <input
              className={inputClass}
              name="proof_url"
              type="url"
              placeholder="https://"
              maxLength={1000}
              defaultValue={initial?.proof_url ?? ''}
            />
          </label>
          <p className="flex items-start gap-2 text-xs leading-relaxed text-ink-2">
            <Icon name="lock" size={16} className="shrink-0" />
            {t.privacy}
          </p>
        </Card>
        {error && (
          <p className="rounded-xl bg-hot-soft p-3 text-sm font-semibold text-hot" role="alert">
            {error}
          </p>
        )}
        <div className="flex flex-wrap gap-3">
          <Button type="submit" size="lg" loading={sending} disabled={!!invalidFile} className="grow">
            {!sending && <Icon name="send" size={17} />}
            {t.submit}
          </Button>
          {initial && (
            <Button type="button" variant="secondary" onClick={cancel}>
              {t.cancel}
            </Button>
          )}
        </div>
      </fieldset>
    </form>
  );
}
