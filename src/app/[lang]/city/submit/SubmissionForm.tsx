'use client';

/**
 * Форма достижения. Рядом сразу видно, ради чего она: здание, которое
 * вырастет, и баллы за выбранные уровень и результат. Проверяет заявку и
 * начисляет баллы администратор, здесь только обещание «после проверки».
 */

import { useEffect, useRef, useState } from 'react';
import { CityArt } from '@/components/city/CityArt';
import { DraftNote } from '@/components/DraftNote';
import { Icon } from '@/components/Icon';
import { Button } from '@/components/ui';
import { ActionBar } from '@/components/ui/ActionBar';
import { DateField } from '@/components/ui/DateField';
import { FieldShell, FileDrop, FormSection, TextArea, TextField, revealFirstError } from '@/components/ui/fields';
import { RollingNumber } from '@/components/ui/RollingNumber';
import { Chip } from '@/components/ui/Segmented';
import { toast } from '@/components/ui/Toast';
import { CITY_CATEGORIES, SITE_ICONS } from '@/lib/city';
import { MAX_PROOF_BYTES } from '@/lib/cityProof';
import { buildingShot } from '@/lib/cityShot';
import { preparePhoto } from '@/lib/photos';
import { LEVELS, LEVEL_TITLES, PLACES, PLACE_TITLES, achievementPoints, type AchievementLevel, type AchievementPlace } from '@/lib/portfolio';
import { safeExternalUrl } from '@/lib/safeUrl';
import type { Language } from '@/lib/types';
import { useDraft } from '@/lib/useDraft';
import { copy } from '../copy';
import { labels, type SubmitError } from './labels';
import type { Category, FromEvent, Submission } from './Submissions';

interface Draft {
  title: string;
  category: Category | '';
  date: string;
  level: AchievementLevel | '';
  place: AchievementPlace | '';
  organizer: string;
  description: string;
  link: string;
  file: File | null;
}

const FILES = ['file'] as const;
const PROOF_TYPES = 'application/pdf,image/jpeg,image/png,image/webp';

const goodLink = (link: string) => /^https:\/\//i.test(link) && safeExternalUrl(link) !== null;

/** Фото уменьшаем в браузере: снимок с телефона весит больше предела. */
async function readProof(file: File): Promise<File | SubmitError> {
  if (file.type === 'application/pdf' || /\.pdf$/i.test(file.name)) {
    if (file.size > MAX_PROOF_BYTES) return 'too_large';
    // Телефон иногда отдаёт PDF без типа, а сервер сверяет его с содержимым.
    return file.type ? file : new File([file], file.name, { type: 'application/pdf' });
  }
  const photo = await preparePhoto(file);
  if (typeof photo === 'string') return photo === 'size' ? 'too_large' : 'invalid_file';
  return photo.size > MAX_PROOF_BYTES ? 'too_large' : photo;
}

export function SubmissionForm({
  owner,
  language,
  today,
  district,
  from,
  fixing,
  onSent,
  onHistory,
  onCancel,
}: {
  owner: string;
  language: Language;
  today: string;
  /** Район, из которого пришли: направление уже выбрано. */
  district?: Category;
  /** Событие, за которое добавляют результат: остаётся выбрать место и приложить подтверждение. */
  from?: FromEvent;
  /** Отклонённая заявка, которую исправляют. */
  fixing: Submission | null;
  onSent: (site: number) => void;
  onHistory: () => void;
  onCancel: () => void;
}) {
  const t = labels[language];
  const city = copy[language];
  const formRef = useRef<HTMLFormElement>(null);
  const [checked, setChecked] = useState(false);
  const [sending, setSending] = useState(false);
  const [fileError, setFileError] = useState('');
  const { draft, patch, restored, reset, finish } = useDraft<Draft>(
    // У каждого события свой черновик: незаконченная заявка о другом не пропадёт.
    fixing ? null : from ? `city:${owner}:${from.id}` : `city:${owner}`,
    {
      title: fixing?.title ?? from?.title ?? '',
      category: CITY_CATEGORIES.find((item) => item === fixing?.category) ?? from?.category ?? district ?? '',
      date: fixing?.happened_on ?? from?.date ?? '',
      level: fixing?.level ?? '',
      place: fixing?.place ?? '',
      organizer: fixing?.organizer ?? from?.organizer ?? '',
      description: fixing?.description ?? '',
      link: fixing?.proof_url ?? '',
      file: null,
    },
    FILES,
  );

  // Пришли из района «Спорт»: он важнее направления из старого черновика.
  useEffect(() => {
    if (district && !fixing) patch({ category: district });
  }, [district, fixing, patch]);

  const link = draft.link.trim();
  const errors = {
    title: draft.title.trim().length < 3 ? t.titleError : '',
    category: draft.category ? '' : t.categoryError,
    date: draft.date ? '' : t.dateError,
    level: draft.level ? '' : t.levelError,
    place: draft.place ? '' : t.placeError,
    file: !draft.file && !link ? t.missing : '',
    link: link && !goodLink(link) ? t.urlError : '',
  };
  const shown = (name: keyof typeof errors) => (checked ? errors[name] : '');

  const site = draft.category ? CITY_CATEGORIES.indexOf(draft.category) : -1;
  const points = draft.level && draft.place ? achievementPoints(draft.level, draft.place) : 0;

  async function pickFile(file: File | null) {
    setFileError('');
    if (!file) return patch({ file: null });
    const proof = await readProof(file);
    if (typeof proof === 'string') return setFileError(t.errors[proof]);
    patch({ file: proof });
  }

  async function submit() {
    if (sending) return;
    setChecked(true);
    if (Object.values(errors).some(Boolean)) {
      revealFirstError(formRef.current ?? undefined);
      return;
    }
    setSending(true);
    const body = new FormData();
    body.set('title', draft.title.trim());
    body.set('category', draft.category);
    body.set('level', draft.level);
    body.set('place', draft.place);
    body.set('happened_on', draft.date);
    if (draft.description.trim()) body.set('description', draft.description.trim());
    if (draft.organizer.trim()) body.set('organizer', draft.organizer.trim());
    if (link) body.set('proof_url', link);
    if (draft.file) body.set('file', draft.file);

    const problem = await send(body);
    setSending(false);
    if (!problem) {
      finish();
      onSent(site);
      return;
    }
    if (problem === 'too_large' || problem === 'invalid_file') {
      setFileError(t.errors[problem]);
      revealFirstError(formRef.current ?? undefined);
      return;
    }
    toast.error(t.errors[problem], {
      duration: 8000,
      action: problem === 'duplicate' || problem === 'limit' ? { label: t.history, onClick: onHistory } : undefined,
    });
  }

  const button = (className: string) => (
    <Button type="submit" size="lg" loading={sending} className={className}>
      {fixing ? t.resend : t.submit}
    </Button>
  );

  const reward = (
    <section aria-label={t.reward} className="overflow-hidden rounded-[28px] bg-surface">
      <div className="relative">
        <CityArt key={site} shot={site < 0 ? 'grow1' : buildingShot(site)} className={`aj-rise aspect-[16/10] ${site < 0 ? 'opacity-45' : ''}`} />
        {points > 0 && (
          <span className="aj-pop absolute bottom-3 right-3 inline-flex min-h-10 items-center rounded-full bg-gold px-4 text-[17px] font-extrabold text-[#3a2500]">
            +<RollingNumber value={points} />
            <span className="ml-1.5 text-[15px] font-bold">{city.points(points).replace(/^\d+\s*/, '')}</span>
          </span>
        )}
      </div>
      <div className="p-5" aria-live="polite">
        {site < 0 ? (
          <p className="text-[15px] leading-snug text-ink-2">{t.rewardEmpty}</p>
        ) : (
          <>
            <h2 className="text-xl font-extrabold tracking-[-0.02em] text-ink">{city.sites[site]}</h2>
            <p className="mt-1 text-[15px] leading-snug text-ink-2">{points > 0 ? t.after : t.rewardWait}</p>
          </>
        )}
      </div>
    </section>
  );

  return (
    <form
      ref={formRef}
      noValidate
      autoComplete="off"
      onSubmit={(event) => {
        event.preventDefault();
        void submit();
      }}
      className="grid items-start gap-6 lg:grid-cols-[minmax(0,1fr)_360px] lg:gap-8"
    >
      <fieldset disabled={sending} className="min-w-0 space-y-4">
        {restored && !fixing && <DraftNote onReset={reset} />}
        {fixing?.review_note && (
          <div className="aj-rise rounded-[24px] bg-hot-soft px-5 py-4 text-[15px] leading-snug text-hot">
            <p className="font-bold">{t.note}</p>
            <p className="mt-1 whitespace-pre-line [overflow-wrap:anywhere]">{fixing.review_note}</p>
          </div>
        )}

        <FormSection title={t.about}>
          <TextField label={t.title} placeholder={t.example} maxLength={140} value={draft.title} onChange={(title) => patch({ title })} error={shown('title')} />
          <FieldShell id="city-category" group label={t.category} error={shown('category')}>
            <div className="flex flex-wrap gap-2 outline-none" tabIndex={-1} data-invalid={shown('category') ? true : undefined}>
              {CITY_CATEGORIES.map((item, i) => (
                <Chip key={item} steady onSurface icon={SITE_ICONS[i]} selected={draft.category === item} onClick={() => patch({ category: item })}>
                  {city.topics[i]}
                </Chip>
              ))}
            </div>
          </FieldShell>
          <FieldShell id="city-level" group label={t.level} error={shown('level')}>
            <div className="flex flex-wrap gap-2 outline-none" tabIndex={-1} data-invalid={shown('level') ? true : undefined}>
              {LEVELS.map((level) => (
                <Chip key={level} steady onSurface selected={draft.level === level} onClick={() => patch({ level })}>
                  {LEVEL_TITLES[level][language]}
                </Chip>
              ))}
            </div>
          </FieldShell>
          <FieldShell id="city-place" group label={t.place} error={shown('place')}>
            <div className="flex flex-wrap gap-2 outline-none" tabIndex={-1} data-invalid={shown('place') ? true : undefined}>
              {PLACES.map((place) => (
                <Chip key={place} steady onSurface selected={draft.place === place} onClick={() => patch({ place })}>
                  {PLACE_TITLES[place][language]}
                </Chip>
              ))}
            </div>
          </FieldShell>
          <DateField label={t.date} presets="past" min="2000-01-01" max={today} value={draft.date} onChange={(date) => patch({ date })} error={shown('date')} />
          <TextField label={t.organizer} placeholder={t.organizerExample} optional maxLength={120} value={draft.organizer} onChange={(organizer) => patch({ organizer })} />
          <TextArea label={t.description} placeholder={t.descriptionExample} optional maxLength={600} value={draft.description} onChange={(description) => patch({ description })} />
        </FormSection>

        <FormSection title={t.proof} hint={t.proofHint}>
          <FileDrop label={t.file} hint={t.formats} accept={PROOF_TYPES} icon="image" file={draft.file} onFile={(file) => void pickFile(file)} error={fileError || shown('file')} />
          <TextField
            label={t.url}
            hint={t.urlHint}
            icon="link"
            type="url"
            inputMode="url"
            autoCapitalize="none"
            placeholder="https://"
            maxLength={1000}
            value={draft.link}
            onChange={(value) => patch({ link: value })}
            error={shown('link')}
          />
          <p className="flex items-start gap-3 text-sm leading-snug text-ink-3">
            <Icon name="lock" size={18} className="mt-px" />
            {t.privacy}
          </p>
        </FormSection>
      </fieldset>

      <aside className="min-w-0 lg:sticky lg:top-[92px]">
        <h2 className="mb-3 text-[15px] font-bold text-ink-2">{t.reward}</h2>
        {reward}
        <div className="mt-5 hidden space-y-2 lg:block">
          {button('w-full')}
          {fixing && (
            <Button variant="ghost" size="lg" className="w-full" disabled={sending} onClick={onCancel}>
              {t.cancel}
            </Button>
          )}
        </div>
      </aside>

      <ActionBar>
        {fixing && (
          <Button variant="ghost" size="lg" className="!px-3" disabled={sending} onClick={onCancel}>
            {t.cancel}
          </Button>
        )}
        {button('min-w-0 flex-1')}
      </ActionBar>
    </form>
  );
}

/** Отправляет заявку. Возвращает код отказа или null, если всё принято. */
async function send(body: FormData): Promise<SubmitError | null> {
  try {
    const response = await fetch('/api/city/submissions', { method: 'POST', body });
    if (response.ok) return null;
    if (response.status === 413) return 'too_large';
    if (response.status === 401 || response.status === 403) return 'unauthorized';
    if (response.status === 429) return 'limit';
    const answer = (await response.json().catch(() => null)) as { error?: unknown } | null;
    const code = answer?.error;
    return typeof code === 'string' && Object.hasOwn(labels.ru.errors, code) ? (code as SubmitError) : 'failed';
  } catch {
    return 'failed';
  }
}
